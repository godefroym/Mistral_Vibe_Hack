from __future__ import annotations

import os
from pathlib import Path

# Tunables — keep everything demo-adjustable in one place.
TOP_K = 8
SIMILARITY_THRESHOLD = 0.55  # min cosine sim for a node to count as a hit
CLUSTER_DISTANCE_THRESHOLD = 0.30  # 1 - cosine sim; below this, nodes co-cluster
NEIGHBOR_EXPANSION = True
KEYWORD_MIN_WORD_LEN = 4  # keyword fallback ignores shorter words
DEDUP_THRESHOLD = 0.85  # cosine sim above which a candidate memory is a duplicate
CLUSTER_ASSIGN_MIN_SIM = 0.70  # min sim to a cluster centroid to join that cluster
MIN_CLUSTER_SIZE = 2  # singletons stay unclustered until a similar node arrives
SUGGEST_MIN_SIM = 0.30  # git-signal vs cluster centroid floor for startup suggestions
SUGGEST_MAX = 3
RECALL_TIMEOUT_S = 10.0  # hard cap on retrieval inside the agent turn
TRANSCRIPT_MAX_MESSAGES = 30
TRANSCRIPT_MSG_MAX_CHARS = 1500
MIN_TRANSCRIPT_CHARS = 200  # skip curation below this; nothing durable to learn

EMBED_MODEL = "mistral-embed"
CURATOR_MODEL = "ministral-8b-latest"
ARBITER_MODEL = "mistral-large-latest"

API_TIMEOUT_S = 20.0
CHAT_TIMEOUT_S = 120.0  # user-facing generations are long; 20s is an embedding budget
API_RETRIES = 1
MISTRAL_API_URL = "https://api.mistral.ai/v1"

FAST_DEMO = os.environ.get("MNEME_FAST_DEMO", "").lower() in {"1", "true"}
MAX_MEMORIES_PER_TURN = 3 if FAST_DEMO else 5

SERVER_HOST = "127.0.0.1"
SERVER_PORT = 8765


def is_disabled() -> bool:
    return os.environ.get("MNEME_DISABLED", "").lower() in {"1", "true"}


def api_key() -> str | None:
    if value := os.environ.get("MISTRAL_API_KEY"):
        return value
    # Not cwd-dependent: the server may be spawned from anywhere.
    candidates = [
        Path(root) / ".env" if (root := os.environ.get("MNEME_PROJECT_ROOT")) else None,
        Path.cwd() / ".env",
        Path.home() / ".vibe" / ".env",
    ]
    try:
        from dotenv import dotenv_values

        for path in candidates:
            if path is None or not path.is_file():
                continue
            if value := dotenv_values(path).get("MISTRAL_API_KEY"):
                return value
    except (ImportError, OSError):
        return None
    return None


def memory_path(project_root: Path | None = None) -> Path:
    root = project_root or Path.cwd()
    return root / ".vibe" / "memory.json"


def retrieval_log_path(project_root: Path | None = None) -> Path:
    root = project_root or Path.cwd()
    return root / ".vibe" / "mneme_retrievals.jsonl"
