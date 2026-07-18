from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from vibe.core.config import Neo4jMemoryConfig, SessionLoggingConfig
from vibe.core.memory import (
    KnowledgeGraph,
    KnowledgeGraphService,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
    Neo4jSyncResult,
)
from vibe.core.memory._demo import build_demo_knowledge_graph
from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore
from vibe.core.memory.models import KnowledgeEvidence


class FakeResult:
    def __init__(self, records: list[dict[str, Any]] | None = None) -> None:
        self.records = records or []

    def consume(self) -> None:
        return None

    def __iter__(self):
        return iter(FakeRecord(record) for record in self.records)


class FakeRecord(dict[str, Any]):
    def data(self) -> dict[str, Any]:
        return dict(self)


class FakeTransaction:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def run(self, query: str, **parameters: Any) -> FakeResult:
        self.calls.append((query, parameters))
        return FakeResult()


class FakeSession:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self.transaction = FakeTransaction()

    def __enter__(self) -> FakeSession:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def run(self, query: str, **parameters: Any) -> FakeResult:
        self.calls.append((query, parameters))
        return FakeResult()

    def execute_write(self, callback: Any, graph: KnowledgeGraph, dataset: str) -> None:
        callback(self.transaction, graph, dataset)


class FakeDriver:
    def __init__(self) -> None:
        self.session_instance = FakeSession()
        self.database: str | None = None
        self.connectivity_verified = False

    def __enter__(self) -> FakeDriver:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def verify_connectivity(self) -> None:
        self.connectivity_verified = True

    def session(self, *, database: str) -> FakeSession:
        self.database = database
        return self.session_instance


def _small_graph() -> KnowledgeGraph:
    graph = KnowledgeGraph(generated_at="2026-07-18T12:00:00+00:00")
    graph.add_node(KnowledgeNode(id="user:1", type=KnowledgeNodeType.USER, label="Ada"))
    graph.add_node(
        KnowledgeNode(
            id="concept:python",
            type=KnowledgeNodeType.CONCEPT,
            label="Python",
            category="language",
        )
    )
    graph.add_edge(
        source_id="user:1",
        relation=KnowledgeRelation.PREFERS,
        target_id="concept:python",
        scope="global",
        confidence=0.95,
        evidence=KnowledgeEvidence(
            session_id="session-1",
            message_id="message-1",
            excerpt="I prefer Python.",
            observed_at="2026-07-18T11:00:00+00:00",
        ),
    )
    return graph


def test_sync_writes_typed_nodes_relationships_and_evidence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("TEST_NEO4J_PASSWORD", "secret")
    driver = FakeDriver()
    captured: dict[str, Any] = {}

    def fake_driver(uri: str, *, auth: tuple[str, str] | None) -> FakeDriver:
        captured.update(uri=uri, auth=auth)
        return driver

    monkeypatch.setattr("vibe.core.memory._neo4j.GraphDatabase.driver", fake_driver)
    store = Neo4jKnowledgeGraphStore(
        Neo4jMemoryConfig(
            enabled=True,
            uri="bolt://graph.example:7687",
            username="vibe",
            password_env_var="TEST_NEO4J_PASSWORD",
            database="memory",
        )
    )

    result = store.sync(_small_graph())

    assert result == Neo4jSyncResult(
        node_count=2,
        edge_count=1,
        evidence_count=1,
        database="memory",
        dataset="sessions",
    )
    assert captured == {"uri": "bolt://graph.example:7687", "auth": ("vibe", "secret")}
    assert driver.connectivity_verified
    assert driver.database == "memory"
    assert (
        "CREATE CONSTRAINT vibe_memory_id IF NOT EXISTS"
        in driver.session_instance.calls[0][0]
    )
    queries = "\n".join(query for query, _ in driver.session_instance.transaction.calls)
    assert "MATCH (node:VibeMemory {dataset: $dataset}) DETACH DELETE node" in queries
    assert ":User" in queries
    assert ":Concept" in queries
    assert ":PREFERS" in queries
    assert ":Evidence" in queries
    assert ":HAS_EVIDENCE" in queries
    assert ":SUPPORTS" in queries


def test_sync_requires_configured_password_environment_variable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("MISSING_NEO4J_PASSWORD", raising=False)
    store = Neo4jKnowledgeGraphStore(
        Neo4jMemoryConfig(enabled=True, password_env_var="MISSING_NEO4J_PASSWORD")
    )

    with pytest.raises(RuntimeError, match="MISSING_NEO4J_PASSWORD"):
        store.sync(KnowledgeGraph())


def test_load_reconstructs_typed_graph(monkeypatch: pytest.MonkeyPatch) -> None:
    driver = FakeDriver()

    def fake_run(query: str, **parameters: Any) -> FakeResult:
        assert parameters["dataset"] == "sessions"
        if "node.node_type IS NOT NULL" in query:
            return FakeResult([
                {
                    "id": "user:1",
                    "type": "user",
                    "label": "Ada",
                    "category": None,
                    "generated_at": "2026-07-18T12:00:00+00:00",
                },
                {
                    "id": "concept:python",
                    "type": "concept",
                    "label": "Python",
                    "category": "language",
                    "generated_at": "2026-07-18T12:00:00+00:00",
                },
            ])
        if "type(relation) IN" in query:
            assert "PREFERS" in parameters["relation_types"]
            return FakeResult([
                {
                    "source_id": "user:1",
                    "relation": "PREFERS",
                    "target_id": "concept:python",
                    "scope": "global",
                    "confidence": 0.95,
                    "occurrences": 2,
                }
            ])
        return FakeResult([
            {
                "source_id": "user:1",
                "target_id": "concept:python",
                "relation": "prefers",
                "scope": "global",
                "session_id": "session-1",
                "message_id": "message-1",
                "excerpt": "I prefer Python.",
                "observed_at": "2026-07-18T11:00:00+00:00",
            }
        ])

    monkeypatch.setattr(driver.session_instance, "run", fake_run)
    monkeypatch.setattr(
        "vibe.core.memory._neo4j.GraphDatabase.driver", lambda uri, *, auth: driver
    )

    graph = Neo4jKnowledgeGraphStore(
        Neo4jMemoryConfig(enabled=True, password_env_var="")
    ).load()

    assert graph.generated_at == "2026-07-18T12:00:00+00:00"
    assert [node.label for node in graph.nodes] == ["Ada", "Python"]
    assert graph.edges[0].relation == KnowledgeRelation.PREFERS
    assert graph.edges[0].occurrences == 2
    assert graph.edges[0].evidence[0].excerpt == "I prefer Python."


def test_refresh_syncs_to_neo4j_when_enabled(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    expected = Neo4jSyncResult(
        node_count=0,
        edge_count=0,
        evidence_count=0,
        database="neo4j",
        dataset="sessions",
    )
    sync_calls: list[KnowledgeGraph] = []

    def fake_sync(
        _store: Neo4jKnowledgeGraphStore, graph: KnowledgeGraph
    ) -> Neo4jSyncResult:
        sync_calls.append(graph)
        return expected

    monkeypatch.setattr(Neo4jKnowledgeGraphStore, "sync", fake_sync)
    service = KnowledgeGraphService(
        SessionLoggingConfig(save_dir=str(tmp_path), enabled=True),
        neo4j_config=Neo4jMemoryConfig(enabled=True),
    )

    graph = service.refresh()

    assert sync_calls == [graph]
    assert service.last_neo4j_sync == expected


def test_demo_graph_is_dense_and_spans_many_projects() -> None:
    graph = build_demo_knowledge_graph()

    session_count = sum(node.type == KnowledgeNodeType.SESSION for node in graph.nodes)
    project_count = sum(node.type == KnowledgeNodeType.PROJECT for node in graph.nodes)
    evidence_count = sum(len(edge.evidence) for edge in graph.edges)
    relations = {edge.relation for edge in graph.edges}

    assert project_count == 12
    assert session_count == 96
    assert len(graph.nodes) > 150
    assert len(graph.edges) > 300
    assert evidence_count > 650
    assert relations == set(KnowledgeRelation)
