from __future__ import annotations

from collections import Counter
import os
from pathlib import Path
import time
from typing import Any

from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from vibe.core.config import Neo4jMemoryConfig, SessionLoggingConfig
from vibe.core.memory.models import (
    KnowledgeEdge,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
)

CONCEPT_CATEGORIES = frozenset({"language", "framework", "api", "color", "theme"})
_GRAPH_TTL_S = 3.0
_cache: dict[str, tuple[float, KnowledgeGraph]] = {}


def _neo4j_config() -> Neo4jMemoryConfig:
    return Neo4jMemoryConfig(
        enabled=True,
        uri=os.environ.get("MNEME_NEO4J_URI", "bolt://localhost:7687"),
        username=os.environ.get("MNEME_NEO4J_USER", "neo4j"),
        password_env_var=os.environ.get("MNEME_NEO4J_PASSWORD_ENV", ""),
        database=os.environ.get("MNEME_NEO4J_DATABASE", "neo4j"),
    )


def _load_graph() -> KnowledgeGraph:
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "demo")
    cached = _cache.get(dataset)
    if cached is not None and time.monotonic() - cached[0] < _GRAPH_TTL_S:
        return cached[1]
    graph = _load_uncached(dataset)
    _cache[dataset] = (time.monotonic(), graph)
    return graph


def _load_uncached(dataset: str) -> KnowledgeGraph:
    from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore

    try:
        neo4j_graph = Neo4jKnowledgeGraphStore(_neo4j_config()).load(dataset=dataset)
        if neo4j_graph is not None and neo4j_graph.nodes:
            return neo4j_graph
    except Exception:
        pass
    try:
        from vibe.core.memory.service import KnowledgeGraphService

        return KnowledgeGraphService(SessionLoggingConfig()).refresh()
    except Exception:
        return KnowledgeGraph()


def _session_keys(node: KnowledgeNode) -> set[str]:
    return {node.id, node.id.split(":", 1)[-1], node.label}


def _index_sessions(graph: KnowledgeGraph) -> dict[str, KnowledgeNode]:
    index: dict[str, KnowledgeNode] = {}
    for node in graph.nodes:
        if node.type != KnowledgeNodeType.SESSION:
            continue
        for key in _session_keys(node):
            index[key] = node
    return index


def _session_project(graph: KnowledgeGraph, session_id: str) -> str | None:
    for edge in graph.edges:
        if (
            edge.source_id == session_id
            and edge.relation == KnowledgeRelation.IN_PROJECT
        ):
            return edge.target_id
    return None


def _session_node_edges(
    graph: KnowledgeGraph, sessions: dict[str, KnowledgeNode]
) -> dict[str, list[tuple[KnowledgeEdge, KnowledgeNode]]]:
    by_session: dict[str, list[tuple[KnowledgeEdge, KnowledgeNode]]] = {}
    node_relations = {
        KnowledgeRelation.PREFERS,
        KnowledgeRelation.USES,
        KnowledgeRelation.USED_TOOL,
        KnowledgeRelation.FAILED_WITH,
        KnowledgeRelation.AVOIDS,
    }
    for edge in graph.edges:
        if edge.relation not in node_relations:
            continue
        target = graph.get_node(edge.target_id)
        if target is None:
            continue
        for evidence in edge.evidence:
            session = sessions.get(evidence.session_id)
            if session is None:
                continue
            by_session.setdefault(session.id, []).append((edge, target))
    return by_session


def _dominant_category(pairs: list[tuple[KnowledgeEdge, KnowledgeNode]]) -> str:
    counts = Counter(
        node.category for _, node in pairs if node.category in CONCEPT_CATEGORIES
    )
    ranked = counts.most_common(1)
    return ranked[0][0] if ranked else "general"


def _node_summary(
    edge: KnowledgeEdge, session_id: str, sessions_by_id: dict[str, str]
) -> str:
    for evidence in edge.evidence:
        if sessions_by_id.get(evidence.session_id) == session_id:
            return evidence.excerpt
    if edge.evidence:
        return edge.evidence[0].excerpt
    return f"{edge.relation.value} · {edge.occurrences} observation(s)"


async def api_graph(request: Request) -> Response:
    graph = _load_graph()
    sessions = _index_sessions(graph)
    by_session = _session_node_edges(graph, sessions)
    projects = {
        node.id: node for node in graph.nodes if node.type == KnowledgeNodeType.PROJECT
    }

    clusters: dict[str, dict[str, Any]] = {}
    for session in {s.id: s for s in sessions.values()}.values():
        project_id = _session_project(graph, session.id)
        cluster_id = project_id or "cluster:unclustered"
        cluster = clusters.setdefault(
            cluster_id,
            {
                "id": cluster_id,
                "label": projects[project_id].label
                if project_id in projects
                else "Autres sessions",
                "sessions": [],
            },
        )
        pairs = by_session.get(session.id, [])
        cluster["sessions"].append({
            "id": session.id,
            "label": session.label,
            "category": _dominant_category(pairs),
            "nodeCount": len({node.id for _, node in pairs}),
        })

    payload = sorted(clusters.values(), key=lambda c: len(c["sessions"]), reverse=True)
    for cluster in payload:
        cluster["sessionCount"] = len(cluster["sessions"])
        cluster["categories"] = dict(
            Counter(s["category"] for s in cluster["sessions"])
        )
        cluster["sessions"].sort(key=lambda s: (s["category"], s["label"]))
    return JSONResponse({"clusters": payload})


async def api_session(request: Request) -> Response:
    session_id = request.path_params["session_id"]
    graph = _load_graph()
    sessions = _index_sessions(graph)
    session = sessions.get(session_id)
    if session is None:
        return JSONResponse({"error": "unknown session"}, status_code=404)
    sessions_by_id = {key: node.id for key, node in sessions.items()}
    by_session = _session_node_edges(graph, sessions)
    pairs = by_session.get(session.id, [])
    seen: set[str] = set()
    nodes: list[dict[str, Any]] = []
    for edge, node in pairs:
        if node.id in seen:
            continue
        seen.add(node.id)
        nodes.append({
            "id": node.id,
            "label": node.label,
            "type": node.type.value,
            "category": node.category or "general",
            "relation": edge.relation.value,
            "summary": _node_summary(edge, session.id, sessions_by_id),
            "evidence": [e.excerpt for e in edge.evidence[:3]],
        })
    return JSONResponse({
        "id": session.id,
        "label": session.label,
        "category": _dominant_category(pairs),
        "nodes": nodes,
    })


async def api_suggestions(request: Request) -> Response:
    from vibe.core.memory.service import KnowledgeGraphService

    prompt = request.query_params.get("prompt", "")
    graph = _load_graph()
    try:
        service = KnowledgeGraphService(SessionLoggingConfig())
        suggestions = service.suggestions(
            graph,
            prompt=prompt,
            current_project=Path.cwd(),
            limit=6,
            include_all_scopes=True,
        )
    except Exception:
        return JSONResponse({"suggestions": []})
    return JSONResponse({
        "suggestions": [
            {
                "label": s.label,
                "description": s.description,
                "category": s.category,
                "confidence": s.confidence,
                "evidenceCount": s.evidence_count,
            }
            for s in suggestions
        ]
    })


def session_graph_routes() -> list[Route]:
    return [
        Route("/api/graph", api_graph),
        Route("/api/session/{session_id}", api_session),
        Route("/api/suggestions", api_suggestions),
    ]
