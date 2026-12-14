# Embedder service, CPU only. Runs on Modal (modal_app.py) or any container host.
FROM python:3.12-slim

ARG TORCH_VERSION=2.15.0
ARG TORCHVISION_VERSION=0.29.2

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/srv \
    HF_HOME=/opt/hf

WORKDIR /srv
RUN pip install --index-url https://download.pytorch.org/whl/cpu \
      torch==${TORCH_VERSION} torchvision==${TORCHVISION_VERSION}
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY embedding.py server.py ./
# Bake weights into the image so a cold start never downloads them.
RUN python -c "from embedding import download_weights; download_weights()" \
    && chmod -R a+rX /opt/hf
ENV HF_HUB_OFFLINE=1

# Non-root by default. Modal builds with APP_USER=root because it layers its
# own runtime on top of this image.
ARG APP_USER=embedder
RUN useradd --system --uid 10001 embedder
USER ${APP_USER}
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn server:create_app --factory --host 0.0.0.0 --port ${PORT:-8080}"]
