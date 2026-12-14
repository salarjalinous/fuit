"""Deploy the embedder on Modal CPU. Not deployed until the founder picks a host.

    modal secret create fuit-embedder EMBEDDER_TOKEN=<random 32+ chars>
    EMBEDDER_MIN_CONTAINERS=0 modal deploy modal_app.py

Env (read at deploy time): EMBEDDER_MIN_CONTAINERS (default 0, scale to zero).
"""

import os
from pathlib import Path

import modal

HERE = Path(__file__).parent

image = modal.Image.from_dockerfile(
    HERE / "Dockerfile", context_dir=HERE, build_args={"APP_USER": "root"}
).env({"TORCH_THREADS": "2"})
app = modal.App("fuit-embedder")


@app.function(
    image=image,
    cpu=2.0,
    memory=4096,
    min_containers=int(os.environ.get("EMBEDDER_MIN_CONTAINERS", "0")),
    scaledown_window=300,
    secrets=[modal.Secret.from_name("fuit-embedder")],
)
@modal.concurrent(max_inputs=4)
@modal.asgi_app()
def web():
    from server import create_app

    return create_app()
