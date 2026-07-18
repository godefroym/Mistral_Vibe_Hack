from __future__ import annotations

import asyncio
from datetime import UTC, datetime
import json
from typing import Any

import httpx
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from mneme.cluster import recluster
from mneme.config import (
    API_RETRIES,
    API_TIMEOUT_S,
    ARBITER_MODEL,
    CURATOR_MODEL,
    MISTRAL_API_URL,
    api_key,
    memory_path,
)
from mneme.embeddings import embed_text
from mneme.graph import Edge, EdgeKind, MemoryGraph, Node, NodeType
from mneme.retrieval import memory_search

CATEGORY_BY_TYPE = {
    NodeType.FACT: "reasoning",
    NodeType.CONVENTION: "techniques",
    NodeType.DECISION: "functions",
    NodeType.PREFERENCE: "creative",
    NodeType.GOTCHA: "development",
    NodeType.GLOSSARY: "reasoning",
}
MISTRAL_PALETTE = ("#FF8205", "#FA500F", "#FFAF00", "#E10500", "#FFD800", "#B45309")
STITCHED_COLOR = "#FF1493"
MAX_TITLE_LEN = 64
CHAT_CONTEXT_NODES = 6


def _cluster_color(graph: MemoryGraph, cluster_id: str | None) -> str:
    if cluster_id is None:
        return "#9E9E9E"
    ids = [c.id for c in graph.clusters]
    idx = ids.index(cluster_id) if cluster_id in ids else 0
    return MISTRAL_PALETTE[idx % len(MISTRAL_PALETTE)]


def _degree(graph: MemoryGraph, node_id: str) -> int:
    return sum(node_id in {e.source, e.target} for e in graph.edges)


def _to_planet(graph: MemoryGraph, node: Node) -> dict[str, Any]:
    cluster = graph.cluster_by_id(node.cluster_id) if node.cluster_id else None
    title = (
        node.text
        if len(node.text) <= MAX_TITLE_LEN
        else node.text[:MAX_TITLE_LEN] + "…"
    )
    key_points = [
        {"id": f"kp-{node.id}-0", "text": f"Type: {node.type.value}", "checked": False},
        {
            "id": f"kp-{node.id}-1",
            "text": f"Cluster: {cluster.name if cluster else 'unclustered'}",
            "checked": False,
        },
        {"id": f"kp-{node.id}-2", "text": node.text[:120], "checked": False},
    ]
    return {
        "id": node.id,
        "title": title,
        "category": "stitched"
        if node.type == NodeType.GLOSSARY and node.id.startswith("stitch")
        else CATEGORY_BY_TYPE.get(node.type, "reasoning"),
        "keyPoints": key_points,
        "summary": node.text,
        "textContent": node.text,
        "createdAt": node.created_at,
        "size": min(32, 18 + 3 * _degree(graph, node.id)),
        "color": "#8b93a8"
        if cluster is not None and not cluster.enabled
        else _cluster_color(graph, node.cluster_id),
    }


def _payload(graph: MemoryGraph) -> dict[str, Any]:
    return {
        "nodes": [_to_planet(graph, n) for n in graph.nodes],
        "links": [{"source": e.source, "target": e.target} for e in graph.edges],
        "clusters": [c.model_dump() for c in graph.clusters],
    }


def _chat_mistral(
    model: str, system: str, messages: list[dict[str, str]], *, json_mode: bool = False
) -> str | None:
    key = api_key()
    if not key:
        return None
    payload: dict[str, Any] = {
        "model": model,
        "temperature": 0.4,
        "messages": [{"role": "system", "content": system}, *messages],
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    for _ in range(API_RETRIES + 1):
        try:
            response = httpx.post(
                f"{MISTRAL_API_URL}/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json=payload,
                timeout=API_TIMEOUT_S,
            )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            return content if isinstance(content, str) else None
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            continue
    return None


async def api_conversations(request: Request) -> Response:
    graph = MemoryGraph.load(memory_path())
    return JSONResponse(_payload(graph))


async def api_plant(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    title = str(body.get("title", "")).strip()
    text = str(body.get("textContent", "")).strip()
    if not title or not text:
        return JSONResponse(
            {"error": "Title and content are required"}, status_code=400
        )

    def plant() -> tuple[MemoryGraph, Node]:
        graph = MemoryGraph.load(memory_path())
        node_text = f"{title}: {text}" if title.lower() not in text.lower() else text
        node = Node(
            type=NodeType.FACT,
            text=node_text[:300],
            embedding=embed_text(node_text[:300]) or [],
        )
        graph.add_node(node)
        recluster(graph)
        graph.save(memory_path())
        return graph, node

    graph, node = await asyncio.to_thread(plant)
    return JSONResponse({
        "success": True,
        "node": _to_planet(graph, node),
        "nodes": _payload(graph)["nodes"],
    })


async def api_link(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    source, target = str(body.get("source", "")), str(body.get("target", ""))
    graph = MemoryGraph.load(memory_path())
    if graph.node_by_id(source) is None or graph.node_by_id(target) is None:
        return JSONResponse({"error": "unknown node"}, status_code=404)
    if not any(e.source == source and e.target == target for e in graph.edges):
        graph.edges.append(Edge(source=source, target=target, kind=EdgeKind.REFINES))
        graph.save(memory_path())
    return JSONResponse({"success": True, "links": _payload(graph)["links"]})


async def api_delete(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    node_id = str(body.get("id", ""))
    graph = MemoryGraph.load(memory_path())
    graph.nodes = [n for n in graph.nodes if n.id != node_id]
    graph.edges = [e for e in graph.edges if node_id not in {e.source, e.target}]
    graph.save(memory_path())
    payload = _payload(graph)
    return JSONResponse({
        "success": True,
        "nodes": payload["nodes"],
        "links": payload["links"],
    })


async def api_update_checks(request: Request) -> Response:
    return JSONResponse({"success": True})


async def api_stitch(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    items = body.get("checkedItems") or []
    if not isinstance(items, list) or not items:
        return JSONResponse({"error": "No checked items provided"}, status_code=400)
    title = str(body.get("title", "")).strip() or "Stitched memory"
    points = "\n".join(
        f"- {i.get('text', '')} (from {i.get('sourceTitle', '?')})" for i in items
    )

    def stitch() -> tuple[MemoryGraph, Node]:
        raw = _chat_mistral(
            CURATOR_MODEL,
            'Synthesize these memory fragments into ONE dense insight sentence (max 220 chars). Reply JSON only: {"text": "..."}',
            [{"role": "user", "content": points}],
            json_mode=True,
        )
        text = ""
        if raw:
            try:
                parsed = json.loads(raw)
                text = str(parsed.get("text", "")).strip()
            except (json.JSONDecodeError, AttributeError):
                text = ""
        if not text:
            text = f"{title}: " + "; ".join(
                str(i.get("text", ""))[:60] for i in items[:4]
            )
        graph = MemoryGraph.load(memory_path())
        node = Node(
            id="stitch" + datetime.now(UTC).strftime("%H%M%S%f")[:10],
            type=NodeType.GLOSSARY,
            text=text[:300],
            embedding=embed_text(text[:300]) or [],
        )
        graph.add_node(node)
        for parent_id in {str(i.get("nodeId", "")) for i in items}:
            if graph.node_by_id(parent_id) is not None:
                graph.edges.append(
                    Edge(source=node.id, target=parent_id, kind=EdgeKind.PART_OF)
                )
        graph.save(memory_path())
        return graph, node

    graph, node = await asyncio.to_thread(stitch)
    return JSONResponse({"success": True, "node": _to_planet(graph, node)})


async def api_chat(request: Request) -> Response:
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    messages = body.get("messages")
    if not isinstance(messages, list) or not messages:
        return JSONResponse({"error": "Missing messages"}, status_code=400)
    chat_messages = [
        {"role": str(m.get("role", "user")), "content": str(m.get("content", ""))}
        for m in messages
        if isinstance(m, dict)
    ]
    referenced = body.get("referencedNodeIds") or []

    def answer() -> str | None:
        graph = MemoryGraph.load(memory_path())
        picked = [n for n in graph.nodes if n.id in referenced]
        last_user = next(
            (m["content"] for m in reversed(chat_messages) if m["role"] == "user"), ""
        )
        if not picked and last_user:
            picked = memory_search(last_user, graph)[:CHAT_CONTEXT_NODES]
        context = "\n".join(f"- [{n.type.value}] {n.text}" for n in picked)
        system = (
            "You are MNEME, the persistent memory of Mistral Vibe. Answer using the "
            "project memory below when relevant; be concise and markdown-formatted.\n"
            f"Project memory:\n{context or '(empty graph)'}"
        )
        return _chat_mistral(ARBITER_MODEL, system, chat_messages)

    reply = await asyncio.to_thread(answer)
    if reply is None:
        reply = "[offline] MNEME cannot reach the Mistral API right now — check MISTRAL_API_KEY."
    return JSONResponse({"success": True, "reply": reply})


def planet_routes() -> list[Route]:
    return [
        Route("/api/conversations", api_conversations),
        Route("/api/conversations", api_plant, methods=["POST"]),
        Route("/api/conversations/link", api_link, methods=["POST"]),
        Route("/api/conversations/delete", api_delete, methods=["POST"]),
        Route("/api/conversations/update-checks", api_update_checks, methods=["POST"]),
        Route("/api/conversations/stitch", api_stitch, methods=["POST"]),
        Route("/api/chat", api_chat, methods=["POST"]),
    ]
