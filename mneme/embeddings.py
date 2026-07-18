from __future__ import annotations

import httpx

from mneme.config import (
    API_RETRIES,
    API_TIMEOUT_S,
    EMBED_MODEL,
    MISTRAL_API_URL,
    api_key,
)


def embed_texts(texts: list[str]) -> list[list[float]] | None:
    """Embed texts via mistral-embed. Returns None on any failure (caller falls back)."""
    key = api_key()
    if not key or not texts:
        return None
    for _ in range(API_RETRIES + 1):
        try:
            response = httpx.post(
                f"{MISTRAL_API_URL}/embeddings",
                headers={"Authorization": f"Bearer {key}"},
                json={"model": EMBED_MODEL, "input": texts},
                timeout=API_TIMEOUT_S,
            )
            response.raise_for_status()
            data = response.json()["data"]
            return [item["embedding"] for item in data]
        except (httpx.HTTPError, KeyError, ValueError):
            continue
    return None


def embed_text(text: str) -> list[float] | None:
    result = embed_texts([text])
    return result[0] if result else None


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    norm_a = sum(x * x for x in a) ** 0.5
    norm_b = sum(y * y for y in b) ** 0.5
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)
