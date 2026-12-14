import io
import sys
from pathlib import Path

import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from embedding import DIMS  # noqa: E402


class FakeEncoder:
    """Deterministic, unnormalized vector from the image's mean color."""

    def __init__(self):
        self.calls = 0

    def encode(self, image):
        self.calls += 1
        r, g, b = image.resize((1, 1)).getpixel((0, 0))
        return [float(r + 1), float(g + 1), float(b + 1)] + [3.0] * (DIMS - 3)


def make_image(fmt="JPEG", color=(200, 30, 30), size=(64, 48)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture
def fake_encoder():
    return FakeEncoder()
