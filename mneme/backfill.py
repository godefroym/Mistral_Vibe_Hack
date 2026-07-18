from __future__ import annotations

from pathlib import Path
import sys

from mneme.embeddings import embed_texts
from mneme.graph import MemoryGraph


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    graph = MemoryGraph.load(path)
    pending = [n for n in graph.nodes if not n.embedding]
    if not pending:
        print(f"nothing to backfill ({len(graph.nodes)} nodes already embedded)")
        return 0
    vectors = embed_texts([n.text for n in pending])
    if vectors is None:
        print("embedding call failed — nothing written")
        return 1
    for node, vector in zip(pending, vectors, strict=True):
        node.embedding = vector
    target = graph.save(path)
    print(f"backfilled {len(pending)}/{len(graph.nodes)} nodes -> {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
