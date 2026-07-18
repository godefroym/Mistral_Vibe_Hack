from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from pathlib import Path

from pydantic import BaseModel, Field

from vibe.core.config import AnyVibeConfig
from vibe.core.memory import MemoryRecallResult, recall_session_memory
from vibe.core.tools.base import (
    BaseTool,
    BaseToolConfig,
    BaseToolState,
    InvokeContext,
    ToolError,
    ToolPermission,
)
from vibe.core.tools.ui import ToolCallDisplay, ToolResultDisplay, ToolUIData
from vibe.core.types import ToolStreamEvent


class RecallMemoryArgs(BaseModel):
    query: str = Field(
        min_length=1,
        max_length=500,
        description=(
            "What missing past context to retrieve, phrased with concrete terms such "
            "as the decision, technology, failure, tool, or preference in question"
        ),
    )
    project_only: bool = Field(
        default=True,
        description=(
            "Search the current project plus global preferences. Set false only when "
            "the relevant memory may belong to another project."
        ),
    )
    limit: int = Field(
        default=5,
        ge=1,
        le=10,
        description="Maximum number of concise, ranked memories to return.",
    )


class RecallMemoryConfig(BaseToolConfig):
    permission: ToolPermission = ToolPermission.ALWAYS


class RecallMemory(
    BaseTool[RecallMemoryArgs, MemoryRecallResult, RecallMemoryConfig, BaseToolState],
    ToolUIData[RecallMemoryArgs, MemoryRecallResult],
):
    @classmethod
    def is_available(cls, config: AnyVibeConfig | None = None) -> bool:
        return bool(
            config is not None
            and config.experimental_session_memory
            and config.session_logging.enabled
        )

    async def run(
        self, args: RecallMemoryArgs, ctx: InvokeContext | None = None
    ) -> AsyncGenerator[ToolStreamEvent | MemoryRecallResult, None]:
        if ctx is None or ctx.agent_manager is None:
            raise ToolError("Session memory requires an active Vibe agent context.")
        config = ctx.agent_manager.config
        try:
            result = await asyncio.to_thread(
                recall_session_memory,
                config.session_logging,
                neo4j_config=config.session_memory_neo4j,
                query=args.query,
                current_project=Path.cwd(),
                project_only=args.project_only,
                limit=args.limit,
                exclude_session_id=ctx.session_id,
            )
        except (OSError, ValueError) as error:
            raise ToolError(f"Could not read session memory: {error}") from error
        yield result

    @classmethod
    def format_call_display(cls, args: RecallMemoryArgs) -> ToolCallDisplay:
        return ToolCallDisplay(summary=f"Recalling session memory: {args.query!r}")

    @classmethod
    def format_result_display(cls, result: MemoryRecallResult) -> ToolResultDisplay:
        count = len(result.memories)
        suffix = "memory" if count == 1 else "memories"
        warnings = [result.warning] if result.warning else []
        return ToolResultDisplay(
            success=True,
            message=f"Retrieved {count} {suffix} from {result.backend}",
            warnings=warnings,
        )

    @classmethod
    def get_status_text(cls) -> str:
        return "Searching session memory"
