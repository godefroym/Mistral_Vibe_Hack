from __future__ import annotations

from datetime import UTC, datetime
import hashlib
import os
from typing import Any, LiteralString, cast

from neo4j import GraphDatabase, ManagedTransaction

from vibe.core.config import Neo4jMemoryConfig
from vibe.core.logger import logger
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
    KnowledgeNodeType.CONCEPT: "Concept",
    KnowledgeNodeType.TOOL: "Tool",
}
_RELATION_TYPES = {
    KnowledgeRelation.STARTED: "STARTED",
    KnowledgeRelation.IN_PROJECT: "IN_PROJECT",
    KnowledgeRelation.PREFERS: "PREFERS",
    KnowledgeRelation.AVOIDS: "AVOIDS",
    KnowledgeRelation.USES: "USES",
    KnowledgeRelation.USED_TOOL: "USED_TOOL",
    KnowledgeRelation.FAILED_WITH: "FAILED_WITH",
    KnowledgeRelation.REFINES: "REFINES",
}
_RELATION_BY_TYPE = {value: relation for relation, value in _RELATION_TYPES.items()}


def _now() -> str:
    return datetime.now(UTC).isoformat()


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

    def load(self, *, dataset: str = "sessions") -> KnowledgeGraph | None:
        try:
            auth = self._auth()
            with GraphDatabase.driver(self.config.uri, auth=auth) as driver:
                driver.verify_connectivity()
                with driver.session(database=self.config.database) as session:
                    nodes = session.execute_read(self._read_nodes, dataset)
                    edges = session.execute_read(self._read_edges, dataset)
                    evidence = session.execute_read(self._read_evidence, dataset)
        except Exception as error:
            logger.warning("Neo4j load failed dataset=%s error=%s", dataset, error)
            return None
        by_edge: dict[tuple[str, str, str, str], list[KnowledgeEvidence]] = {}
        for row in evidence:
            key = (row["source_id"], row["relation"], row["target_id"], row["scope"])
            by_edge.setdefault(key, []).append(
                KnowledgeEvidence(
                    session_id=row["session_id"],
                    message_id=row.get("message_id"),
                    excerpt=row["excerpt"],
                    observed_at=row.get("observed_at"),
                )
            )
        graph = KnowledgeGraph()
        for row in nodes:
            node = _node_from_row(row)
            if node is not None:
                graph.add_node(node)
        for row in edges:
            edge = _edge_from_row(row, by_edge)
            if edge is not None:
                graph.edges.append(edge)
        return graph

    @staticmethod
    def _read_nodes(tx: ManagedTransaction, dataset: str) -> list[dict[str, Any]]:
        result = tx.run(
            "MATCH (node:VibeMemory {dataset: $dataset}) "
            "WHERE NOT node:Evidence "
            "RETURN node.memory_id AS memory_id, node.node_type AS node_type, "
            "node.display_label AS display_label, node.category AS category, "
            "COALESCE(node.enabled, true) AS enabled",
            dataset=dataset,
        )
        return [record.data() for record in result]

    def set_node_enabled(
        self, node_id: str, enabled: bool, *, dataset: str = "vibe"
    ) -> bool:
        try:
            with GraphDatabase.driver(self.config.uri, auth=self._auth()) as driver:
                driver.verify_connectivity()
                with driver.session(database=self.config.database) as session:
                    session.run(
                        "MATCH (n:VibeMemory {memory_id: $id, dataset: $d}) "
                        "SET n.enabled = $enabled",
                        id=node_id,
                        d=dataset,
                        enabled=enabled,
                    ).consume()
            return True
        except Exception as error:
            logger.warning("Neo4j set_node_enabled failed error=%s", error)
            return False

    @staticmethod
    def _read_edges(tx: ManagedTransaction, dataset: str) -> list[dict[str, Any]]:
        result = tx.run(
            "MATCH (source:VibeMemory {dataset: $dataset})-[relation]->"
            "(target:VibeMemory {dataset: $dataset}) "
            "WHERE NOT source:Evidence AND NOT target:Evidence "
            "AND type(relation) <> 'HAS_EVIDENCE' AND type(relation) <> 'SUPPORTS' "
            "RETURN source.memory_id AS source_id, type(relation) AS relation_type, "
            "target.memory_id AS target_id, relation.scope AS scope, "
            "relation.confidence AS confidence, relation.occurrences AS occurrences",
            dataset=dataset,
        )
        return [record.data() for record in result]

    @staticmethod
    def _read_evidence(tx: ManagedTransaction, dataset: str) -> list[dict[str, Any]]:
        result = tx.run(
            "MATCH (evidence:Evidence {dataset: $dataset})-[supports:SUPPORTS]->(target) "
            "MATCH (source)-[:HAS_EVIDENCE {target_id: target.memory_id}]->(evidence) "
            "RETURN source.memory_id AS source_id, supports.relation AS relation, "
            "target.memory_id AS target_id, supports.scope AS scope, "
            "evidence.session_id AS session_id, evidence.message_id AS message_id, "
            "evidence.excerpt AS excerpt, evidence.observed_at AS observed_at",
            dataset=dataset,
        )
        return [record.data() for record in result]

    def add_link(
        self,
        source_id: str,
        target_id: str,
        *,
        dataset: str = "vibe",
        relation: str = "REFINES",
        scope: str = "user",
    ) -> bool:
        try:
            with GraphDatabase.driver(self.config.uri, auth=self._auth()) as driver:
                driver.verify_connectivity()
                with driver.session(database=self.config.database) as session:
                    session.run(
                        "MATCH (s:VibeMemory {memory_id: $s, dataset: $d}) "
                        "MATCH (t:VibeMemory {memory_id: $t, dataset: $d}) "
                        "MERGE (s)-[r:REFINES {scope: $scope}]->(t) "
                        "SET r.confidence = 0.9, r.occurrences = 1, "
                        "r.generated_at = $ts, r.dataset = $d",
                        s=source_id,
                        t=target_id,
                        d=dataset,
                        scope=scope,
                        ts=_now(),
                    ).consume()
            return True
        except Exception as error:
            logger.warning("Neo4j add_link failed error=%s", error)
            return False

    def record_cli_session(
        self,
        *,
        session_label: str,
        project_id: str,
        project_label: str,
        concept_ids: list[str],
        dataset: str = "vibe",
    ) -> bool:
        # Stable id per request text: repeating the same ask updates one node
        # instead of piling up duplicates.
        digest = hashlib.sha256(session_label.strip().lower().encode()).hexdigest()[:10]
        session_id = f"session:cli-{digest}"
        session_raw = session_id.split(":", 1)[-1]
        try:
            with GraphDatabase.driver(self.config.uri, auth=self._auth()) as driver:
                driver.verify_connectivity()
                with driver.session(database=self.config.database) as neo:
                    neo.run(
                        "CREATE CONSTRAINT vibe_memory_id IF NOT EXISTS "
                        "FOR (node:VibeMemory) REQUIRE node.memory_id IS UNIQUE"
                    ).consume()
                    neo.run(
                        "MERGE (p:VibeMemory {memory_id: $pid}) "
                        "SET p:Project, p.node_type = 'project', "
                        "p.display_label = $plabel, p.name = $plabel, "
                        "p.dataset = $d, p.generated_at = $ts "
                        "MERGE (s:VibeMemory {memory_id: $sid}) "
                        "SET s:Session, s.node_type = 'session', "
                        "s.display_label = $label, s.name = $label, "
                        "s.category = 'session', s.dataset = $d, s.generated_at = $ts "
                        "MERGE (s)-[:IN_PROJECT {scope: $pid}]->(p)",
                        sid=session_id,
                        label=session_label,
                        pid=project_id,
                        plabel=project_label,
                        d=dataset,
                        ts=_now(),
                    ).consume()
                    for concept_id in concept_ids:
                        neo.run(
                            "MATCH (c:VibeMemory {memory_id: $cid, dataset: $d}) "
                            "MATCH (p:VibeMemory {memory_id: $pid, dataset: $d}) "
                            "MERGE (p)-[r:PREFERS {scope: $pid}]->(c) "
                            "SET r.confidence = 0.9, r.occurrences = 1, "
                            "r.generated_at = $ts, r.dataset = $d "
                            "MERGE (e:VibeMemory:Evidence {memory_id: $eid}) "
                            "SET e.excerpt = $excerpt, e.session_id = $sraw, "
                            "e.dataset = $d, e.generated_at = $ts "
                            "MERGE (p)-[:HAS_EVIDENCE {target_id: $cid}]->(e) "
                            "MERGE (e)-[:SUPPORTS {relation: 'prefers', scope: $pid}]->(c)",
                            cid=concept_id,
                            pid=project_id,
                            d=dataset,
                            ts=_now(),
                            eid=f"evidence:cli-{digest}-{hashlib.sha256(concept_id.encode()).hexdigest()[:8]}",
                            excerpt=f"{session_label}: reused {concept_id.split(':')[-1]} from past sessions.",
                            sraw=session_raw,
                        ).consume()
            return True
        except Exception as error:
            logger.warning("Neo4j record_cli_session failed error=%s", error)
            return False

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


def _node_from_row(row: dict[str, Any]) -> KnowledgeNode | None:
    raw_type = row.get("node_type")
    memory_id = row.get("memory_id")
    if not isinstance(raw_type, str) or not isinstance(memory_id, str):
        return None
    try:
        node_type = KnowledgeNodeType(raw_type)
    except ValueError:
        return None
    category = row.get("category")
    return KnowledgeNode(
        id=memory_id,
        type=node_type,
        label=str(row.get("display_label") or memory_id),
        category=category if isinstance(category, str) else None,
        enabled=bool(row.get("enabled", True)),
    )


def _edge_from_row(
    row: dict[str, Any],
    evidence_by_edge: dict[tuple[str, str, str, str], list[KnowledgeEvidence]],
) -> KnowledgeEdge | None:
    relation_type = row.get("relation_type")
    source_id = row.get("source_id")
    target_id = row.get("target_id")
    scope = row.get("scope")
    if not all(
        isinstance(v, str) for v in (relation_type, source_id, target_id, scope)
    ):
        return None
    relation = _RELATION_BY_TYPE.get(cast(str, relation_type))
    if relation is None:
        return None
    key = (cast(str, source_id), relation.value, cast(str, target_id), cast(str, scope))
    confidence = row.get("confidence")
    occurrences = row.get("occurrences")
    return KnowledgeEdge(
        source_id=cast(str, source_id),
        relation=relation,
        target_id=cast(str, target_id),
        scope=cast(str, scope),
        confidence=float(confidence) if isinstance(confidence, (int, float)) else 0.5,
        occurrences=int(occurrences) if isinstance(occurrences, (int, float)) else 1,
        evidence=evidence_by_edge.get(key, []),
    )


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
