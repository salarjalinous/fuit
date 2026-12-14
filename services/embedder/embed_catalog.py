"""Embed public catalog works into work_embeddings.

Reads works with a licensed image that are on view or outdoor at venues that
have not opted out, downloads each image, embeds it with the same code as the
service, and upserts on (work_id, image_url, model). Rows already embedded for
MODEL_ID are skipped.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
Usage: python embed_catalog.py [--limit N] [--dry-run --out embeddings.jsonl]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Callable, Iterator

import httpx

from embedding import MODEL_ID, Encoder, OpenClipEncoder, embed_image, load_image

USER_AGENT = "FuitCatalogBot/0.1"
PAGE = 1000
BATCH = 50
WORKERS = 4
MAX_IMAGE_BYTES = 25 * 1024 * 1024
RETRY_STATUS = {408, 425, 429, 500, 502, 503, 504}


@dataclass(frozen=True)
class Work:
    id: str
    image_url: str


class Supabase:
    def __init__(self, url: str, key: str, client: httpx.Client) -> None:
        self.base = url.rstrip("/") + "/rest/v1"
        self.headers = {"apikey": key, "Authorization": f"Bearer {key}"}
        self.client = client

    def _pages(self, path: str, params: dict) -> Iterator[dict]:
        offset = 0
        while True:
            r = self.client.get(
                f"{self.base}/{path}",
                params={**params, "limit": PAGE, "offset": offset},
                headers=self.headers,
            )
            r.raise_for_status()
            rows = r.json()
            yield from rows
            if len(rows) < PAGE:
                return
            offset += PAGE

    def public_works(self) -> Iterator[Work]:
        params = {
            "select": "id,image_url,venues(opted_out)",
            "image_url": "not.is.null",
            "image_license": "not.is.null",
            "display_status": "in.(on_view,outdoor)",
            "order": "id",
        }
        for row in self._pages("works", params):
            if (row.get("venues") or {}).get("opted_out"):
                continue
            yield Work(row["id"], row["image_url"])

    def embedded_keys(self, model: str) -> set[tuple[str, str]]:
        params = {"select": "work_id,image_url", "model": f"eq.{model}", "order": "id"}
        return {(r["work_id"], r["image_url"]) for r in self._pages("work_embeddings", params)}

    def upsert(self, rows: list[dict]) -> None:
        if not rows:
            return
        r = self.client.post(
            f"{self.base}/work_embeddings",
            params={"on_conflict": "work_id,image_url,model"},
            headers={**self.headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
            json=rows,
        )
        r.raise_for_status()


def download(client: httpx.Client, url: str, attempts: int = 3, backoff: float = 1.0) -> bytes:
    for i in range(attempts):
        try:
            r = client.get(url, headers={"User-Agent": USER_AGENT}, follow_redirects=True)
            if r.status_code in RETRY_STATUS:
                raise httpx.HTTPStatusError(f"HTTP {r.status_code}", request=r.request, response=r)
            r.raise_for_status()
            if len(r.content) > MAX_IMAGE_BYTES:
                raise ValueError("image over 25 MB")
            return r.content
        except (httpx.TransportError, httpx.HTTPStatusError) as e:
            status = e.response.status_code if isinstance(e, httpx.HTTPStatusError) else None
            if i == attempts - 1 or (status is not None and status not in RETRY_STATUS):
                raise
            time.sleep(backoff * 2**i)
    raise AssertionError("unreachable")


def to_row(work: Work, vec: list[float]) -> dict:
    # pgvector text format; PostgREST casts it into vector(512).
    return {
        "work_id": work.id,
        "image_url": work.image_url,
        "model": MODEL_ID,
        "embedding": "[" + ",".join(f"{v:.7g}" for v in vec) + "]",
    }


def run(
    db: Supabase,
    images: httpx.Client,
    encoder: Encoder,
    sink: Callable[[list[dict]], None],
    limit: int | None = None,
    backoff: float = 1.0,
) -> dict:
    done = db.embedded_keys(MODEL_ID)
    todo: list[Work] = []
    skipped = 0
    for w in db.public_works():
        if (w.id, w.image_url) in done:
            skipped += 1
            continue
        todo.append(w)
        if limit is not None and len(todo) >= limit:
            break

    def fetch(w: Work):
        try:
            return w, download(images, w.image_url, backoff=backoff), None
        except Exception as e:
            return w, None, f"{type(e).__name__}: {e}"

    stats = {"model": MODEL_ID, "skipped": skipped, "embedded": 0, "failed": 0}
    batch: list[dict] = []
    def fetched():
        # Chunked so downloads stay only a little ahead of the encoder.
        with ThreadPoolExecutor(WORKERS) as pool:
            for i in range(0, len(todo), WORKERS * 4):
                yield from pool.map(fetch, todo[i : i + WORKERS * 4])

    for w, data, err in fetched():
        if err is None:
            try:
                batch.append(to_row(w, embed_image(encoder, load_image(data))))
                stats["embedded"] += 1
            except Exception as e:
                err = f"{type(e).__name__}: {e}"
        if err is not None:
            stats["failed"] += 1
            print(f"skip {w.id}: {err}", file=sys.stderr)
        if len(batch) >= BATCH:
            sink(batch)
            batch = []
    sink(batch)
    return stats


def main(argv: list[str] | None = None, encoder_factory=OpenClipEncoder) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--limit", type=int, default=None, help="max works to embed this run")
    ap.add_argument("--dry-run", action="store_true", help="write JSONL instead of upserting")
    ap.add_argument("--out", default="embeddings.jsonl", help="JSONL path for --dry-run")
    args = ap.parse_args(argv)

    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("error: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        return 2

    timeout = httpx.Timeout(30.0, connect=10.0)
    with httpx.Client(timeout=timeout, headers={"User-Agent": USER_AGENT}) as client, \
         httpx.Client(timeout=timeout, limits=httpx.Limits(max_connections=WORKERS)) as images:
        db = Supabase(url, key, client)
        encoder = encoder_factory()
        if args.dry_run:
            with open(args.out, "w") as f:
                stats = run(db, images, encoder, lambda rows: f.writelines(json.dumps(r) + "\n" for r in rows), args.limit)
        else:
            stats = run(db, images, encoder, db.upsert, args.limit)
    print(json.dumps(stats))
    return 1 if stats["failed"] and not stats["embedded"] else 0


if __name__ == "__main__":
    sys.exit(main())
