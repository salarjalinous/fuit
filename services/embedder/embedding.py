"""Shared embedding code for the HTTP service and the catalog job.

Both paths decode with load_image and embed with embed_image, so a capture and
a reference image of the same work go through identical preprocessing.
"""

from __future__ import annotations

import io
import math
import os
import warnings
from typing import Callable, Protocol, Sequence

from PIL import Image, ImageOps

ARCH = "ViT-B-32"
PRETRAINED = "laion2b_s34b_b79k"
# Written to work_embeddings.model and captures.model. Changing it means
# re-embedding the catalog.
MODEL_ID = f"open_clip/{ARCH}/{PRETRAINED}"
DIMS = 512
MAX_PIXELS = 40_000_000


class Encoder(Protocol):
    def encode(self, image: Image.Image) -> Sequence[float]: ...


EncoderFactory = Callable[[], Encoder]


class InvalidImage(ValueError):
    pass


def load_image(data: bytes, require_jpeg: bool = False) -> Image.Image:
    """Decode bytes to an upright RGB image. Raises InvalidImage."""
    if require_jpeg and not data.startswith(b"\xff\xd8\xff"):
        raise InvalidImage("not a JPEG")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            img = Image.open(io.BytesIO(data))
            if require_jpeg and img.format != "JPEG":
                raise InvalidImage("not a JPEG")
            if img.width * img.height > MAX_PIXELS:
                raise InvalidImage("image too large")
            img = ImageOps.exif_transpose(img)
            return img.convert("RGB")
    except InvalidImage:
        raise
    except Exception as e:  # PIL raises many types for bad input
        raise InvalidImage(f"cannot decode image: {type(e).__name__}") from e


def l2_normalize(vec: Sequence[float]) -> list[float]:
    values = [float(v) for v in vec]
    if len(values) != DIMS:
        raise ValueError(f"expected {DIMS} dims, got {len(values)}")
    norm = math.sqrt(sum(v * v for v in values))
    if not math.isfinite(norm) or norm == 0:
        raise ValueError("embedding has zero or invalid norm")
    return [v / norm for v in values]


def embed_image(encoder: Encoder, image: Image.Image) -> list[float]:
    return l2_normalize(encoder.encode(image))


class OpenClipEncoder:
    """CPU open_clip encoder. Imports torch lazily so tests never need it."""

    def __init__(self) -> None:
        import open_clip
        import torch

        threads = int(os.environ.get("TORCH_THREADS", "0")) or os.cpu_count() or 1
        torch.set_num_threads(threads)
        self._torch = torch
        self._model, _, self._preprocess = open_clip.create_model_and_transforms(
            ARCH, pretrained=PRETRAINED, device="cpu"
        )
        self._model.eval()

    def encode(self, image: Image.Image) -> Sequence[float]:
        with self._torch.inference_mode():
            x = self._preprocess(image).unsqueeze(0)
            return self._model.encode_image(x)[0].tolist()


def download_weights() -> None:
    """Fetch weights into the Hugging Face cache (Docker build step)."""
    OpenClipEncoder()
