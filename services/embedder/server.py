"""Embedder HTTP service: POST /embed (JPEG in, 512-d vector out), GET /healthz.

Run: uvicorn server:create_app --factory --host 0.0.0.0 --port 8080
"""

from __future__ import annotations

import hmac
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from embedding import MODEL_ID, EncoderFactory, InvalidImage, OpenClipEncoder, embed_image, load_image

MAX_BYTES = 2 * 1024 * 1024


def create_app(encoder_factory: EncoderFactory = OpenClipEncoder, token: str | None = None) -> FastAPI:
    token = token if token is not None else os.environ.get("EMBEDDER_TOKEN", "")
    if len(token) < 16:
        raise RuntimeError("EMBEDDER_TOKEN must be set (at least 16 characters)")
    expected = f"Bearer {token}".encode()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.encoder = encoder_factory()  # load once, before serving
        yield

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/healthz")
    def healthz():
        return {"ok": True, "model": MODEL_ID}

    @app.post("/embed")
    async def embed(request: Request):
        auth = request.headers.get("authorization", "").encode()
        if not hmac.compare_digest(auth, expected):
            raise HTTPException(401, "unauthorized", headers={"WWW-Authenticate": "Bearer"})
        ctype = request.headers.get("content-type", "").split(";")[0].strip().lower()
        if ctype != "image/jpeg":
            raise HTTPException(400, "Content-Type must be image/jpeg")
        declared = request.headers.get("content-length")
        if declared is not None and not declared.isdigit():
            raise HTTPException(400, "bad Content-Length")
        if declared is not None and int(declared) > MAX_BYTES:
            raise HTTPException(413, "body over 2 MB")
        body = bytearray()
        async for chunk in request.stream():
            body += chunk
            if len(body) > MAX_BYTES:
                raise HTTPException(413, "body over 2 MB")
        try:
            image = load_image(bytes(body), require_jpeg=True)
        except InvalidImage as e:
            raise HTTPException(400, str(e)) from None
        vec = await run_in_threadpool(embed_image, request.app.state.encoder, image)
        return {"model": MODEL_ID, "embedding": vec}

    return app
