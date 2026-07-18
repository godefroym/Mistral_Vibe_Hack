from __future__ import annotations

import ast
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import re

from vibe.core.memory.models import (
    ConfirmedMemoryDecision,
    KnowledgeEdge,
    KnowledgeEvidence,
    KnowledgeGraph,
    KnowledgeNode,
    KnowledgeNodeType,
    KnowledgeRelation,
)
from vibe.core.types import LLMMessage, Role

GLOBAL_SCOPE = "global"
LOCAL_USER_ID = "user:local"
MAX_EVIDENCE_LENGTH = 180
MAX_MEMORY_LENGTH = 600
MIN_REPEATED_USAGE = 2


@dataclass(frozen=True, slots=True)
class Concept:
    label: str
    category: str
    aliases: tuple[str, ...]


CONCEPTS = (
    Concept("Python", "language", ("python",)),
    Concept("TypeScript", "language", ("typescript",)),
    Concept("JavaScript", "language", ("javascript",)),
    Concept("Rust", "language", ("rust",)),
    Concept("Go", "language", ("golang", "go language", "langage go")),
    Concept("Java", "language", ("java",)),
    Concept("Kotlin", "language", ("kotlin",)),
    Concept("Swift", "language", ("swift",)),
    Concept("C#", "language", ("c#", "c sharp")),
    Concept("C++", "language", ("c++",)),
    Concept("Ruby", "language", ("ruby",)),
    Concept("PHP", "language", ("php",)),
    Concept("React", "framework", ("react", "react.js")),
    Concept("Vue", "framework", ("vue", "vue.js")),
    Concept("Next.js", "framework", ("next.js", "nextjs")),
    Concept("Django", "framework", ("django",)),
    Concept("Flask", "framework", ("flask",)),
    Concept("FastAPI", "framework", ("fastapi",)),
    Concept("Tailwind CSS", "framework", ("tailwind", "tailwind css")),
    Concept("Google APIs", "api", ("google api", "api google", "google apis")),
    Concept("Stripe API", "api", ("stripe", "stripe api")),
    Concept("OpenAI API", "api", ("openai api", "api openai")),
    Concept("Mistral API", "api", ("mistral api", "api mistral")),
    Concept("GitHub API", "api", ("github api", "api github")),
    Concept("Mapbox API", "api", ("mapbox", "mapbox api")),
    Concept("Firebase", "api", ("firebase",)),
    Concept("Supabase", "api", ("supabase",)),
    Concept("Blue color palette", "color", ("blue", "bleu", "bleue")),
    Concept("Red color palette", "color", ("red", "rouge")),
    Concept("Green color palette", "color", ("green", "vert", "verte")),
    Concept("Orange color palette", "color", ("orange",)),
    Concept("Purple color palette", "color", ("purple", "violet", "violette")),
    Concept("Dark theme", "theme", ("dark mode", "dark theme", "thème sombre")),
    Concept("Light theme", "theme", ("light mode", "light theme", "thème clair")),
)

GLOBAL_PREFERENCE_MARKERS = (
    "i prefer",
    "i like",
    "i love",
    "i usually",
    "always use",
    "je préfère",
    "j'aime",
    "j’adore",
    "j'adore",
    "d'habitude",
    "habituellement",
    "toujours utiliser",
)
PROJECT_PREFERENCE_MARKERS = (
    "please use",
    "use ",
    "with ",
    "utilise ",
    "utiliser ",
    "avec ",
    "fond ",
    "background ",
)
GLOBAL_AVOIDANCE_MARKERS = (
    "i don't like",
    "i do not like",
    "never use",
    "je n'aime pas",
    "je n’aime pas",
    "ne jamais utiliser",
)
PROJECT_AVOIDANCE_MARKERS = (
    "don't use",
    "do not use",
    "avoid ",
    "no ",
    "not ",
    "pas de ",
    "pas ",
    "évite ",
    "evite ",
    "sans ",
)
FAILURE_PATTERNS = (
    re.compile(r"<tool_error>", re.IGNORECASE),
    re.compile(r"\bfailed(?:\s+with|:)", re.IGNORECASE),
    re.compile(r"\bpermission denied\b", re.IGNORECASE),
    re.compile(r"\btraceback \(", re.IGNORECASE),
    re.compile(r"\bexit code:\s*[1-9]\d*\b", re.IGNORECASE),
    re.compile(r"\btimed out\b", re.IGNORECASE),
)
CONFIRMED_MEMORY_PATTERN = re.compile(
    r"<confirmed_session_memory>\s*(\{.*?\})\s*", re.DOTALL
)
COMPACTION_SUMMARY_PATTERN = re.compile(
    r"<compaction_summary>\s*(.*?)\s*</compaction_summary>", re.DOTALL | re.IGNORECASE
)
SECRET_ASSIGNMENT_PATTERN = re.compile(
    r"(?i)([\"']?(?:[a-z0-9]+[_-])*"
    r"(?:api[_ -]?key|access[_ -]?token|key|token|password|secret)"
    r"[\"']?\s*[:=]\s*)[\"']?[^\s,;\"']+[\"']?"
)
SECRET_TOKEN_PATTERNS = (
    re.compile(r"\bsk-[A-Za-z0-9_-]{12,}\b"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{12,}\b"),
    re.compile(r"\bAIza[A-Za-z0-9_-]{20,}\b"),
    re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*"),
)


def _stable_id(prefix: str, value: str) -> str:
    digest = hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]
    return f"{prefix}:{digest}"


def normalize_project_path(path: str | Path) -> str:
    candidate = Path(path).expanduser()
    try:
        return str(candidate.resolve())
    except OSError:
        return str(candidate.absolute())


def project_node_id(path: str | Path) -> str:
    return _stable_id("project", normalize_project_path(path))


def _session_node_id(session_id: str) -> str:
    return _stable_id("session", session_id)


def _concept_node_id(concept: Concept) -> str:
    return _stable_id("concept", f"{concept.category}:{concept.label.lower()}")


def _tool_node_id(tool_name: str) -> str:
    return _stable_id("tool", tool_name.lower())


def _redact_secrets(content: str) -> str:
    redacted = SECRET_ASSIGNMENT_PATTERN.sub(r"\1[REDACTED]", content)
    for pattern in SECRET_TOKEN_PATTERNS:
        redacted = pattern.sub("[REDACTED]", redacted)
    return redacted


def _clean_excerpt(content: str, *, max_length: int = MAX_EVIDENCE_LENGTH) -> str:
    content = _redact_secrets(content)
    compact = " ".join(content.split())
    if len(compact) <= max_length:
        return compact
    return compact[: max_length - 1] + "…"


def _memory_content(message: LLMMessage) -> tuple[str, str] | None:
    if not message.content:
        return None
    if message.injected:
        if match := COMPACTION_SUMMARY_PATTERN.search(message.content):
            return _clean_excerpt(
                match.group(1), max_length=MAX_MEMORY_LENGTH
            ), "compaction_summary"
        return None
    if message.role == Role.user:
        return _clean_excerpt(
            message.content, max_length=MAX_MEMORY_LENGTH
        ), "user_request"
    if message.role == Role.assistant:
        return (
            _clean_excerpt(message.content, max_length=MAX_MEMORY_LENGTH),
            "assistant_response",
        )
    return None


def _contains_marker(text: str, markers: tuple[str, ...]) -> bool:
    return any(marker in text for marker in markers)


def _has_marker_before(
    text: str, match: re.Match[str], markers: tuple[str, ...]
) -> bool:
    prefix = text[max(0, match.start() - 45) : match.start()]
    return _contains_marker(prefix, markers)


def _alias_matches(text: str, alias: str) -> list[re.Match[str]]:
    pattern = re.compile(rf"(?<!\w){re.escape(alias)}(?!\w)", re.IGNORECASE)
    return list(pattern.finditer(text))


def _intent_window(text: str, match: re.Match[str]) -> str:
    separators = ".!?;,\n"
    start = max(text.rfind(separator, 0, match.start()) for separator in separators) + 1
    endings = [
        position
        for separator in separators
        if (position := text.find(separator, match.end())) != -1
    ]
    end = min(endings) if endings else len(text)
    return text[start:end]


def _is_tool_failure(content: str | None) -> bool:
    if not content:
        return False
    return any(pattern.search(content) for pattern in FAILURE_PATTERNS)


def _question_answers(content: str | None) -> list[str]:
    if not content:
        return []
    answers_line = next(
        (line for line in content.splitlines() if line.startswith("answers: ")), None
    )
    if answers_line is None:
        return []
    try:
        payload = ast.literal_eval(answers_line.removeprefix("answers: "))
    except (SyntaxError, ValueError):
        return []
    if not isinstance(payload, list):
        return []
    return [
        answer
        for item in payload
        if isinstance(item, dict) and isinstance((answer := item.get("answer")), str)
    ]


def _confirmed_memory_decision(content: str | None) -> ConfirmedMemoryDecision | None:
    if not content or not (match := CONFIRMED_MEMORY_PATTERN.search(content)):
        return None
    try:
        return ConfirmedMemoryDecision.model_validate(json.loads(match.group(1)))
    except (json.JSONDecodeError, ValueError):
        return None


class KnowledgeGraphExtractor:
    def extract_session(
        self,
        graph: KnowledgeGraph,
        *,
        session_id: str,
        project_path: str,
        username: str,
        observed_at: str | None,
        messages: list[LLMMessage],
    ) -> None:
        normalized_project = normalize_project_path(project_path)
        project_id = project_node_id(normalized_project)
        session_node = _session_node_id(session_id)
        graph.add_node(
            KnowledgeNode(
                id=LOCAL_USER_ID,
                type=KnowledgeNodeType.USER,
                label=username or "Local user",
            )
        )
        graph.add_node(
            KnowledgeNode(
                id=project_id, type=KnowledgeNodeType.PROJECT, label=normalized_project
            )
        )
        graph.add_node(
            KnowledgeNode(
                id=session_node, type=KnowledgeNodeType.SESSION, label=session_id
            )
        )
        graph.add_edge(
            source_id=LOCAL_USER_ID,
            relation=KnowledgeRelation.STARTED,
            target_id=session_node,
            scope=project_id,
            confidence=1.0,
        )
        graph.add_edge(
            source_id=session_node,
            relation=KnowledgeRelation.IN_PROJECT,
            target_id=project_id,
            scope=project_id,
            confidence=1.0,
        )

        self._record_memories(
            graph,
            messages=messages,
            session_node=session_node,
            project_id=project_id,
            session_id=session_id,
            observed_at=observed_at,
        )
        call_names: dict[str, str] = {}
        for message in messages:
            if message.role == Role.user and message.content:
                decision = _confirmed_memory_decision(message.content)
                if decision is not None:
                    for selected in [*decision.selected, decision.answer]:
                        self._extract_concepts(
                            graph,
                            content=selected,
                            session_id=session_id,
                            message_id=message.message_id,
                            observed_at=observed_at,
                            project_id=project_id,
                            force_project_preference=True,
                        )
                    for rejected in decision.rejected:
                        self._extract_concepts(
                            graph,
                            content=f"avoid {rejected}",
                            session_id=session_id,
                            message_id=message.message_id,
                            observed_at=observed_at,
                            project_id=project_id,
                        )
                elif not message.injected:
                    self._extract_concepts(
                        graph,
                        content=message.content,
                        session_id=session_id,
                        message_id=message.message_id,
                        observed_at=observed_at,
                        project_id=project_id,
                    )
            if message.role == Role.assistant:
                for call in message.tool_calls or []:
                    tool_name = call.function.name
                    if not tool_name:
                        continue
                    if call.id:
                        call_names[call.id] = tool_name
                    self._record_tool(
                        graph,
                        tool_name=tool_name,
                        project_id=project_id,
                        session_id=session_id,
                        message_id=message.message_id,
                        observed_at=observed_at,
                    )
            if message.role != Role.tool:
                continue
            tool_name = message.name or call_names.get(message.tool_call_id or "")
            if not tool_name:
                continue
            if _is_tool_failure(message.content):
                self._record_tool_failure(
                    graph,
                    tool_name=tool_name,
                    project_id=project_id,
                    session_id=session_id,
                    message_id=message.message_id,
                    observed_at=observed_at,
                )
            if tool_name == "ask_user_question":
                for answer in _question_answers(message.content):
                    self._extract_concepts(
                        graph,
                        content=answer,
                        session_id=session_id,
                        message_id=message.message_id,
                        observed_at=observed_at,
                        project_id=project_id,
                        force_project_preference=True,
                    )

    def _record_memories(
        self,
        graph: KnowledgeGraph,
        *,
        messages: list[LLMMessage],
        session_node: str,
        project_id: str,
        session_id: str,
        observed_at: str | None,
    ) -> None:
        for message_index, message in enumerate(messages):
            if memory := _memory_content(message):
                self._record_memory(
                    graph,
                    content=memory[0],
                    category=memory[1],
                    session_node=session_node,
                    project_id=project_id,
                    session_id=session_id,
                    message_id=message.message_id,
                    message_index=message_index,
                    observed_at=observed_at,
                )

    @staticmethod
    def _record_memory(
        graph: KnowledgeGraph,
        *,
        content: str,
        category: str,
        session_node: str,
        project_id: str,
        session_id: str,
        message_id: str | None,
        message_index: int,
        observed_at: str | None,
    ) -> None:
        identity = "\0".join((
            session_id,
            message_id or str(message_index),
            category,
            content,
        ))
        memory_id = _stable_id("memory", identity)
        graph.add_node(
            KnowledgeNode(
                id=memory_id,
                type=KnowledgeNodeType.MEMORY,
                label=content,
                category=category,
            )
        )
        graph.add_edge(
            source_id=session_node,
            relation=KnowledgeRelation.RECORDED,
            target_id=memory_id,
            scope=project_id,
            confidence=0.95 if category == "compaction_summary" else 0.85,
            evidence=KnowledgeEvidence(
                session_id=session_id,
                message_id=message_id,
                excerpt=content,
                observed_at=observed_at,
            ),
        )

    def promote_repeated_usage(self, graph: KnowledgeGraph) -> None:
        grouped: dict[str, list[KnowledgeEdge]] = {}
        for edge in graph.edges:
            if edge.relation != KnowledgeRelation.USES:
                continue
            grouped.setdefault(edge.target_id, []).append(edge)

        for target_id, edges in grouped.items():
            occurrences = sum(edge.occurrences for edge in edges)
            if occurrences < MIN_REPEATED_USAGE:
                continue
            confidence = min(0.82, 0.55 + occurrences * 0.05)
            evidence = [item for edge in edges for item in edge.evidence]
            if not evidence:
                graph.add_edge(
                    source_id=LOCAL_USER_ID,
                    relation=KnowledgeRelation.PREFERS,
                    target_id=target_id,
                    scope=GLOBAL_SCOPE,
                    confidence=confidence,
                )
                continue
            for item in evidence:
                graph.add_edge(
                    source_id=LOCAL_USER_ID,
                    relation=KnowledgeRelation.PREFERS,
                    target_id=target_id,
                    scope=GLOBAL_SCOPE,
                    confidence=confidence,
                    evidence=item,
                )

    def _extract_concepts(
        self,
        graph: KnowledgeGraph,
        *,
        content: str,
        session_id: str,
        message_id: str | None,
        observed_at: str | None,
        project_id: str,
        force_project_preference: bool = False,
    ) -> None:
        lowered = content.lower()
        seen: set[str] = set()
        for concept in CONCEPTS:
            matches = [
                match
                for alias in concept.aliases
                for match in _alias_matches(lowered, alias)
            ]
            if not matches or concept.label in seen:
                continue
            seen.add(concept.label)
            node_id = _concept_node_id(concept)
            graph.add_node(
                KnowledgeNode(
                    id=node_id,
                    type=KnowledgeNodeType.CONCEPT,
                    label=concept.label,
                    category=concept.category,
                )
            )
            windows = [_intent_window(lowered, match) for match in matches]
            global_avoidance = any(
                _has_marker_before(lowered, match, GLOBAL_AVOIDANCE_MARKERS)
                for match in matches
            )
            project_avoidance = any(
                _has_marker_before(lowered, match, PROJECT_AVOIDANCE_MARKERS)
                for match in matches
            )
            global_preference = any(
                _contains_marker(window, GLOBAL_PREFERENCE_MARKERS)
                for window in windows
            )
            project_preference = force_project_preference or any(
                _contains_marker(window, PROJECT_PREFERENCE_MARKERS)
                for window in windows
            )
            evidence = KnowledgeEvidence(
                session_id=session_id,
                message_id=message_id,
                excerpt=_clean_excerpt(content),
                observed_at=observed_at,
            )

            if global_avoidance or project_avoidance:
                is_global = global_avoidance
                graph.add_edge(
                    source_id=LOCAL_USER_ID if is_global else project_id,
                    relation=KnowledgeRelation.AVOIDS,
                    target_id=node_id,
                    scope=GLOBAL_SCOPE if is_global else project_id,
                    confidence=0.95,
                    evidence=evidence,
                )
                continue
            if global_preference:
                graph.add_edge(
                    source_id=LOCAL_USER_ID,
                    relation=KnowledgeRelation.PREFERS,
                    target_id=node_id,
                    scope=GLOBAL_SCOPE,
                    confidence=0.9,
                    evidence=evidence,
                )
                continue
            if project_preference:
                graph.add_edge(
                    source_id=project_id,
                    relation=KnowledgeRelation.PREFERS,
                    target_id=node_id,
                    scope=project_id,
                    confidence=0.98 if force_project_preference else 0.82,
                    evidence=evidence,
                )
                continue
            graph.add_edge(
                source_id=project_id,
                relation=KnowledgeRelation.USES,
                target_id=node_id,
                scope=project_id,
                confidence=0.5,
                evidence=evidence,
            )

    def _record_tool(
        self,
        graph: KnowledgeGraph,
        *,
        tool_name: str,
        project_id: str,
        session_id: str,
        message_id: str | None,
        observed_at: str | None,
    ) -> None:
        tool_id = _tool_node_id(tool_name)
        graph.add_node(
            KnowledgeNode(
                id=tool_id,
                type=KnowledgeNodeType.TOOL,
                label=tool_name,
                category="tool",
            )
        )
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.USED_TOOL,
            target_id=tool_id,
            scope=project_id,
            confidence=0.8,
            evidence=KnowledgeEvidence(
                session_id=session_id,
                message_id=message_id,
                excerpt=f"Called tool {tool_name}",
                observed_at=observed_at,
            ),
        )

    def _record_tool_failure(
        self,
        graph: KnowledgeGraph,
        *,
        tool_name: str,
        project_id: str,
        session_id: str,
        message_id: str | None,
        observed_at: str | None,
    ) -> None:
        tool_id = _tool_node_id(tool_name)
        graph.add_node(
            KnowledgeNode(
                id=tool_id,
                type=KnowledgeNodeType.TOOL,
                label=tool_name,
                category="tool",
            )
        )
        graph.add_edge(
            source_id=project_id,
            relation=KnowledgeRelation.FAILED_WITH,
            target_id=tool_id,
            scope=project_id,
            confidence=0.9,
            evidence=KnowledgeEvidence(
                session_id=session_id,
                message_id=message_id,
                excerpt=f"Tool {tool_name} returned an error",
                observed_at=observed_at,
            ),
        )
