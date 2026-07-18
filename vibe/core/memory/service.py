from __future__ import annotations

import os
from pathlib import Path
import re

from vibe.core.config import Neo4jMemoryConfig, SessionLoggingConfig
from vibe.core.logger import logger
from vibe.core.memory._extractor import (
    GLOBAL_SCOPE,
    KnowledgeGraphExtractor,
    project_node_id,
)
from vibe.core.memory._neo4j import Neo4jKnowledgeGraphStore
from vibe.core.memory._store import KnowledgeGraphStore
from vibe.core.memory._visualization import (
    GRAPH_VISUALIZATION_FILENAME,
    save_knowledge_graph_visualization,
)
from vibe.core.memory.models import (
    KnowledgeEdge,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
    MemorySuggestion,
    Neo4jSyncResult,
)
from vibe.core.session.session_loader import SessionLoader

DEFAULT_MAX_SESSIONS = 50
IGNORE_MEMORY_SUGGESTIONS_LABEL = "None of these suggestions"
SUGGESTION_CATEGORIES = frozenset({
    "language",
    "framework",
    "api",
    "color",
    "theme",
    "database",
    "decision",
    "architecture",
    "gotcha",
    "pattern",
})
TOKEN_PATTERN = re.compile(r"[\w+#.]+", re.UNICODE)
STOPWORDS = frozenset({
    "a",
    "an",
    "and",
    "avec",
    "de",
    "des",
    "du",
    "et",
    "for",
    "je",
    "la",
    "le",
    "les",
    "make",
    "pour",
    "site",
    "the",
    "un",
    "une",
    "with",
})


class KnowledgeGraphService:
    def __init__(
        self,
        session_config: SessionLoggingConfig,
        *,
        neo4j_config: Neo4jMemoryConfig | None = None,
        max_sessions: int = DEFAULT_MAX_SESSIONS,
    ) -> None:
        self.session_config = session_config
        self.neo4j_config = neo4j_config
        self.max_sessions = max_sessions
        self.store = KnowledgeGraphStore(Path(session_config.save_dir))
        self.extractor = KnowledgeGraphExtractor()
        self.last_neo4j_sync: Neo4jSyncResult | None = None

    @property
    def graph_path(self) -> Path:
        return self.store.path

    def refresh(self, *, exclude_session_id: str | None = None) -> KnowledgeGraph:
        graph = KnowledgeGraph()
        if not self.session_config.enabled:
            return graph

        sessions = sorted(
            SessionLoader.list_sessions(self.session_config),
            key=lambda session: session.get("end_time") or "",
            reverse=True,
        )[: self.max_sessions]
        for info in sessions:
            session_id = info["session_id"]
            if session_id == exclude_session_id:
                continue
            try:
                session_dir = SessionLoader.find_session_by_id(
                    session_id, self.session_config
                )
                if session_dir is None:
                    continue
                messages, metadata = SessionLoader.load_session(session_dir)
                environment = metadata.get("environment") or {}
                project_path = environment.get("working_directory") or info["cwd"]
                if not isinstance(project_path, str) or not project_path:
                    continue
                username = metadata.get("username")
                self.extractor.extract_session(
                    graph,
                    session_id=session_id,
                    project_path=project_path,
                    username=username if isinstance(username, str) else "Local user",
                    observed_at=info.get("end_time"),
                    messages=messages,
                )
            except (OSError, ValueError) as error:
                logger.warning(
                    "Skipping session memory extraction session_id=%s error=%s",
                    session_id,
                    error,
                )

        self.extractor.promote_repeated_usage(graph)
        self.store.save(graph)
        if self.neo4j_config is not None and self.neo4j_config.enabled:
            self.last_neo4j_sync = Neo4jKnowledgeGraphStore(self.neo4j_config).sync(
                graph
            )
        return graph

    def suggestions(
        self,
        graph: KnowledgeGraph,
        *,
        prompt: str,
        current_project: Path,
        limit: int = 3,
        include_all_scopes: bool = False,
    ) -> list[MemorySuggestion]:
        current_scope = project_node_id(current_project)
        eligible = {GLOBAL_SCOPE, current_scope}
        in_scope = (
            (lambda _scope: True) if include_all_scopes else eligible.__contains__
        )
        # Avoidance stays scope-aware even when surfacing all scopes: one project
        # rejecting a concept must not suppress it everywhere.
        avoided = {
            edge.target_id
            for edge in graph.edges
            if edge.relation == KnowledgeRelation.AVOIDS and edge.scope in eligible
        }
        prompt_tokens = self._tokens(prompt)
        best_edges: dict[str, tuple[float, KnowledgeEdge, KnowledgeNode]] = {}
        for edge in graph.edges:
            if edge.target_id in avoided:
                continue
            if edge.relation not in {KnowledgeRelation.PREFERS, KnowledgeRelation.USES}:
                continue
            if not in_scope(edge.scope):
                continue
            node = graph.get_node(edge.target_id)
            if node is None or not node.enabled:
                continue
            if node.category not in SUGGESTION_CATEGORIES:
                continue
            score = edge.confidence
            if edge.scope == current_scope:
                score += 0.15
            if prompt_tokens & self._tokens(node.label):
                score += 0.2
            current = best_edges.get(edge.target_id)
            if current is None or score > current[0]:
                best_edges[edge.target_id] = (score, edge, node)

        ranked = sorted(
            best_edges.values(),
            key=lambda item: (item[0], item[1].occurrences, item[2].label),
            reverse=True,
        )[:limit]
        return [self._suggestion(edge, node) for _, edge, node in ranked]

    def render_summary(self, graph: KnowledgeGraph, *, current_project: Path) -> str:
        current_scope = project_node_id(current_project)
        session_count = sum(
            node.type == KnowledgeNodeType.SESSION for node in graph.nodes
        )
        project_count = sum(
            node.type == KnowledgeNodeType.PROJECT for node in graph.nodes
        )
        lines = [
            "### Session memory",
            "",
            f"Indexed **{session_count}** sessions across **{project_count}** projects.",
            f"Graph: `{self.graph_path}`",
        ]
        header_line_count = len(lines)
        self._append_relation_section(
            lines,
            graph,
            title="Preferences and technologies",
            relations={KnowledgeRelation.PREFERS, KnowledgeRelation.USES},
            scopes={GLOBAL_SCOPE, current_scope},
        )
        self._append_relation_section(
            lines,
            graph,
            title="Tools used in this project",
            relations={KnowledgeRelation.USED_TOOL},
            scopes={current_scope},
        )
        self._append_relation_section(
            lines,
            graph,
            title="Rejected preferences for this project",
            relations={KnowledgeRelation.AVOIDS},
            scopes={current_scope},
        )
        self._append_relation_section(
            lines,
            graph,
            title="Tools that failed in this project",
            relations={KnowledgeRelation.FAILED_WITH},
            scopes={current_scope},
        )
        if len(lines) == header_line_count:
            lines.extend(["", "No reusable knowledge found yet."])
        return "\n".join(lines)

    @staticmethod
    def _tokens(text: str) -> set[str]:
        return {
            token
            for raw in TOKEN_PATTERN.findall(text.lower())
            if (token := raw.strip(".")) and token not in STOPWORDS
        }

    @staticmethod
    def _suggestion(edge: KnowledgeEdge, node: KnowledgeNode) -> MemorySuggestion:
        session_count = len({item.session_id for item in edge.evidence}) or 1
        scope = "Usual preference" if edge.scope == GLOBAL_SCOPE else "Project pattern"
        suffix = "session" if session_count == 1 else "sessions"
        return MemorySuggestion(
            label=node.label,
            description=f"{scope}, supported by {session_count} past {suffix}",
            category=node.category or "concept",
            confidence=edge.confidence,
            evidence_count=session_count,
        )

    @staticmethod
    def _append_relation_section(
        lines: list[str],
        graph: KnowledgeGraph,
        *,
        title: str,
        relations: set[KnowledgeRelation],
        scopes: set[str],
    ) -> None:
        matching = [
            edge
            for edge in graph.edges
            if edge.relation in relations and edge.scope in scopes
        ]
        if not matching:
            return
        matching.sort(
            key=lambda edge: (edge.occurrences, edge.confidence), reverse=True
        )
        lines.extend(["", f"#### {title}", ""])
        for edge in matching[:10]:
            node = graph.get_node(edge.target_id)
            if node is None:
                continue
            source = "global" if edge.scope == GLOBAL_SCOPE else "this project"
            lines.append(
                f"- `{node.label}` — {edge.relation.value}, {source}, "
                f"{edge.occurrences} observation(s)"
            )


def _shared_neo4j_graph(
    neo4j_config: Neo4jMemoryConfig | None,
) -> KnowledgeGraph | None:
    # The CLI proposes from the same Neo4j graph the web app shows, so both stay
    # in sync. Falls back to session-log mining when Neo4j is unreachable.
    config = neo4j_config
    if config is None or not config.enabled:
        config = Neo4jMemoryConfig(
            enabled=True,
            uri=os.environ.get("MNEME_NEO4J_URI", "bolt://localhost:7687"),
            username=os.environ.get("MNEME_NEO4J_USER", "neo4j"),
            password_env_var=os.environ.get("MNEME_NEO4J_PASSWORD_ENV", ""),
            database=os.environ.get("MNEME_NEO4J_DATABASE", "neo4j"),
        )
    dataset = os.environ.get("MNEME_NEO4J_DATASET", "vibe")
    graph = Neo4jKnowledgeGraphStore(config).load(dataset=dataset)
    return graph if graph is not None and graph.nodes else None


def load_first_turn_memory_suggestions(
    session_config: SessionLoggingConfig,
    *,
    neo4j_config: Neo4jMemoryConfig | None = None,
    prompt: str,
    current_project: Path,
    exclude_session_id: str | None = None,
) -> list[MemorySuggestion]:
    shared = _shared_neo4j_graph(neo4j_config)
    if shared is not None:
        service = KnowledgeGraphService(session_config)
        return service.suggestions(
            shared,
            prompt=prompt,
            current_project=current_project,
            include_all_scopes=True,
        )
    service = KnowledgeGraphService(session_config, neo4j_config=neo4j_config)
    graph = service.refresh(exclude_session_id=exclude_session_id)
    return service.suggestions(graph, prompt=prompt, current_project=current_project)


def render_project_memory(
    session_config: SessionLoggingConfig,
    *,
    neo4j_config: Neo4jMemoryConfig | None = None,
    current_project: Path,
    exclude_session_id: str | None = None,
) -> str:
    service = KnowledgeGraphService(session_config, neo4j_config=neo4j_config)
    graph = service.refresh(exclude_session_id=exclude_session_id)
    return service.render_summary(graph, current_project=current_project)


def write_project_memory_graph(
    session_config: SessionLoggingConfig,
    *,
    neo4j_config: Neo4jMemoryConfig | None = None,
    current_project: Path,
    exclude_session_id: str | None = None,
) -> Path:
    service = KnowledgeGraphService(session_config, neo4j_config=neo4j_config)
    graph = service.refresh(exclude_session_id=exclude_session_id)
    return save_knowledge_graph_visualization(
        graph,
        output_path=service.graph_path.parent / GRAPH_VISUALIZATION_FILENAME,
        current_project_id=project_node_id(current_project),
    )


def sync_project_memory_to_neo4j(
    session_config: SessionLoggingConfig,
    neo4j_config: Neo4jMemoryConfig,
    *,
    exclude_session_id: str | None = None,
) -> Neo4jSyncResult:
    if not neo4j_config.enabled:
        raise RuntimeError("Neo4j session memory is disabled in config.toml")
    service = KnowledgeGraphService(session_config, neo4j_config=neo4j_config)
    service.refresh(exclude_session_id=exclude_session_id)
    if service.last_neo4j_sync is None:
        raise RuntimeError("Neo4j session memory did not produce a sync result")
    return service.last_neo4j_sync
