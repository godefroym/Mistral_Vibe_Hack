from __future__ import annotations

import json
import threading

import httpx
from pydantic import BaseModel, ConfigDict, Field, field_validator

from mneme.cluster import recluster
from mneme.config import (
    API_RETRIES,
    API_TIMEOUT_S,
    CLUSTER_ASSIGN_MIN_SIM,
    CURATOR_MODEL,
    DEDUP_THRESHOLD,
    MAX_MEMORIES_PER_TURN,
    MIN_TRANSCRIPT_CHARS,
    MISTRAL_API_URL,
    TRANSCRIPT_MAX_MESSAGES,
    TRANSCRIPT_MSG_MAX_CHARS,
    api_key,
)
from mneme.embeddings import cosine_similarity, embed_texts
from mneme.graph import MemoryGraph, Node, NodeType

_WRITE_LOCK = threading.Lock()

_SYSTEM_PROMPT = f"""You extract durable, reusable project knowledge from a coding-assistant conversation.
Reply with JSON only: {{"memories": [{{"type": "...", "text": "..."}}]}}
Allowed types: Fact, Convention, Decision, Preference, Gotcha, Glossary.
Rules:
- Keep only learnings that will still matter in future sessions: project conventions, architecture decisions, user preferences, tricky gotchas, domain terms, stable facts.
- Never keep transient task chatter (what was just edited, test runs, greetings).
- Each text is one self-contained sentence under 200 characters.
- At most {MAX_MEMORIES_PER_TURN} memories; reply {{"memories": []}} when nothing qualifies."""


class _Candidate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    type: NodeType = NodeType.FACT
    text: str

    @field_validator("type", mode="before")
    @classmethod
    def _coerce_type(cls, value: object) -> NodeType:
        try:
            return NodeType(str(value).strip().capitalize())
        except ValueError:
            return NodeType.FACT


class _CandidateList(BaseModel):
    model_config = ConfigDict(extra="ignore")

    memories: list[_Candidate] = Field(default_factory=list)


def curate_and_store(transcript: list[tuple[str, str]]) -> list[Node]:
    text = _format_transcript(transcript)
    has_assistant = any(role == "assistant" for role, _ in transcript)
    if len(text) < MIN_TRANSCRIPT_CHARS or not has_assistant:
        return []
    candidates = _extract(text)
    if not candidates:
        return []
    with _WRITE_LOCK:
        graph = MemoryGraph.load()
        added = _add_novel(candidates, graph)
        reclustered = recluster(graph) if added else False
        if added or reclustered:
            graph.save()
    return added


def _format_transcript(transcript: list[tuple[str, str]]) -> str:
    spoken = [(r, c) for r, c in transcript if r != "system" and c.strip()]
    recent = spoken[-TRANSCRIPT_MAX_MESSAGES:]
    return "\n".join(f"{r}: {c[:TRANSCRIPT_MSG_MAX_CHARS]}" for r, c in recent)


def _extract(transcript_text: str) -> list[_Candidate]:
    key = api_key()
    if not key:
        return []
    payload = {
        "model": CURATOR_MODEL,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": transcript_text},
        ],
    }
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
            memories = _CandidateList.model_validate(json.loads(content)).memories
            return memories[:MAX_MEMORIES_PER_TURN]
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            continue
    return []


def _add_novel(candidates: list[_Candidate], graph: MemoryGraph) -> list[Node]:
    vectors = embed_texts([c.text for c in candidates]) or [[] for _ in candidates]
    existing_texts = {n.text.strip().lower() for n in graph.nodes}
    added: list[Node] = []
    for candidate, vector in zip(candidates, vectors, strict=True):
        if candidate.text.strip().lower() in existing_texts:
            continue
        if vector and _is_duplicate(vector, graph):
            continue
        node = Node(
            type=candidate.type,
            text=candidate.text,
            embedding=vector,
            cluster_id=_assign_cluster(vector, graph),
        )
        graph.add_node(node)
        existing_texts.add(candidate.text.strip().lower())
        added.append(node)
    return added


def _is_duplicate(vector: list[float], graph: MemoryGraph) -> bool:
    return any(
        cosine_similarity(vector, n.embedding) >= DEDUP_THRESHOLD
        for n in graph.nodes
        if n.embedding
    )


def _assign_cluster(vector: list[float], graph: MemoryGraph) -> str | None:
    if not vector:
        return None
    best_id: str | None = None
    best_sim = CLUSTER_ASSIGN_MIN_SIM
    for cluster in graph.clusters:
        members = [
            n.embedding
            for n in graph.nodes
            if n.cluster_id == cluster.id and n.embedding
        ]
        if not members:
            continue
        centroid = [sum(dim) / len(members) for dim in zip(*members, strict=True)]
        similarity = cosine_similarity(vector, centroid)
        if similarity >= best_sim:
            best_sim = similarity
            best_id = cluster.id
    return best_id
