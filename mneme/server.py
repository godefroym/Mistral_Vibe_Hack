from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import contextlib
import json
import os
from pathlib import Path
from typing import Any

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse, Response
from starlette.routing import Route, WebSocketRoute
from starlette.websockets import WebSocket, WebSocketDisconnect
import uvicorn

from mneme.config import SERVER_HOST, SERVER_PORT, memory_path, retrieval_log_path
from mneme.graph import MemoryGraph

STATIC_DIR = Path(__file__).parent / "static"
POLL_INTERVAL_S = 0.5


def _project_root() -> Path:
    return Path(os.environ.get("MNEME_PROJECT_ROOT", "") or Path.cwd())


def _est_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def _graph_payload(graph: MemoryGraph) -> dict[str, Any]:
    return graph.model_dump(mode="json", exclude={"nodes": {"__all__": {"embedding"}}})


class MnemeState:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.clients: set[WebSocket] = set()
        self.tokens_saved_total = 0
        self._log_offset = 0
        self._memory_mtime = 0.0

    @property
    def memory_file(self) -> Path:
        return memory_path(self.root)

    @property
    def log_file(self) -> Path:
        return retrieval_log_path(self.root)

    def load_graph(self) -> MemoryGraph:
        return MemoryGraph.load(self.memory_file)

    async def broadcast(self, message: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in self.clients:
            try:
                await ws.send_json(message)
            except (WebSocketDisconnect, RuntimeError):
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

    def catch_up_log(self) -> list[dict[str, Any]]:
        if not self.log_file.exists():
            self._log_offset = 0
            return []
        size = self.log_file.stat().st_size
        if size < self._log_offset:
            self._log_offset = 0
        if size == self._log_offset:
            return []
        with self.log_file.open() as f:
            f.seek(self._log_offset)
            chunk = f.read()
            self._log_offset = f.tell()
        entries: list[dict[str, Any]] = []
        for line in chunk.splitlines():
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(entry, dict):
                entries.append(entry)
        return entries

    def tokens_saved_for(self, graph: MemoryGraph, node_ids: list[str]) -> int:
        total = sum(_est_tokens(n.text) for n in graph.active_nodes())
        retrieved = sum(
            _est_tokens(n.text)
            for node_id in node_ids
            if (n := graph.node_by_id(node_id)) is not None
        )
        return max(0, total - retrieved)

    def replay_history_silently(self) -> None:
        graph = self.load_graph()
        for entry in self.catch_up_log():
            node_ids = [str(i) for i in entry.get("node_ids", [])]
            self.tokens_saved_total += self.tokens_saved_for(graph, node_ids)

    async def watch(self) -> None:
        while True:
            try:
                await self._tick()
            except OSError:
                pass
            await asyncio.sleep(POLL_INTERVAL_S)

    async def _tick(self) -> None:
        mtime = self.memory_file.stat().st_mtime if self.memory_file.exists() else 0.0
        graph: MemoryGraph | None = None
        if mtime != self._memory_mtime:
            self._memory_mtime = mtime
            graph = self.load_graph()
            await self.broadcast({"type": "graph", "graph": _graph_payload(graph)})
        entries = self.catch_up_log()
        if not entries:
            return
        graph = graph or self.load_graph()
        for entry in entries:
            node_ids = [str(i) for i in entry.get("node_ids", [])]
            saved = self.tokens_saved_for(graph, node_ids)
            self.tokens_saved_total += saved
            await self.broadcast({
                "type": "node_retrieved",
                "node_ids": node_ids,
                "task": str(entry.get("task", "")),
                "tokens_saved": saved,
                "tokens_saved_total": self.tokens_saved_total,
            })


def _state(request: Request | WebSocket) -> MnemeState:
    state = request.app.state.mneme
    assert isinstance(state, MnemeState)
    return state


async def index(request: Request) -> Response:
    return FileResponse(STATIC_DIR / "index.html")


async def cytoscape_js(request: Request) -> Response:
    return FileResponse(STATIC_DIR / "cytoscape.min.js")


async def api_graph(request: Request) -> Response:
    state = _state(request)
    return JSONResponse(_graph_payload(state.load_graph()))


async def api_toggle_cluster(request: Request) -> Response:
    state = _state(request)
    graph = state.load_graph()
    cluster = graph.cluster_by_id(request.path_params["cluster_id"])
    if cluster is None:
        return JSONResponse({"error": "unknown cluster"}, status_code=404)
    cluster.enabled = not cluster.enabled
    graph.save(state.memory_file)
    return JSONResponse({"id": cluster.id, "enabled": cluster.enabled})


async def api_rename_cluster(request: Request) -> Response:
    state = _state(request)
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "invalid json"}, status_code=400)
    name = str(body.get("name", "")).strip() if isinstance(body, dict) else ""
    if not name:
        return JSONResponse({"error": "name required"}, status_code=400)
    graph = state.load_graph()
    cluster = graph.cluster_by_id(request.path_params["cluster_id"])
    if cluster is None:
        return JSONResponse({"error": "unknown cluster"}, status_code=404)
    cluster.name = name
    cluster.manual = True
    graph.save(state.memory_file)
    return JSONResponse({"id": cluster.id, "name": cluster.name})


async def ws_endpoint(websocket: WebSocket) -> None:
    state = _state(websocket)
    await websocket.accept()
    state.clients.add(websocket)
    try:
        await websocket.send_json({
            "type": "graph",
            "graph": _graph_payload(state.load_graph()),
        })
        await websocket.send_json({
            "type": "counter",
            "tokens_saved_total": state.tokens_saved_total,
        })
        while True:
            await websocket.receive_text()
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        state.clients.discard(websocket)


@contextlib.asynccontextmanager
async def lifespan(app: Starlette) -> AsyncGenerator[None]:
    state = MnemeState(_project_root())
    state.replay_history_silently()
    app.state.mneme = state
    task = asyncio.create_task(state.watch())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


def build_app() -> Starlette:
    return Starlette(
        routes=[
            Route("/", index),
            Route("/static/cytoscape.min.js", cytoscape_js),
            Route("/api/graph", api_graph),
            Route(
                "/api/clusters/{cluster_id}/toggle",
                api_toggle_cluster,
                methods=["POST"],
            ),
            Route(
                "/api/clusters/{cluster_id}/rename",
                api_rename_cluster,
                methods=["POST"],
            ),
            WebSocketRoute("/ws", ws_endpoint),
        ],
        lifespan=lifespan,
    )


def main() -> None:
    uvicorn.run(build_app(), host=SERVER_HOST, port=SERVER_PORT, log_level="warning")


if __name__ == "__main__":
    main()
