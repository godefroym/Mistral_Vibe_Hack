from __future__ import annotations

import hashlib
from pathlib import Path
import re
import unicodedata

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
    MemoryRecallResult,
    MemorySuggestion,
    Neo4jSyncResult,
    RecalledMemory,
)
from vibe.core.session.session_loader import SessionLoader

DEFAULT_MAX_SESSIONS = 50
IGNORE_MEMORY_SUGGESTIONS_LABEL = "None of these suggestions"
SUGGESTION_CATEGORIES = frozenset({"language", "framework", "api", "color", "theme"})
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
    "mais",
    "mon",
    "nos",
    "notre",
    "pour",
    "quoi",
    "site",
    "the",
    "what",
    "un",
    "une",
    "with",
})
SEARCHABLE_RELATIONS = frozenset({
    KnowledgeRelation.RECORDED,
    KnowledgeRelation.PREFERS,
    KnowledgeRelation.AVOIDS,
    KnowledgeRelation.USES,
    KnowledgeRelation.USED_TOOL,
    KnowledgeRelation.FAILED_WITH,
})
RELATION_QUERY_TERMS = {
    KnowledgeRelation.RECORDED: frozenset({
        "avant",
        "choisi",
        "contexte",
        "decision",
        "historique",
        "passe",
        "precedent",
        "reprends",
        "resume",
        "solution",
    }),
    KnowledgeRelation.PREFERS: frozenset({
        "aime",
        "habitude",
        "preference",
        "prefere",
        "usual",
    }),
    KnowledgeRelation.AVOIDS: frozenset({"avoid", "evite", "jamais", "rejete"}),
    KnowledgeRelation.USES: frozenset({
        "api",
        "framework",
        "langage",
        "stack",
        "technologie",
        "utilise",
    }),
    KnowledgeRelation.USED_TOOL: frozenset({"commande", "outil", "tool", "utilise"}),
    KnowledgeRelation.FAILED_WITH: frozenset({
        "echec",
        "erreur",
        "failed",
        "failure",
        "marche",
        "probleme",
    }),
}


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
    ) -> list[MemorySuggestion]:
        current_scope = project_node_id(current_project)
        avoided = {
            edge.target_id
            for edge in graph.edges
            if edge.relation == KnowledgeRelation.AVOIDS
            and edge.scope in {GLOBAL_SCOPE, current_scope}
        }
        prompt_tokens = self._tokens(prompt)
        best_edges: dict[str, tuple[float, KnowledgeEdge, KnowledgeNode]] = {}
        for edge in graph.edges:
            if edge.target_id in avoided:
                continue
            if edge.relation not in {KnowledgeRelation.PREFERS, KnowledgeRelation.USES}:
                continue
            if edge.scope not in {GLOBAL_SCOPE, current_scope}:
                continue
            node = graph.get_node(edge.target_id)
            if node is None or node.category not in SUGGESTION_CATEGORIES:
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

    def recall(
        self,
        graph: KnowledgeGraph,
        *,
        query: str,
        current_project: Path,
        project_only: bool = True,
        limit: int = 5,
        backend: str = "local",
        warning: str | None = None,
    ) -> MemoryRecallResult:
        current_scope = project_node_id(current_project)
        query_tokens = self._tokens(query)
        project_labels = {
            node.id: node.label
            for node in graph.nodes
            if node.type == KnowledgeNodeType.PROJECT
        }
        ranked: list[tuple[float, str, RecalledMemory]] = []
        for edge in graph.edges:
            if edge.relation not in SEARCHABLE_RELATIONS:
                continue
            if project_only and edge.scope not in {GLOBAL_SCOPE, current_scope}:
                continue
            node = graph.get_node(edge.target_id)
            if node is None:
                continue
            score = self._recall_score(
                query_tokens=query_tokens,
                relation=edge.relation,
                node=node,
                edge=edge,
                current_scope=current_scope,
            )
            if score <= 0:
                continue
            observed_at = max(
                (item.observed_at or "" for item in edge.evidence), default=""
            )
            ranked.append((
                score,
                observed_at,
                RecalledMemory(
                    memory_id=self._memory_id(edge),
                    relation=edge.relation,
                    label=node.label,
                    category=node.category,
                    scope="global" if edge.scope == GLOBAL_SCOPE else "project",
                    project=project_labels.get(edge.scope),
                    confidence=edge.confidence,
                    occurrences=edge.occurrences,
                    evidence=edge.evidence[:3],
                ),
            ))

        ranked.sort(key=lambda item: (item[0], item[1]), reverse=True)
        normalized_project = str(current_project.expanduser().resolve())
        return MemoryRecallResult(
            query=query,
            backend=backend,
            current_project=normalized_project,
            project_only=project_only,
            memories=[item for _, _, item in ranked[:limit]],
            warning=warning,
        )

    @staticmethod
    def _tokens(text: str) -> set[str]:
        normalized = "".join(
            character
            for character in unicodedata.normalize("NFKD", text.lower())
            if not unicodedata.combining(character)
        )
        return {
            token
            for raw in TOKEN_PATTERN.findall(normalized)
            if (token := raw.strip(".")) and token not in STOPWORDS
        }

    @classmethod
    def _recall_score(
        cls,
        *,
        query_tokens: set[str],
        relation: KnowledgeRelation,
        node: KnowledgeNode,
        edge: KnowledgeEdge,
        current_scope: str,
    ) -> float:
        label_tokens = cls._tokens(node.label)
        evidence_tokens = cls._tokens(" ".join(item.excerpt for item in edge.evidence))
        label_hits = len(query_tokens & label_tokens)
        evidence_hits = len(query_tokens & evidence_tokens)
        intent_hits = len(
            query_tokens & RELATION_QUERY_TERMS.get(relation, frozenset())
        )
        if not label_hits and not evidence_hits and not intent_hits:
            return 0.0
        score = label_hits * 3.0 + evidence_hits + intent_hits * 1.5
        score += edge.confidence + min(edge.occurrences, 5) * 0.1
        if edge.scope == current_scope:
            score += 1.0
        if relation == KnowledgeRelation.RECORDED:
            score += 0.25
        return score

    @staticmethod
    def _memory_id(edge: KnowledgeEdge) -> str:
        identity = "\0".join((
            edge.source_id,
            edge.relation.value,
            edge.target_id,
            edge.scope,
        ))
        digest = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:24]
        return f"recall:{digest}"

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


def load_first_turn_memory_suggestions(
    session_config: SessionLoggingConfig,
    *,
    neo4j_config: Neo4jMemoryConfig | None = None,
    prompt: str,
    current_project: Path,
    exclude_session_id: str | None = None,
) -> list[MemorySuggestion]:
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


def recall_session_memory(
    session_config: SessionLoggingConfig,
    *,
    neo4j_config: Neo4jMemoryConfig | None,
    query: str,
    current_project: Path,
    project_only: bool = True,
    limit: int = 5,
    exclude_session_id: str | None = None,
) -> MemoryRecallResult:
    service = KnowledgeGraphService(session_config)
    graph = service.refresh(exclude_session_id=exclude_session_id)
    backend = "local"
    warning: str | None = None
    if neo4j_config is not None and neo4j_config.enabled:
        try:
            neo4j_store = Neo4jKnowledgeGraphStore(neo4j_config)
            neo4j_store.sync(graph)
            graph = neo4j_store.load()
            backend = "neo4j"
        except Exception as error:
            logger.warning(
                "Neo4j memory recall fell back to local graph error=%s", error
            )
            warning = (
                "Neo4j was unavailable; results came from the local session graph."
            )
    return service.recall(
        graph,
        query=query,
        current_project=current_project,
        project_only=project_only,
        limit=limit,
        backend=backend,
        warning=warning,
    )
