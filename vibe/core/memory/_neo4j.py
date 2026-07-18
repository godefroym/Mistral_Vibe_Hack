from __future__ import annotations

import hashlib
import os
from typing import Any, LiteralString, cast

from neo4j import GraphDatabase, ManagedTransaction

from vibe.core.config import Neo4jMemoryConfig
from vibe.core.memory.models import (
    KnowledgeEdge,
    KnowledgeEvidence,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
    Neo4jSyncResult,
)

_NODE_LABELS = {
    KnowledgeNodeType.USER: "User",
    KnowledgeNodeType.PROJECT: "Project",
    KnowledgeNodeType.SESSION: "Session",
    KnowledgeNodeType.MEMORY: "Memory",
    KnowledgeNodeType.CONCEPT: "Concept",
    KnowledgeNodeType.TOOL: "Tool",
}
_RELATION_TYPES = {
    KnowledgeRelation.STARTED: "STARTED",
    KnowledgeRelation.IN_PROJECT: "IN_PROJECT",
    KnowledgeRelation.RECORDED: "RECORDED",
    KnowledgeRelation.PREFERS: "PREFERS",
    KnowledgeRelation.AVOIDS: "AVOIDS",
    KnowledgeRelation.USES: "USES",
    KnowledgeRelation.USED_TOOL: "USED_TOOL",
    KnowledgeRelation.FAILED_WITH: "FAILED_WITH",
}
_RELATION_BY_TYPE = {value: key for key, value in _RELATION_TYPES.items()}


class Neo4jKnowledgeGraphStore:
    def __init__(self, config: Neo4jMemoryConfig) -> None:
        self.config = config

    def sync(
        self, graph: KnowledgeGraph, *, dataset: str = "sessions"
    ) -> Neo4jSyncResult:
        auth = self._auth()
        evidence_count = sum(len(edge.evidence) for edge in graph.edges)
        with GraphDatabase.driver(self.config.uri, auth=auth) as driver:
            driver.verify_connectivity()
            with driver.session(database=self.config.database) as session:
                session.run(
                    "CREATE CONSTRAINT vibe_memory_id IF NOT EXISTS "
                    "FOR (node:VibeMemory) REQUIRE node.memory_id IS UNIQUE"
                ).consume()
                session.execute_write(self._replace_graph, graph, dataset)
        return Neo4jSyncResult(
            node_count=len(graph.nodes),
            edge_count=len(graph.edges),
            evidence_count=evidence_count,
            database=self.config.database,
            dataset=dataset,
        )

    def load(self, *, dataset: str = "sessions") -> KnowledgeGraph:
        auth = self._auth()
        with GraphDatabase.driver(self.config.uri, auth=auth) as driver:
            driver.verify_connectivity()
            with driver.session(database=self.config.database) as session:
                node_rows = [
                    record.data()
                    for record in session.run(
                        "MATCH (node:VibeMemory {dataset: $dataset}) "
                        "WHERE node.node_type IS NOT NULL "
                        "RETURN node.memory_id AS id, node.node_type AS type, "
                        "node.display_label AS label, node.category AS category, "
                        "node.generated_at AS generated_at",
                        dataset=dataset,
                    )
                ]
                edge_rows = [
                    record.data()
                    for record in session.run(
                        "MATCH (source:VibeMemory {dataset: $dataset})"
                        "-[relation]->(target:VibeMemory {dataset: $dataset}) "
                        "WHERE type(relation) IN $relation_types "
                        "RETURN source.memory_id AS source_id, "
                        "type(relation) AS relation, "
                        "target.memory_id AS target_id, relation.scope AS scope, "
                        "relation.confidence AS confidence, "
                        "relation.occurrences AS occurrences",
                        dataset=dataset,
                        relation_types=list(_RELATION_BY_TYPE),
                    )
                ]
                evidence_rows = [
                    record.data()
                    for record in session.run(
                        "MATCH (source:VibeMemory {dataset: $dataset})"
                        "-[has:HAS_EVIDENCE]->"
                        "(evidence:Evidence {dataset: $dataset})"
                        "-[supports:SUPPORTS]->"
                        "(target:VibeMemory {dataset: $dataset}) "
                        "RETURN source.memory_id AS source_id, "
                        "target.memory_id AS target_id, has.relation AS relation, "
                        "supports.scope AS scope, evidence.session_id AS session_id, "
                        "evidence.message_id AS message_id, "
                        "evidence.excerpt AS excerpt, "
                        "evidence.observed_at AS observed_at",
                        dataset=dataset,
                    )
                ]
        return _graph_from_rows(node_rows, edge_rows, evidence_rows)

    def _auth(self) -> tuple[str, str] | None:
        if not self.config.password_env_var:
            return None
        password = os.environ.get(self.config.password_env_var)
        if not password:
            raise RuntimeError(
                "Neo4j session memory is enabled but environment variable "
                f"{self.config.password_env_var} is missing"
            )
        return self.config.username, password

    @staticmethod
    def _replace_graph(
        tx: ManagedTransaction, graph: KnowledgeGraph, dataset: str
    ) -> None:
        tx.run(
            "MATCH (node:VibeMemory {dataset: $dataset}) DETACH DELETE node",
            dataset=dataset,
        ).consume()
        for node_type, label in _NODE_LABELS.items():
            rows = [
                {
                    "memory_id": node.id,
                    "display_label": node.label,
                    "category": node.category,
                    "node_type": node.type.value,
                    "generated_at": graph.generated_at,
                    "dataset": dataset,
                }
                for node in graph.nodes
                if node.type == node_type
            ]
            if not rows:
                continue
            node_query = cast(
                LiteralString,
                f"UNWIND $nodes AS item "
                f"MERGE (node:VibeMemory:{label} {{memory_id: item.memory_id}}) "
                "SET node.display_label = item.display_label, "
                "node.name = item.display_label, "
                "node.category = item.category, "
                "node.node_type = item.node_type, "
                "node.generated_at = item.generated_at, "
                "node.dataset = item.dataset",
            )
            tx.run(node_query, nodes=rows).consume()

        for relation, relation_type in _RELATION_TYPES.items():
            rows = [
                _edge_row(edge, graph.generated_at, dataset)
                for edge in graph.edges
                if edge.relation == relation
            ]
            if not rows:
                continue
            relationship_query = cast(
                LiteralString,
                "UNWIND $edges AS item "
                "MATCH (source:VibeMemory {memory_id: item.source_id}) "
                "MATCH (target:VibeMemory {memory_id: item.target_id}) "
                f"MERGE (source)-[relation:{relation_type} "
                "{scope: item.scope}]->(target) "
                "SET relation.confidence = item.confidence, "
                "relation.occurrences = item.occurrences, "
                "relation.generated_at = item.generated_at, "
                "relation.dataset = item.dataset",
            )
            tx.run(relationship_query, edges=rows).consume()

        evidence_rows = [
            row
            for edge in graph.edges
            for row in _evidence_rows(edge, graph.generated_at, dataset)
        ]
        if not evidence_rows:
            return
        tx.run(
            "UNWIND $evidence AS item "
            "MATCH (source:VibeMemory {memory_id: item.source_id}) "
            "MATCH (target:VibeMemory {memory_id: item.target_id}) "
            "MERGE (evidence:VibeMemory:Evidence {memory_id: item.memory_id}) "
            "SET evidence.excerpt = item.excerpt, "
            "evidence.session_id = item.session_id, "
            "evidence.message_id = item.message_id, "
            "evidence.observed_at = item.observed_at, "
            "evidence.generated_at = item.generated_at, "
            "evidence.dataset = item.dataset "
            "MERGE (source)-[has:HAS_EVIDENCE "
            "{relation: item.relation, target_id: item.target_id}]->(evidence) "
            "MERGE (evidence)-[supports:SUPPORTS "
            "{relation: item.relation, scope: item.scope}]->(target)",
            evidence=evidence_rows,
        ).consume()


def _edge_row(edge: KnowledgeEdge, generated_at: str, dataset: str) -> dict[str, Any]:
    return {
        "source_id": edge.source_id,
        "target_id": edge.target_id,
        "scope": edge.scope,
        "confidence": edge.confidence,
        "occurrences": edge.occurrences,
        "generated_at": generated_at,
        "dataset": dataset,
    }


def _evidence_rows(
    edge: KnowledgeEdge, generated_at: str, dataset: str
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for evidence in edge.evidence:
        identity = "\0".join((
            dataset,
            edge.source_id,
            edge.relation.value,
            edge.target_id,
            edge.scope,
            evidence.session_id,
            evidence.message_id or "",
            evidence.excerpt,
        ))
        digest = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:24]
        rows.append({
            "memory_id": f"evidence:{digest}",
            "source_id": edge.source_id,
            "target_id": edge.target_id,
            "relation": edge.relation.value,
            "scope": edge.scope,
            "session_id": evidence.session_id,
            "message_id": evidence.message_id,
            "excerpt": evidence.excerpt,
            "observed_at": evidence.observed_at,
            "generated_at": generated_at,
            "dataset": dataset,
        })
    return rows


def _graph_from_rows(
    node_rows: list[dict[str, Any]],
    edge_rows: list[dict[str, Any]],
    evidence_rows: list[dict[str, Any]],
) -> KnowledgeGraph:
    generated_at = next(
        (
            value
            for row in node_rows
            if isinstance((value := row.get("generated_at")), str)
        ),
        None,
    )
    graph = KnowledgeGraph()
    if generated_at is not None:
        graph.generated_at = generated_at
    graph.nodes = [
        KnowledgeNode.model_validate({
            "id": row["id"],
            "type": row["type"],
            "label": row["label"],
            "category": row.get("category"),
        })
        for row in node_rows
    ]

    evidence_by_edge: dict[
        tuple[str, KnowledgeRelation, str, str], list[KnowledgeEvidence]
    ] = {}
    for row in evidence_rows:
        relation = KnowledgeRelation(str(row["relation"]))
        key = (
            str(row["source_id"]),
            relation,
            str(row["target_id"]),
            str(row["scope"]),
        )
        evidence_by_edge.setdefault(key, []).append(
            KnowledgeEvidence.model_validate({
                "session_id": row["session_id"],
                "message_id": row.get("message_id"),
                "excerpt": row["excerpt"],
                "observed_at": row.get("observed_at"),
            })
        )

    graph.edges = []
    for row in edge_rows:
        relation = _RELATION_BY_TYPE[str(row["relation"])]
        key = (
            str(row["source_id"]),
            relation,
            str(row["target_id"]),
            str(row["scope"]),
        )
        graph.edges.append(
            KnowledgeEdge.model_validate({
                "source_id": key[0],
                "relation": relation,
                "target_id": key[2],
                "scope": key[3],
                "confidence": row["confidence"],
                "occurrences": row["occurrences"],
                "evidence": evidence_by_edge.get(key, []),
            })
        )
    return graph
