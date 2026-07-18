from __future__ import annotations

import os
from pathlib import Path

# Tunables — keep everything demo-adjustable in one place.
TOP_K = 8
SIMILARITY_THRESHOLD = 0.55  # min cosine sim for a node to count as a hit
CLUSTER_DISTANCE_THRESHOLD = 0.30  # 1 - cosine sim; below this, nodes co-cluster
NEIGHBOR_EXPANSION = True
KEYWORD_MIN_WORD_LEN = 4  # keyword fallback ignores shorter words

EMBED_MODEL = "mistral-embed"
CURATOR_MODEL = "ministral-8b-latest"
ARBITER_MODEL = "mistral-large-latest"

API_TIMEOUT_S = 20.0
API_RETRIES = 1
MISTRAL_API_URL = "https://api.mistral.ai/v1"

FAST_DEMO = os.environ.get("MNEME_FAST_DEMO", "").lower() in {"1", "true"}

SERVER_HOST = "127.0.0.1"
SERVER_PORT = 8765


def api_key() -> str | None:
    return os.environ.get("MISTRAL_API_KEY")


def memory_path(project_root: Path | None = None) -> Path:
    root = project_root or Path.cwd()
    return root / ".vibe" / "memory.json"


def retrieval_log_path(project_root: Path | None = None) -> Path:
    root = project_root or Path.cwd()
    return root / ".vibe" / "mneme_retrievals.jsonl"
