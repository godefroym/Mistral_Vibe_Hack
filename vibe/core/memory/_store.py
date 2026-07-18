from __future__ import annotations

import os
from pathlib import Path
import tempfile

from vibe.core.memory.models import KnowledgeGraph

GRAPH_FILENAME = "knowledge_graph.json"


class KnowledgeGraphStore:
    def __init__(self, directory: Path) -> None:
        self.path = directory / GRAPH_FILENAME

    def save(self, graph: KnowledgeGraph) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                suffix=".json.tmp",
                dir=self.path.parent,
                delete=False,
                encoding="utf-8",
            ) as stream:
                temporary_path = Path(stream.name)
                stream.write(graph.model_dump_json(indent=2))
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary_path, self.path)
        finally:
            if temporary_path is not None and temporary_path.exists():
                temporary_path.unlink()
