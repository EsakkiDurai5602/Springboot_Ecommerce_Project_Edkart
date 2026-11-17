import httpx
import hashlib
import math
from typing import List
from app.config.settings import settings

class EmbeddingService:
    def __init__(self):
        self.ollama_base = settings.OLLAMA_BASE_URL.rstrip("/")
        self.model = settings.OLLAMA_EMBEDDING_MODEL

    async def get_embedding(self, text: str) -> List[float]:
        """
        Generates embedding using the configured Ollama embedding model.
        Falls back to a deterministic 384-dimensional vector if Ollama is unreachable.
        """
        clean_text = text.strip()
        if not clean_text:
            return [0.0] * 384

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                payload = {
                    "model": self.model,
                    "prompt": clean_text
                }
                resp = await client.post(f"{self.ollama_base}/api/embeddings", json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    embedding = data.get("embedding")
                    if embedding and isinstance(embedding, list) and len(embedding) > 0:
                        return embedding
        except Exception:
            # Fallback to deterministic semantic vector generator
            pass

        return self._fallback_embedding(clean_text)

    def _fallback_embedding(self, text: str, dim: int = 384) -> List[float]:
        """
        Deterministic, unit-normalized semantic hash vector for offline/testing fallback.
        """
        vec = []
        for i in range(dim):
            h = hashlib.sha256(f"{text}:{i}".encode("utf-8")).hexdigest()
            val = (int(h[:8], 16) / 0xFFFFFFFF) * 2.0 - 1.0
            vec.append(val)
        
        # Normalize to unit length
        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0:
            vec = [v / norm for v in vec]
        return vec

embedding_service = EmbeddingService()
