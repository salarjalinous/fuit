import json
import math

import httpx

import embed_catalog as ec
from conftest import FakeEncoder, make_image
from embedding import DIMS, MODEL_ID

URL = "https://proj.supabase.co"
KEY = "service-role-test"


class FakeBackend:
    """Mock PostgREST plus an image host."""

    def __init__(self, works, existing=(), image_status=None):
        self.works = works
        self.existing = list(existing)
        self.image_status = image_status or {}
        self.image_hits = {}
        self.upserts = []
        self.queries = []

    def __call__(self, req: httpx.Request) -> httpx.Response:
        if req.url.host == "proj.supabase.co":
            assert req.headers["apikey"] == KEY
            assert req.headers["authorization"] == f"Bearer {KEY}"
            path = req.url.path
            if req.method == "GET" and path == "/rest/v1/works":
                self.queries.append(dict(req.url.params))
                off, lim = int(req.url.params["offset"]), int(req.url.params["limit"])
                return httpx.Response(200, json=self.works[off : off + lim])
            if req.method == "GET" and path == "/rest/v1/work_embeddings":
                assert req.url.params["model"] == f"eq.{MODEL_ID}"
                return httpx.Response(200, json=self.existing)
            if req.method == "POST" and path == "/rest/v1/work_embeddings":
                assert req.url.params["on_conflict"] == "work_id,image_url,model"
                assert "resolution=merge-duplicates" in req.headers["prefer"]
                self.upserts.append(json.loads(req.content))
                return httpx.Response(201)
            return httpx.Response(404)
        # Image host: never send credentials or personal info.
        assert req.headers["user-agent"] == "FuitCatalogBot/0.1"
        assert "authorization" not in req.headers and "apikey" not in req.headers
        name = req.url.path.strip("/")
        self.image_hits[name] = self.image_hits.get(name, 0) + 1
        statuses = self.image_status.get(name, [])
        status = statuses.pop(0) if statuses else 200
        if status != 200:
            return httpx.Response(status)
        return httpx.Response(200, content=make_image())


def work(i, venue=None):
    return {"id": f"w{i}", "image_url": f"https://img.example/{i}.jpg", "venues": venue}


def clients(backend):
    t = httpx.MockTransport(backend)
    return ec.Supabase(URL, KEY, httpx.Client(transport=t)), httpx.Client(transport=t)


def run(backend, **kw):
    db, images = clients(backend)
    return ec.run(db, images, FakeEncoder(), db.upsert, backoff=0, **kw)


def test_upserts_new_rows_with_model_and_normalized_vectors():
    b = FakeBackend([work(1), work(2)])
    stats = run(b)
    assert stats == {"model": MODEL_ID, "skipped": 0, "embedded": 2, "failed": 0}
    rows = [r for batch in b.upserts for r in batch]
    assert {r["work_id"] for r in rows} == {"w1", "w2"}
    for r in rows:
        assert r["model"] == MODEL_ID
        assert r["image_url"].startswith("https://img.example/")
        vec = json.loads(r["embedding"])
        assert len(vec) == DIMS
        assert math.isclose(math.sqrt(sum(v * v for v in vec)), 1.0, rel_tol=1e-5)


def test_query_filters_public_licensed_works():
    b = FakeBackend([])
    run(b)
    q = b.queries[0]
    assert q["display_status"] == "in.(on_view,outdoor)"
    assert q["image_url"] == "not.is.null"
    assert q["image_license"] == "not.is.null"


def test_skips_rows_already_embedded_for_model():
    b = FakeBackend([work(1), work(2)], existing=[{"work_id": "w1", "image_url": "https://img.example/1.jpg"}])
    stats = run(b)
    assert stats["skipped"] == 1 and stats["embedded"] == 1
    assert "1.jpg" not in b.image_hits
    assert [r["work_id"] for batch in b.upserts for r in batch] == ["w2"]


def test_changed_image_url_is_reembedded():
    b = FakeBackend([work(1)], existing=[{"work_id": "w1", "image_url": "https://img.example/old.jpg"}])
    assert run(b)["embedded"] == 1


def test_skips_opted_out_venues():
    b = FakeBackend([work(1, {"opted_out": True}), work(2, {"opted_out": False}), work(3)])
    run(b)
    assert sorted(b.image_hits) == ["2.jpg", "3.jpg"]


def test_limit_caps_new_work():
    b = FakeBackend([work(i) for i in range(10)])
    assert run(b, limit=3)["embedded"] == 3
    assert len(b.image_hits) == 3


def test_paginates_works(monkeypatch):
    monkeypatch.setattr(ec, "PAGE", 2)
    b = FakeBackend([work(i) for i in range(5)])
    assert run(b)["embedded"] == 5
    assert [q["offset"] for q in b.queries] == ["0", "2", "4"]


def test_batches_upserts(monkeypatch):
    monkeypatch.setattr(ec, "BATCH", 2)
    b = FakeBackend([work(i) for i in range(5)])
    run(b)
    assert [len(x) for x in b.upserts] == [2, 2, 1]


def test_retries_transient_errors_then_succeeds():
    b = FakeBackend([work(1)], image_status={"1.jpg": [503, 429]})
    assert run(b)["embedded"] == 1
    assert b.image_hits["1.jpg"] == 3


def test_permanent_errors_are_counted_not_retried():
    b = FakeBackend([work(1), work(2)], image_status={"1.jpg": [404], "2.jpg": [500, 500, 500]})
    stats = run(b)
    assert stats["failed"] == 2 and stats["embedded"] == 0
    assert b.image_hits == {"1.jpg": 1, "2.jpg": 3}


def test_dry_run_writes_jsonl_and_never_upserts(tmp_path, monkeypatch):
    b = FakeBackend([work(1), work(2)])
    real_client = httpx.Client
    monkeypatch.setattr(ec.httpx, "Client", lambda **kw: real_client(transport=httpx.MockTransport(b), **kw))
    monkeypatch.setenv("SUPABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", KEY)
    out = tmp_path / "e.jsonl"
    assert ec.main(["--dry-run", "--out", str(out)], encoder_factory=FakeEncoder) == 0
    lines = [json.loads(line) for line in out.read_text().splitlines()]
    assert {r["work_id"] for r in lines} == {"w1", "w2"}
    assert b.upserts == []


def test_missing_secrets_fail_clearly(monkeypatch, capsys):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert ec.main([], encoder_factory=FakeEncoder) == 2
    assert "SUPABASE_URL" in capsys.readouterr().err
