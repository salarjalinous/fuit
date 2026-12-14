# Embedder

CPU image embedding service for The Line (`docs/specs/capture.md` sections 3 and 4) and the job that embeds the catalog into `work_embeddings`.

Model: open_clip ViT-B-32, `laion2b_s34b_b79k`, 512 dims, L2-normalized. The id `open_clip/ViT-B-32/laion2b_s34b_b79k` lives in one constant, `embedding.MODEL_ID`. The service returns it with every vector and the catalog job writes it to `work_embeddings.model`, so a model swap re-embeds the catalog instead of mixing vector spaces.

| File | What it is |
| --- | --- |
| `embedding.py` | Model id, image decoding, encoder, normalization. Shared by both paths |
| `server.py` | FastAPI app: `POST /embed`, `GET /healthz` |
| `embed_catalog.py` | Catalog job: Supabase works to `work_embeddings` |
| `Dockerfile` | python:3.12-slim, CPU torch, weights baked in at build |
| `modal_app.py` | Same image and app on Modal CPU |

## API

`POST /embed` with `Authorization: Bearer $EMBEDDER_TOKEN`, `Content-Type: image/jpeg`, raw JPEG body up to 2 MB.

```json
{ "model": "open_clip/ViT-B-32/laion2b_s34b_b79k", "embedding": [0.0123, "... 512 floats"] }
```

| Status | When |
| --- | --- |
| 401 | Missing or wrong bearer token (constant-time compare, checked before the body is read) |
| 400 | Content-Type not `image/jpeg`, or the body is not a decodable JPEG |
| 413 | Body over 2 MB (by Content-Length or while streaming) |

`GET /healthz` is unauthenticated for host health checks and returns `{"ok": true, "model": "..."}`. It reveals nothing but the model id.

The service keeps nothing: no image or vector is written to disk or logged. Captures may show bystanders; this service only embeds the whole frame and runs no face detection or recognition.

## Environment

| Variable | Used by | Notes |
| --- | --- | --- |
| `EMBEDDER_TOKEN` | service | Required, 16+ characters (use 32+ random). The service refuses to start without it. The verify-capture Edge Function holds the same value as a secret |
| `TORCH_THREADS` | service, job | Torch intra-op threads. Default: all CPUs. Set to the container's CPU count |
| `PORT` | Docker image | Default 8080 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | job | Service role, so only in GitHub Actions secrets |

## Run locally

```bash
cd services/embedder
python3.12 -m venv .venv && . .venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu torch==2.15.0 torchvision==0.29.2
pip install -r requirements.txt
EMBEDDER_TOKEN=$(openssl rand -hex 24) uvicorn server:create_app --factory --port 8080
curl -s -H "Authorization: Bearer $EMBEDDER_TOKEN" -H "Content-Type: image/jpeg" \
  --data-binary @photo.jpg localhost:8080/embed | head -c 200
```

The first run downloads weights (about 600 MB) from Hugging Face into `HF_HOME`.

Tests use a fake encoder and need no torch or weights:

```bash
pip install -r requirements-dev.txt && python -m pytest -q
```

## Deploy

The host is a founder decision (not yet made; Modal recommended). Nothing is deployed from this repo yet; release-engineer wires deploys in task C7.

**Modal** (2 CPU, 4 GiB, scale to zero):

```bash
pip install modal && modal token new
modal secret create fuit-embedder EMBEDDER_TOKEN=$(openssl rand -hex 24)
EMBEDDER_MIN_CONTAINERS=0 modal deploy modal_app.py   # 1 keeps one warm (billed while idle)
```

**Any Docker host** (Cloud Run, Fly.io, Railway, a VM):

```bash
docker build -t fuit-embedder services/embedder
docker run -p 8080:8080 -e EMBEDDER_TOKEN=... -e TORCH_THREADS=2 fuit-embedder
```

The image runs as a non-root user, sets `HF_HUB_OFFLINE=1`, and never downloads at runtime. Give it 2 CPUs and 2 to 4 GiB. Health check: `GET /healthz`.

## Expected CPU latency

Estimates for 2 CPUs, to be measured in the field test (task C9):

| Step | Time |
| --- | --- |
| JPEG decode and preprocess (2 MB photo) | 15 to 40 ms |
| ViT-B-32 forward pass | 60 to 150 ms |
| Warm request end to end, excluding network | about 100 to 200 ms |
| Cold start (container start plus model load from the image) | 5 to 15 s |

With scale to zero, the first capture after an idle period pays the cold start; `EMBEDDER_MIN_CONTAINERS=1` removes it at the cost of one always-on container.

## Catalog job

`embed_catalog.py` reads works with `image_url` and `image_license` set and `display_status` in `on_view` or `outdoor`, skips venues that opted out, downloads images (4 at a time, 3 attempts with backoff on 408/425/429/5xx and network errors, User-Agent `FuitCatalogBot/0.1`), embeds them with the same code as the service, and upserts on `(work_id, image_url, model)` in batches of 50. Pairs already embedded for `MODEL_ID` are skipped.

```bash
python embed_catalog.py --limit 100                        # upsert
python embed_catalog.py --dry-run --out embeddings.jsonl   # no writes
```

In CI: Actions > Embed catalog > Run workflow (`limit`, `dry_run`). It fails at the first step if either secret is missing.
