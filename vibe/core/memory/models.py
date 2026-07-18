from __future__ import annotations

from datetime import UTC, datetime
from enum import StrEnum, auto

from pydantic import BaseModel, ConfigDict, Field


class KnowledgeNodeType(StrEnum):
    USER = auto()
    PROJECT = auto()
    SESSION = auto()
    MEMORY = auto()
    CONCEPT = auto()
    TOOL = auto()


class KnowledgeRelation(StrEnum):
    STARTED = auto()
    IN_PROJECT = auto()
    RECORDED = auto()
    PREFERS = auto()
    AVOIDS = auto()
    USES = auto()
    USED_TOOL = auto()
    FAILED_WITH = auto()


class KnowledgeEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: str
    message_id: str | None = None
    excerpt: str
    observed_at: str | None = None


class KnowledgeNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    type: KnowledgeNodeType
    label: str
    category: str | None = None


class KnowledgeEdge(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_id: str
    relation: KnowledgeRelation
    target_id: str
    scope: str
    confidence: float = Field(ge=0.0, le=1.0)
    occurrences: int = Field(default=1, ge=1)
    evidence: list[KnowledgeEvidence] = Field(default_factory=list)


class KnowledgeGraph(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int = 1
    generated_at: str = Field(default_factory=lambda: datetime.now(UTC).isoformat())
    nodes: list[KnowledgeNode] = Field(default_factory=list)
    edges: list[KnowledgeEdge] = Field(default_factory=list)

    def add_node(self, node: KnowledgeNode) -> None:
        if any(existing.id == node.id for existing in self.nodes):
            return
        self.nodes.append(node)

    def get_node(self, node_id: str) -> KnowledgeNode | None:
        return next((node for node in self.nodes if node.id == node_id), None)

    def add_edge(
        self,
        *,
        source_id: str,
        relation: KnowledgeRelation,
        target_id: str,
        scope: str,
        confidence: float,
        evidence: KnowledgeEvidence | None = None,
    ) -> None:
        existing = next(
            (
                edge
                for edge in self.edges
                if edge.source_id == source_id
                and edge.relation == relation
                and edge.target_id == target_id
                and edge.scope == scope
            ),
            None,
        )
        if existing is None:
            self.edges.append(
                KnowledgeEdge(
                    source_id=source_id,
                    relation=relation,
                    target_id=target_id,
                    scope=scope,
                    confidence=confidence,
                    evidence=[evidence] if evidence is not None else [],
                )
            )
            return

        existing.occurrences += 1
        existing.confidence = min(0.99, max(existing.confidence, confidence) + 0.03)
        if evidence is None:
            return
        evidence_key = (evidence.session_id, evidence.message_id, evidence.excerpt)
        existing_keys = {
            (item.session_id, item.message_id, item.excerpt)
            for item in existing.evidence
        }
        if evidence_key not in existing_keys:
            existing.evidence.append(evidence)


class MemorySuggestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str
    description: str
    category: str
    confidence: float = Field(ge=0.0, le=1.0)
    evidence_count: int = Field(ge=1)


class RecalledMemory(BaseModel):
    model_config = ConfigDict(extra="forbid")

    memory_id: str
    relation: KnowledgeRelation
    label: str
    category: str | None = None
    scope: str
    project: str | None = None
    confidence: float = Field(ge=0.0, le=1.0)
    occurrences: int = Field(ge=1)
    evidence: list[KnowledgeEvidence] = Field(default_factory=list)


class MemoryRecallResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str
    backend: str
    current_project: str
    project_only: bool
    memories: list[RecalledMemory] = Field(default_factory=list)
    warning: str | None = None


class Neo4jSyncResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    node_count: int = Field(ge=0)
    edge_count: int = Field(ge=0)
    evidence_count: int = Field(ge=0)
    database: str
    dataset: str


class ConfirmedMemoryDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    selected: list[str]
    rejected: list[str]
    answer: str
