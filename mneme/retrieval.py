from __future__ import annotations

from datetime import UTC, datetime
import json

from mneme.config import (
    KEYWORD_MIN_WORD_LEN,
    NEIGHBOR_EXPANSION,
    SIMILARITY_THRESHOLD,
    TOP_K,
    retrieval_log_path,
)
from mneme.embeddings import cosine_similarity, embed_text
from mneme.graph import MemoryGraph, Node


def memory_search(task: str, graph: MemoryGraph) -> list[Node]:
    """Top-K active nodes for a task: embedding cosine sim, keyword fallback."""
    candidates = graph.active_nodes()
    if not candidates:
        return []

    hits = _embedding_hits(task, candidates) or _keyword_hits(task, candidates)
    if NEIGHBOR_EXPANSION:
        hits = _expand_with_neighbors(hits, graph)
    _log_retrieval(task, hits)
    return hits


def format_for_context(nodes: list[Node]) -> str:
    if not nodes:
        return ""
    lines = [f"- [{n.type.value}] {n.text}" for n in nodes]
    return (
        "## Project memory (MNEME)\n"
        "Relevant knowledge retrieved from this project's persistent memory graph:\n"
        + "\n".join(lines)
    )


def _embedding_hits(task: str, candidates: list[Node]) -> list[Node]:
    query = embed_text(task)
    if query is None:
        return []
    scored = [
        (cosine_similarity(query, n.embedding), n) for n in candidates if n.embedding
    ]
    scored = [(s, n) for s, n in scored if s >= SIMILARITY_THRESHOLD]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [n for _, n in scored[:TOP_K]]


def _keyword_hits(task: str, candidates: list[Node]) -> list[Node]:
    words = {w.lower() for w in task.split() if len(w) >= KEYWORD_MIN_WORD_LEN}
    if not words:
        return []
    scored = [(sum(1 for w in words if w in n.text.lower()), n) for n in candidates]
    scored = [(s, n) for s, n in scored if s > 0]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [n for _, n in scored[:TOP_K]]


def _expand_with_neighbors(hits: list[Node], graph: MemoryGraph) -> list[Node]:
    seen = {n.id for n in hits}
    active = {n.id for n in graph.active_nodes()}
    expanded = list(hits)
    for hit in hits:
        for neighbor in graph.neighbors(hit.id):
            if neighbor.id not in seen and neighbor.id in active:
                seen.add(neighbor.id)
                expanded.append(neighbor)
    return expanded


def _log_retrieval(task: str, hits: list[Node]) -> None:
    try:
        path = retrieval_log_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "ts": datetime.now(UTC).isoformat(),
            "task": task[:200],
            "node_ids": [n.id for n in hits],
        }
        with path.open("a") as f:
            f.write(json.dumps(entry) + "\n")
    except OSError:
        pass
