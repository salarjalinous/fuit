import math

import pytest
from fastapi.testclient import TestClient

import server
from conftest import FakeEncoder, make_image
from embedding import DIMS, MODEL_ID, InvalidImage, l2_normalize, load_image

TOKEN = "t" * 32
AUTH = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "image/jpeg"}


@pytest.fixture
def client():
    enc = FakeEncoder()
    with TestClient(server.create_app(lambda: enc, token=TOKEN)) as c:
        c.encoder = enc
        yield c


def test_model_id_matches_catalog_constant():
    assert MODEL_ID == "open_clip/ViT-B-32/laion2b_s34b_b79k"


def test_requires_token_at_startup(monkeypatch):
    monkeypatch.delenv("EMBEDDER_TOKEN", raising=False)
    with pytest.raises(RuntimeError):
        server.create_app(FakeEncoder)


def test_model_loads_once_at_startup():
    calls = []
    app = server.create_app(lambda: calls.append(1) or FakeEncoder(), token=TOKEN)
    with TestClient(app) as c:
        assert calls == [1]
        for _ in range(3):
            c.post("/embed", content=make_image(), headers=AUTH)
    assert calls == [1]


def test_healthz(client):
    r = client.get("/healthz")
    assert r.status_code == 200 and r.json()["model"] == MODEL_ID


def test_embed_returns_normalized_vector(client):
    r = client.post("/embed", content=make_image(), headers=AUTH)
    assert r.status_code == 200
    body = r.json()
    assert body["model"] == MODEL_ID
    vec = body["embedding"]
    assert len(vec) == DIMS
    assert math.isclose(math.sqrt(sum(v * v for v in vec)), 1.0, rel_tol=1e-9)


@pytest.mark.parametrize(
    "auth",
    [None, "", f"Bearer {TOKEN}x", f"bearer {TOKEN}", TOKEN, "Bearer " + "u" * 32, "Basic abc"],
)
def test_embed_rejects_bad_auth(client, auth):
    headers = {"Content-Type": "image/jpeg"}
    if auth is not None:
        headers["Authorization"] = auth
    r = client.post("/embed", content=make_image(), headers=headers)
    assert r.status_code == 401
    assert client.encoder.calls == 0


def test_auth_checked_before_body(client):
    r = client.post("/embed", content=b"x" * (3 * 1024 * 1024), headers={"Content-Type": "image/jpeg"})
    assert r.status_code == 401


@pytest.mark.parametrize("ctype", ["image/png", "application/octet-stream", "", "multipart/form-data"])
def test_embed_rejects_wrong_content_type(client, ctype):
    r = client.post("/embed", content=make_image(), headers={**AUTH, "Content-Type": ctype})
    assert r.status_code == 400


def test_content_type_parameters_allowed(client):
    r = client.post("/embed", content=make_image(), headers={**AUTH, "Content-Type": "Image/JPEG; q=1"})
    assert r.status_code == 200


@pytest.mark.parametrize("body", [make_image("PNG"), b"\xff\xd8\xff" + b"0" * 100, b"", b"hello"])
def test_embed_rejects_non_jpeg_body(client, body):
    r = client.post("/embed", content=body, headers=AUTH)
    assert r.status_code == 400
    assert client.encoder.calls == 0


def test_embed_rejects_oversized_body(client):
    body = make_image() + b"\0" * (2 * 1024 * 1024)
    r = client.post("/embed", content=body, headers=AUTH)
    assert r.status_code == 413


def test_embed_rejects_oversized_stream_without_length(client):
    def gen():
        for _ in range(3):
            yield b"\0" * (1024 * 1024)

    r = client.post("/embed", content=gen(), headers=AUTH)
    assert r.status_code == 413


def test_exactly_2mb_jpeg_is_accepted(client):
    img = make_image()
    body = img + b"\0" * (2 * 1024 * 1024 - len(img))  # trailing bytes after EOI are ignored
    r = client.post("/embed", content=body, headers=AUTH)
    assert r.status_code == 200


def test_l2_normalize_rejects_bad_vectors():
    with pytest.raises(ValueError):
        l2_normalize([1.0] * 10)
    with pytest.raises(ValueError):
        l2_normalize([0.0] * DIMS)
    with pytest.raises(ValueError):
        l2_normalize([float("nan")] * DIMS)


def test_load_image_rejects_pixel_bombs(monkeypatch):
    import embedding

    monkeypatch.setattr(embedding, "MAX_PIXELS", 100)
    with pytest.raises(InvalidImage):
        load_image(make_image(size=(20, 20)), require_jpeg=True)
