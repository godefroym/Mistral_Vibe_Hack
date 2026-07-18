from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from vibe.core.config import Neo4jMemoryConfig
from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore
from vibe.core.memory.models import (
    KnowledgeEvidence,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
)

DATASET = "vibe"
LOCAL_USER_ID = "user:local"

# A learning is what the agent actually remembers across sessions: a decision,
# a gotcha, a convention — not just "the project uses Python".
DECISION = "decision"
GOTCHA = "gotcha"
PATTERN = "pattern"
ARCHITECTURE = "architecture"
LANGUAGE = "language"
FRAMEWORK = "framework"
API = "api"
DATABASE = "database"


@dataclass(frozen=True)
class Learning:
    label: str
    category: str
    detail: str
    strong: bool = True  # PREFERS vs USES


@dataclass(frozen=True)
class Session:
    topic: str
    learnings: tuple[Learning, ...] = ()
    tools: tuple[str, ...] = ()
    failed: str | None = None


@dataclass(frozen=True)
class Project:
    slug: str
    label: str
    avoid: tuple[str, str] | None = None  # (label, why)
    sessions: tuple[Session, ...] = field(default_factory=tuple)


PROJECTS = (
    Project(
        "checkout-service",
        "checkout-service · payments API",
        avoid=("Firebase", "team standardised on Postgres for anything transactional"),
        sessions=(
            Session(
                "Add Stripe webhook handler",
                learnings=(
                    Learning(
                        "Verify the Stripe signature before parsing the body",
                        GOTCHA,
                        "We lost an afternoon to this: FastAPI parses JSON eagerly, so the raw "
                        "body is gone by the time you verify the signature. Read request.body() "
                        "first, verify, then parse.",
                    ),
                    Learning(
                        "Webhooks must be idempotent, keyed on the event id",
                        DECISION,
                        "Stripe retries the same event, so every handler writes to a "
                        "processed_events table keyed on evt_id before doing any work.",
                    ),
                    Learning(
                        "Stripe API", API, "Payments provider for the checkout flow."
                    ),
                ),
                tools=("pytest", "Docker"),
            ),
            Session(
                "Make payment retries safe",
                learnings=(
                    Learning(
                        "Money paths never auto-retry without an idempotency key",
                        DECISION,
                        "A retry storm double-charged two customers in staging. Every mutating "
                        "call now carries a client-generated idempotency key.",
                    ),
                    Learning(
                        "PostgreSQL",
                        DATABASE,
                        "Transactional store; payments rely on row-level locks.",
                    ),
                    Learning(
                        "Use SELECT ... FOR UPDATE when settling a payment",
                        PATTERN,
                        "Concurrent settlement workers were racing; the row lock made the "
                        "settlement step serialisable without a global lock.",
                    ),
                ),
                tools=("pytest", "git"),
                failed="Playwright",
            ),
            Session(
                "Move the session store to Redis",
                learnings=(
                    Learning(
                        "Redis", DATABASE, "Session and idempotency-key store, 24h TTL."
                    ),
                    Learning(
                        "Cache keys always carry an explicit TTL",
                        PATTERN,
                        "An un-expiring key filled Redis in production once. Reviews now reject "
                        "any SET without an EX.",
                    ),
                    Learning("FastAPI", FRAMEWORK, "Async HTTP layer for the service."),
                ),
                tools=("Docker", "curl"),
            ),
        ),
    ),
    Project(
        "web-dashboard",
        "web-dashboard · customer analytics UI",
        avoid=("Light theme", "operators run it on wall displays in a dark room"),
        sessions=(
            Session(
                "Migrate to the Next.js app router",
                learnings=(
                    Learning(
                        "Server Components by default, client components only for interactivity",
                        DECISION,
                        "Shipping everything as a client component doubled the bundle. The rule "
                        "now: add 'use client' only when you need state or effects.",
                    ),
                    Learning("Next.js", FRAMEWORK, "App-router frontend."),
                    Learning("TypeScript", LANGUAGE, "Strict mode, no implicit any."),
                ),
                tools=("Vitest", "git"),
            ),
            Session(
                "Fix the SSR hydration mismatch",
                learnings=(
                    Learning(
                        "Never render Date.now() or random values during SSR",
                        GOTCHA,
                        "The dashboard clock caused a hydration mismatch that blanked the page. "
                        "Timestamps are now rendered in a useEffect after mount.",
                    ),
                    Learning(
                        "Charts render client-side behind a Suspense boundary",
                        PATTERN,
                        "Recharts touches window on import, so it is dynamically imported with "
                        "ssr:false and a skeleton fallback.",
                    ),
                ),
                tools=("git", "Playwright"),
                failed="Playwright",
            ),
            Session(
                "Design-system dark theme tokens",
                learnings=(
                    Learning(
                        "Dark theme",
                        "theme",
                        "Default and only supported theme for the dashboard.",
                    ),
                    Learning(
                        "Colours come from semantic tokens, never raw hex in components",
                        DECISION,
                        "A palette change touched 40 files. Components now use --surface, "
                        "--text-muted, --accent instead of hex values.",
                    ),
                    Learning(
                        "Tailwind CSS", FRAMEWORK, "Utility styling with a token theme."
                    ),
                ),
                tools=("Vitest",),
            ),
        ),
    ),
    Project(
        "ml-gateway",
        "ml-gateway · LLM proxy",
        sessions=(
            Session(
                "Stream Mistral completions over SSE",
                learnings=(
                    Learning(
                        "Stream tokens to the client, never buffer a full completion",
                        DECISION,
                        "Time-to-first-token dropped from 4s to 300ms once responses were "
                        "streamed over SSE instead of awaited whole.",
                    ),
                    Learning(
                        "Mistral API", API, "Primary completion and embedding provider."
                    ),
                    Learning(
                        "Every provider call gets a timeout and one retry",
                        PATTERN,
                        "A hung upstream call froze the worker pool. All outbound calls now "
                        "carry an explicit timeout plus a single bounded retry.",
                    ),
                ),
                tools=("uv", "curl"),
            ),
            Session(
                "Cache embeddings in Redis",
                learnings=(
                    Learning(
                        "Embeddings are cached by content hash, not by document id",
                        PATTERN,
                        "Documents get re-uploaded unchanged; hashing the text cut embedding "
                        "spend by about 60%.",
                    ),
                    Learning(
                        "Rate limits are handled with backoff, surfaced as 429 to the caller",
                        GOTCHA,
                        "Swallowing 429s made the gateway look healthy while requests silently "
                        "queued. It now backs off and propagates the status.",
                    ),
                ),
                tools=("pytest", "Docker"),
            ),
        ),
    ),
    Project(
        "vibe-cli",
        "vibe-cli · terminal coding agent",
        avoid=("pip", "the project is uv-only; mixing resolvers broke the lockfile"),
        sessions=(
            Session(
                "Refactor agent-loop streaming",
                learnings=(
                    Learning(
                        "Never block the event loop shared by the TUI and the agent",
                        GOTCHA,
                        "A synchronous JSON dump froze the whole interface mid-render. Anything "
                        "CPU or IO bound is pushed through asyncio.to_thread.",
                    ),
                    Learning(
                        "Streaming surfaces return async generators of typed events",
                        ARCHITECTURE,
                        "The loop yields typed events instead of returning coroutines, so the "
                        "UI can render partial output and cancel cleanly.",
                    ),
                    Learning("Python", LANGUAGE, "3.12, strict typing throughout."),
                ),
                tools=("uv", "pyright"),
            ),
            Session(
                "Add the Neo4j session-memory backend",
                learnings=(
                    Learning(
                        "Memory is a graph, compaction is lossy prose",
                        DECISION,
                        "Summarising a long session throws away structure. Durable knowledge is "
                        "stored as typed nodes and edges that can be recalled selectively.",
                    ),
                    Learning(
                        "Neo4j", DATABASE, "Stores the shared session-memory graph."
                    ),
                    Learning(
                        "Every external call degrades gracefully instead of raising",
                        PATTERN,
                        "The agent must never crash because memory is unavailable: reads fall "
                        "back to local JSON, writes are best-effort.",
                    ),
                ),
                tools=("uv", "pytest", "Docker"),
            ),
        ),
    ),
    Project(
        "data-pipeline",
        "data-pipeline · analytics ETL",
        sessions=(
            Session(
                "Fix Airflow scheduling drift",
                learnings=(
                    Learning(
                        "DAGs are scheduled in UTC, displayed in local time",
                        GOTCHA,
                        "A DST change shifted every run by an hour and corrupted a day of "
                        "aggregates. Schedules are UTC-only now.",
                    ),
                    Learning(
                        "Backfills run through the same code path as scheduled runs",
                        DECISION,
                        "A separate backfill script drifted from production logic and produced "
                        "numbers nobody could reconcile.",
                    ),
                ),
                tools=("Docker", "git"),
                failed="Docker",
            ),
            Session(
                "Optimise a slow aggregate query",
                learnings=(
                    Learning(
                        "Aggregate tables are incremental, never full refresh",
                        ARCHITECTURE,
                        "A nightly full refresh took 40 minutes and locked the reporting "
                        "replica; the incremental model runs in under a minute.",
                    ),
                    Learning(
                        "SQL", LANGUAGE, "Window functions over the events table."
                    ),
                ),
                tools=("git",),
            ),
        ),
    ),
)


def _concept_id(label: str) -> str:
    slug = label.lower().replace(" ", "-")[:60]
    return f"concept:{slug}"


def _tool_id(label: str) -> str:
    return f"tool:{label.lower().replace(' ', '-')}"


def build_graph() -> KnowledgeGraph:
    graph = KnowledgeGraph()
    graph.add_node(
        KnowledgeNode(id=LOCAL_USER_ID, type=KnowledgeNodeType.USER, label="Wassim")
    )
    start = datetime.now(UTC) - timedelta(days=45)
    day = 0
    for project in PROJECTS:
        project_id = f"project:{project.slug}"
        graph.add_node(
            KnowledgeNode(
                id=project_id, type=KnowledgeNodeType.PROJECT, label=project.label
            )
        )
        for index, session in enumerate(project.sessions, start=1):
            day += 3
            session_raw = f"{project.slug}-{index:02d}"
            session_id = f"session:{session_raw}"
            observed = (start + timedelta(days=day)).isoformat()
            graph.add_node(
                KnowledgeNode(
                    id=session_id,
                    type=KnowledgeNodeType.SESSION,
                    label=session.topic,
                    category="session",
                )
            )
            graph.add_edge(
                source_id=LOCAL_USER_ID,
                relation=KnowledgeRelation.STARTED,
                target_id=session_id,
                scope=project_id,
                confidence=1.0,
            )
            graph.add_edge(
                source_id=session_id,
                relation=KnowledgeRelation.IN_PROJECT,
                target_id=project_id,
                scope=project_id,
                confidence=1.0,
            )
            for learning in session.learnings:
                graph.add_node(
                    KnowledgeNode(
                        id=_concept_id(learning.label),
                        type=KnowledgeNodeType.CONCEPT,
                        label=learning.label,
                        category=learning.category,
                    )
                )
                graph.add_edge(
                    source_id=project_id,
                    relation=(
                        KnowledgeRelation.PREFERS
                        if learning.strong
                        else KnowledgeRelation.USES
                    ),
                    target_id=_concept_id(learning.label),
                    scope=project_id,
                    confidence=0.9 if learning.strong else 0.72,
                    evidence=KnowledgeEvidence(
                        session_id=session_raw,
                        excerpt=learning.detail,
                        observed_at=observed,
                    ),
                )
            for tool in session.tools:
                graph.add_node(
                    KnowledgeNode(
                        id=_tool_id(tool),
                        type=KnowledgeNodeType.TOOL,
                        label=tool,
                        category="tool",
                    )
                )
                graph.add_edge(
                    source_id=project_id,
                    relation=KnowledgeRelation.USED_TOOL,
                    target_id=_tool_id(tool),
                    scope=project_id,
                    confidence=0.8,
                    evidence=KnowledgeEvidence(
                        session_id=session_raw,
                        excerpt=f"Ran {tool} while working on “{session.topic}”.",
                        observed_at=observed,
                    ),
                )
            if session.failed:
                graph.add_node(
                    KnowledgeNode(
                        id=_tool_id(session.failed),
                        type=KnowledgeNodeType.TOOL,
                        label=session.failed,
                        category="tool",
                    )
                )
                graph.add_edge(
                    source_id=project_id,
                    relation=KnowledgeRelation.FAILED_WITH,
                    target_id=_tool_id(session.failed),
                    scope=project_id,
                    confidence=0.9,
                    evidence=KnowledgeEvidence(
                        session_id=session_raw,
                        excerpt=f"{session.failed} failed during “{session.topic}” and blocked the run.",
                        observed_at=observed,
                    ),
                )
        if project.avoid:
            label, why = project.avoid
            graph.add_node(
                KnowledgeNode(
                    id=_concept_id(label),
                    type=KnowledgeNodeType.CONCEPT,
                    label=label,
                    category=DECISION,
                )
            )
            graph.add_edge(
                source_id=project_id,
                relation=KnowledgeRelation.AVOIDS,
                target_id=_concept_id(label),
                scope=project_id,
                confidence=0.95,
                evidence=KnowledgeEvidence(
                    session_id=f"{project.slug}-01",
                    excerpt=why,
                    observed_at=start.isoformat(),
                ),
            )
    return graph


def main() -> None:
    graph = build_graph()
    config = Neo4jMemoryConfig(
        enabled=True, uri="bolt://localhost:7687", password_env_var="", database="neo4j"
    )
    result = Neo4jKnowledgeGraphStore(config).sync(graph, dataset=DATASET)
    print(
        f"Seeded {result.node_count} nodes, {result.edge_count} relationships, "
        f"{result.evidence_count} evidence in Neo4j dataset '{result.dataset}'."
    )


if __name__ == "__main__":
    main()
