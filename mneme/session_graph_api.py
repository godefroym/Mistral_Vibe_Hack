from __future__ import annotations

import asyncio
from collections import Counter
import contextlib
import json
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

CONCEPT_CATEGORIES = frozenset({
    "decision",
    "gotcha",
    "pattern",
    "architecture",
    "language",
    "framework",
    "api",
    "database",
    "theme",
    "color",
})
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
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "vibe")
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


_RELATION_VERB = {
    "prefers": "preferred",
    "uses": "used",
    "used_tool": "tool invoked",
    "failed_with": "failed",
    "avoids": "avoided",
    "refines": "refines",
}


def _node_summary(
    edge: KnowledgeEdge,
    node_label: str,
    session_id: str,
    sessions_by_id: dict[str, str],
) -> str:
    excerpt = next(
        (
            e.excerpt
            for e in edge.evidence
            if sessions_by_id.get(e.session_id) == session_id
        ),
        edge.evidence[0].excerpt if edge.evidence else "",
    )
    verb = _RELATION_VERB.get(edge.relation.value, edge.relation.value)
    count = len({e.session_id for e in edge.evidence}) or 1
    plural = "session" if count == 1 else "sessions"
    base = (
        f"{node_label} — {verb}, seen across {count} {plural} "
        f"({edge.confidence:.0%} confidence)."
    )
    return f"{base} {excerpt}" if excerpt else base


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
                else "Other sessions",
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
        cluster["topCategory"] = (
            Counter(s["category"] for s in cluster["sessions"]).most_common(1)[0][0]
            if cluster["sessions"]
            else "general"
        )
        cluster["sessions"].sort(key=lambda s: (s["category"], s["label"]))
    return JSONResponse({"clusters": payload, "links": _cluster_links(payload, graph)})


def _cluster_links(
    clusters: list[dict[str, Any]], graph: KnowledgeGraph
) -> list[dict[str, Any]]:
    links: list[dict[str, Any]] = []
    by_cat: dict[str, list[str]] = {}
    for c in clusters:
        by_cat.setdefault(c["topCategory"], []).append(c["id"])
    for members in by_cat.values():
        for other in members[1:]:
            links.append({"source": members[0], "target": other, "kind": "related"})
    cluster_ids = {c["id"] for c in clusters}
    for edge in graph.edges:
        if (
            edge.relation == KnowledgeRelation.REFINES
            and edge.source_id in cluster_ids
            and edge.target_id in cluster_ids
        ):
            links.append({
                "source": edge.source_id,
                "target": edge.target_id,
                "kind": "user",
            })
    return links


async def api_link(request: Request) -> Response:
    from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore

    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    source, target = str(body.get("source", "")), str(body.get("target", ""))
    if not source or not target or source == target:
        return JSONResponse({"error": "source and target required"}, status_code=400)
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "vibe")
    ok = await asyncio.to_thread(
        Neo4jKnowledgeGraphStore(_neo4j_config()).add_link,
        source,
        target,
        dataset=dataset,
    )
    _cache.clear()
    return JSONResponse({"success": ok})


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
            "enabled": node.enabled,
            "summary": _node_summary(edge, node.label, session.id, sessions_by_id),
            "evidence": [e.excerpt for e in edge.evidence[:5]],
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


_CHAT_SYSTEM = """You are MNEME, the persistent memory of Mistral Vibe.
You help the user design and build their projects.
The "memories" below come from their past sessions: real decisions, gotchas and
conventions they already settled on. Treat them as binding project constraints
when relevant, and state explicitly which ones you are reusing and why.
Answer in English, in markdown, concrete and well structured."""


def _mistral_chat(system: str, messages: list[dict[str, str]]) -> str | None:
    import logging

    import httpx

    from mneme.config import (
        API_RETRIES,
        ARBITER_MODEL,
        CHAT_TIMEOUT_S,
        MISTRAL_API_URL,
        api_key,
    )

    log = logging.getLogger("mneme")
    key = api_key()
    if not key:
        log.warning("mneme chat: no MISTRAL_API_KEY resolved")
        return None
    payload = {
        "model": ARBITER_MODEL,
        "temperature": 0.4,
        "messages": [{"role": "system", "content": system}, *messages],
    }
    for _ in range(API_RETRIES + 1):
        try:
            response = httpx.post(
                f"{MISTRAL_API_URL}/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json=payload,
                timeout=CHAT_TIMEOUT_S,
            )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            return content if isinstance(content, str) else None
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as error:
            log.warning("mneme chat call failed: %r", error)
            continue
    return None


async def api_chat(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    raw_messages = body.get("messages")
    if not isinstance(raw_messages, list) or not raw_messages:
        return JSONResponse({"error": "messages required"}, status_code=400)
    messages = [
        {"role": str(m.get("role", "user")), "content": str(m.get("content", ""))}
        for m in raw_messages
        if isinstance(m, dict)
    ]
    memories = [m for m in (body.get("memories") or []) if isinstance(m, dict)]
    if memories:
        context = "\n".join(
            f"- {m.get('label', '')} : {m.get('description') or m.get('summary') or ''}"
            for m in memories
        )
        system = f"{_CHAT_SYSTEM}\n\nMemories the user selected:\n{context}"
    else:
        system = f"{_CHAT_SYSTEM}\n\n(No memory selected for this answer.)"

    reply = await asyncio.to_thread(_mistral_chat, system, messages)
    if reply is None:
        reply = "[offline] Could not reach the Mistral API — check MISTRAL_API_KEY."

    # One shared transcript so the CLI sees what happened in the app.
    with contextlib.suppress(Exception):
        from mneme.conversation import append_turn

        last_user = next(
            (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
        )
        labels = [str(m.get("label", "")) for m in memories]
        await asyncio.to_thread(append_turn, "user", last_user, source="app")
        await asyncio.to_thread(
            append_turn, "assistant", reply, memories=labels, source="app"
        )

    if memories:
        last_user = next(
            (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
        )
        with contextlib.suppress(Exception):
            from mneme.cli_bridge import record_picks

            await asyncio.to_thread(
                record_picks, last_user, [str(m.get("label", "")) for m in memories]
            )
        _cache.clear()
    return JSONResponse({"reply": reply})


async def api_conversation(request: Request) -> Response:
    from mneme.conversation import read_turns

    turns = await asyncio.to_thread(read_turns)
    return JSONResponse({"turns": turns})


async def api_conversation_reset(request: Request) -> Response:
    from mneme.conversation import conversation_path

    def clear() -> None:
        path = conversation_path()
        if path.is_file():
            path.unlink()

    with contextlib.suppress(OSError):
        await asyncio.to_thread(clear)
    return JSONResponse({"success": True})


async def api_locate(request: Request) -> Response:
    """Where does a memory live? -> cluster + session so the UI can jump there."""
    label = request.query_params.get("label", "").strip()
    if not label:
        return JSONResponse({"error": "label required"}, status_code=400)
    graph = _load_graph()
    node = next((n for n in graph.nodes if n.label == label), None)
    if node is None:
        return JSONResponse({"error": "unknown memory"}, status_code=404)

    sessions = _index_sessions(graph)
    for edge in graph.edges:
        if edge.target_id != node.id:
            continue
        for evidence in edge.evidence:
            session = sessions.get(evidence.session_id)
            if session is None:
                continue
            return JSONResponse({
                "nodeId": node.id,
                "sessionId": session.id,
                "clusterId": _session_project(graph, session.id),
            })
    return JSONResponse({"nodeId": node.id, "sessionId": None, "clusterId": None})


async def api_node_toggle(request: Request) -> Response:
    from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore

    node_id = request.path_params["node_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        body = {}
    enabled = bool(body.get("enabled", False))
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "vibe")
    ok = await asyncio.to_thread(
        Neo4jKnowledgeGraphStore(_neo4j_config()).set_node_enabled,
        node_id,
        enabled,
        dataset=dataset,
    )
    _cache.clear()
    return JSONResponse({"success": ok, "id": node_id, "enabled": enabled})


def graph_signature() -> tuple[int, int]:
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "vibe")
    graph = _load_uncached(dataset)
    _cache[dataset] = (time.monotonic(), graph)
    return (len(graph.nodes), len(graph.edges))


def session_graph_routes() -> list[Route]:
    return [
        Route("/api/graph", api_graph),
        Route("/api/session/{session_id}", api_session),
        Route("/api/suggestions", api_suggestions),
        Route("/api/link", api_link, methods=["POST"]),
        Route("/api/chat", api_chat, methods=["POST"]),
        Route("/api/node/{node_id}/toggle", api_node_toggle, methods=["POST"]),
        Route("/api/conversation", api_conversation),
        Route("/api/conversation/reset", api_conversation_reset, methods=["POST"]),
        Route("/api/locate", api_locate),
    ]
