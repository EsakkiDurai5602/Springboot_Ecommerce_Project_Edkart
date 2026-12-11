# ==============================================================================
# EdKart AI Microservice Dockerfile
# Production-ready Python FastAPI container with Gemini generation and Ollama embeddings
# ==============================================================================

FROM python:3.11-slim AS builder

WORKDIR /app

# Install system build dependencies required for compiling native vector libraries
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Final Runtime Image
FROM python:3.11-slim

LABEL maintainer="EdCode Devs"
LABEL description="Production FastAPI Microservice for EdKart AI Assistant"

WORKDIR /app

# Install runtime curl for health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy installed wheels and binaries from builder
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Create unprivileged application user
RUN useradd -m -u 1000 edkartai && \
    mkdir -p /app/data/chroma_db /app/data/conversations && \
    chown -R edkartai:edkartai /app

# Copy application source code
COPY app/ ./app/

USER edkartai

EXPOSE 8000

ENV PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production \
    CHROMA_PERSIST_DIRECTORY=/app/data/chroma_db \
    CONVERSATION_DB_PATH=/app/data/conversations/conversations.db

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
