from __future__ import annotations

import asyncio
import logging

from mneme.config import RECALL_TIMEOUT_S, is_disabled
from mneme.curator import curate_and_store
from mneme.graph import MemoryGraph
from mneme.retrieval import format_for_context, memory_search

logger = logging.getLogger("mneme")

_capture_tasks: set[asyncio.Task[None]] = set()
_session_cursors: dict[str, int] = {}


async def recall_memory(user_msg: str) -> str | None:
    if is_disabled():
        return None
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(_recall_sync, user_msg), RECALL_TIMEOUT_S
        )
    except Exception:
        logger.warning("mneme recall failed", exc_info=True)
        return None


def spawn_capture(session_id: str, transcript: list[tuple[str, str]]) -> None:
    if is_disabled():
        return
    try:
        start = _session_cursors.get(session_id, 0)
        _session_cursors[session_id] = len(transcript)
        fresh = transcript[start:]
        if not fresh:
            return
        task = asyncio.create_task(_capture_async(fresh))
        _capture_tasks.add(task)
        task.add_done_callback(_capture_tasks.discard)
    except Exception:
        logger.warning("mneme capture spawn failed", exc_info=True)


def _recall_sync(user_msg: str) -> str | None:
    graph = MemoryGraph.load()
    hits = memory_search(user_msg, graph)
    return format_for_context(hits) or None


async def _capture_async(transcript: list[tuple[str, str]]) -> None:
    try:
        added = await asyncio.to_thread(curate_and_store, transcript)
        if added:
            logger.info("mneme captured %d new memory nodes", len(added))
    except Exception:
        logger.warning("mneme capture failed", exc_info=True)
