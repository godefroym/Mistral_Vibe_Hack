from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from enum import StrEnum
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError

from mneme.config import memory_path


class NodeType(StrEnum):
    FACT = "Fact"
    CONVENTION = "Convention"
    DECISION = "Decision"
    PREFERENCE = "Preference"
    GOTCHA = "Gotcha"
    GLOSSARY = "Glossary"


class EdgeKind(StrEnum):
    DEPENDS_ON = "depends-on"
    CONTRADICTS = "contradicts"
    REFINES = "refines"
    PART_OF = "part-of"


def _new_id() -> str:
    return uuid.uuid4().hex[:12]


def _now() -> str:
    return datetime.now(UTC).isoformat()


class Node(BaseModel):
    id: str = Field(default_factory=_new_id)
    type: NodeType = NodeType.FACT
    text: str
    cluster_id: str | None = None
    embedding: list[float] = Field(default_factory=list)
    enabled: bool = True
    created_at: str = Field(default_factory=_now)


class Edge(BaseModel):
    source: str
    target: str
    kind: EdgeKind


class Cluster(BaseModel):
    id: str = Field(default_factory=_new_id)
    name: str
    enabled: bool = True
    manual: bool = False


class MemoryGraph(BaseModel):
    nodes: list[Node] = Field(default_factory=list)
    edges: list[Edge] = Field(default_factory=list)
    clusters: list[Cluster] = Field(default_factory=list)

    def node_by_id(self, node_id: str) -> Node | None:
        return next((n for n in self.nodes if n.id == node_id), None)

    def cluster_by_id(self, cluster_id: str) -> Cluster | None:
        return next((c for c in self.clusters if c.id == cluster_id), None)

    def active_nodes(self) -> list[Node]:
        enabled_clusters = {c.id for c in self.clusters if c.enabled}
        return [
            n
            for n in self.nodes
            if n.enabled and (n.cluster_id is None or n.cluster_id in enabled_clusters)
        ]

    def neighbors(self, node_id: str) -> list[Node]:
        ids = {e.target for e in self.edges if e.source == node_id}
        ids |= {e.source for e in self.edges if e.target == node_id}
        return [n for n in self.nodes if n.id in ids]

    def add_node(self, node: Node) -> Node:
        self.nodes.append(node)
        return node

    def save(self, path: Path | None = None) -> Path:
        target = path or memory_path()
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".json.tmp")
        tmp.write_text(self.model_dump_json(indent=2))
        tmp.replace(target)
        return target

    @classmethod
    def load(cls, path: Path | None = None) -> MemoryGraph:
        target = path or memory_path()
        if not target.exists():
            return cls()
        try:
            return cls.model_validate(json.loads(target.read_text()))
        except (ValidationError, json.JSONDecodeError, OSError):
            return cls()
