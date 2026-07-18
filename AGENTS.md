# AGENTS.md

Conventions for AI agents and humans contributing to **Mistral Vibe** — a Python 3.12+ CLI coding assistant managed with `uv`.

Layout: `vibe/core` is the engine (agent loop, tools, LLM backends, config); `vibe/cli` is the Textual TUI; `vibe/acp` bridges to the Agent Client Protocol; `vibe/setup` runs first-run wizards. Tests live in `tests/` with autouse fixtures in `conftest.py` and test doubles in `tests/stubs/`.

## Architecture Decisions

Before architecture-affecting changes, read the matching ADRs. If a change fits the current code but conflicts with ADR direction, flag it to the user before implementing.

| Change area | ADR |
| --- | --- |
| Architecture principles, module boundaries, startup/runtime speed, simple changes | [0001 Architecture Principles](docs/adr/0001-architecture-principles.md) |
| Core engine, Textual CLI, ACP, setup, or programmatic surfaces | [0002 Core Engine And Delivery Surfaces](docs/adr/0002-core-engine-and-delivery-surfaces.md) |
| Agent loop orchestration, streaming, typed events, cancellation, or responsiveness | [0003 Event Driven Agent Loop](docs/adr/0003-event-driven-agent-loop.md) |
| Tool contracts, permissions, tool output, UI metadata, or tool adapters | [0004 Typed Permissioned Tools](docs/adr/0004-typed-permissioned-tools.md) |
| Config models, layering, defaults, migrations, reloads, or runtime overrides | [0005 Layered Configuration](docs/adr/0005-layered-configuration.md) |
| Session logging, resume, rewind, transcript metadata, or migrations | [0006 Local Sessions](docs/adr/0006-local-sessions.md) |
| Skills, agents, subagents, hooks, MCP, connectors, custom tools, or discovery | [0007 Extension Mechanisms](docs/adr/0007-extension-mechanisms.md) |
| Adding or changing analytics instrumentation, telemetry events, or event properties | [0008 Feature Instrumentation](docs/adr/0008-feature-instrumentation.md) |

## Commands

Always go through `uv` — never invoke bare `python` or `pip`.

- `uv run vibe` / `uv run vibe-acp` — the two entry points.
- `uv run pytest` — full suite (parallel via `pytest-xdist`).
- `uv run pyright` — strict type check.
- `uv run ruff check --fix .` and `uv run ruff format .` — run both after every code change and report the files modified.
- `uv run pre-commit run --all-files` — full lint pass. Install once with `uv tool install pre-commit && uv run pre-commit install`.
- Useful uv basics: `uv sync --all-extras`, `uv add <pkg>`, `uv remove <pkg>`.

## Project layout & module conventions

- `__init__.py` exposes the public API via an explicit `__all__`.
- Private modules are prefixed with `_` (e.g. `_settings.py`, `_config.py`).
- Pydantic models live in `models.py`; configuration in `_settings.py` / `_config.py`.
- Abstract interfaces use the `_port.py` suffix (hexagonal-style ports).
- Tests mirror the source layout: a test lives in the directory mirroring its source module's package. Tests for a `vibe/core` subpackage go under the matching `tests/core/<subpackage>/` (e.g. `vibe/core/utils/http.py` → `tests/core/utils/test_http_client.py`); tests for modules that sit directly in `vibe/core/` (e.g. `loop.py`, `types.py`) stay flat in `tests/core/`. No `__init__.py` is needed in test subdirectories — pytest runs in `--import-mode=importlib`. Test doubles in `tests/stubs/` are named `Fake*`.

## Python style

- Prefer `match` / `case` over long `if` / `elif` chains.
- Use the walrus operator `:=` only when it shortens code and improves clarity.
- Be a never-nester: early returns and guard clauses over nested blocks.
- Modern type hints only: built-in generics (`list`, `dict`) and `|` unions. Never import `Optional`, `Union`, `Dict`, `List` from `typing`.
- Use `pathlib.Path` (and `anyio.Path` in async paths) instead of `os.path`.
- Use f-strings, comprehensions, and context managers; follow PEP 8.
- Enums: `StrEnum` / `IntEnum` with `auto()` and UPPERCASE members. For type-mixing, the mix-in type comes before `Enum` in the bases. Add methods or `@property` rather than parallel lookup tables.
- Write declarative, minimalist code: express intent, drop boilerplate.
- Never call a private method from outside of its class in production code. Accessing private methods in tests is acceptable.
- Avoid comments and docstrings, except for when there's a hard to spot corner case

## Typing & imports

- Pyright is strict and gates CI; fix types at the source.
- No relative imports — `ban-relative-imports = "all"`. Always `from vibe.core.x import …`.
- No inline `# type: ignore` or `# noqa`. Fix with refined signatures (TypeVar, Protocol), `isinstance` guards, `typing.cast` when control flow guarantees the type, or a small typed wrapper at the boundary.

## Pydantic

- Parse external data via `model_validate`, `field_validator`, or `model_validator(mode="before")` — never ad-hoc `getattr` / `hasattr` walks or custom `from_sdk` constructors.
- Set `ConfigDict(extra=…)` explicitly. Use `validation_alias` (or field aliases) for kebab-case TOML keys.
- Discriminated unions (e.g. MCP `transport`): use sibling final classes plus a shared base/mixin, and compose with `Annotated[Union[...], Field(discriminator=...)]`. Never narrow the discriminator field in a subclass — it violates LSP and pyright will reject it.
- Document `Raises:` only for exceptions the function actually raises (or that propagate from public API calls). Don't list speculative built-ins.

## Async

- `asyncio` is the orchestration runtime in the agent loop and tool execution. Use `asyncio.create_task` + queues for concurrent work, not blanket `gather`.
- Never run CPU-heavy or I/O-bound code on the UI thread. The Textual TUI and the agent loop share one event loop, so anything blocking (large JSON/Pydantic serialization, `os.fsync`, subprocess calls, recursive globs) freezes the UI — offload it with `asyncio.to_thread`. Async file wrappers don't make blocking syscalls non-blocking.
- Use `anyio.Path` for file I/O on async paths.
- Streaming surfaces return `AsyncGenerator[Event, None]`, not coroutines.
- When Vibe owns an HTTP client, use `VibeAsyncHTTPClient` from `vibe.core.utils.http` instead of `httpx.AsyncClient` so proxy env vars are handled consistently. Its CIDR `NO_PROXY` matching applies only to IP-literal request hosts; do not resolve DNS before proxy selection. Mock outbound HTTP with `respx` in tests.

## Tools

- Subclass `BaseTool` from `vibe/core/tools/base.py` with a Pydantic args model and a `BaseToolConfig` generic parameter.
- Implement `async def run(args, ctx: InvokeContext)` and yield events progressively.
- Raise `ToolError` for user-facing failures; raise `ToolPermissionError` for authorization failures.
- Declare permission with `ToolPermission` (`ALWAYS` / `ASK` / `NEVER`); honor it consistently.

## Logging & errors

- Use `from vibe.core.logger import logger` — stdlib `logging` with `StructuredLogFormatter`, not `structlog`.
- Configure via env: `LOG_LEVEL` (default `WARNING`), `LOG_MAX_BYTES`. Logs land in `~/.vibe/logs/vibe.log`.
- Pass variables as `%s` positional args, not f-string interpolation: prefer `logger.error("Failed to fetch url=%s", url)` over `logger.error(f"Failed to fetch {url}")`. This defers formatting to the logging framework (only formats if the message is emitted) and keeps messages grep-friendly.
- Define module-local exception hierarchies. Always chain with `raise NewError(...) from e`. Rich exceptions expose a `_fmt()` helper for human-readable output.

## File I/O

- Prefer `vibe.core.utils.io.read_safe` / `read_safe_async` / `decode_safe` over raw `Path.read_text()`, `Path.read_bytes().decode()`, or `open()`.
- They return `ReadSafeResult(text, encoding)` and try UTF-8, then BOM detection, then locale, then `charset_normalizer` lazily.
- Pass `raise_on_error=True` only when callers must distinguish corrupt files from valid ones; the default replaces undecodable bytes with U+FFFD.

## Widgets

- For selectable lists, use `NavigableOptionList` from `vibe/cli/textual_ui/widgets/navigable_option_list.py` instead of Textual's `OptionList`. It adds `j`/`k` cursor navigation on top of the arrow keys; the bare `OptionList` only handles arrows.
- Keep feature-specific Textual state and helper functions with the feature's widget package. `app.py` should orchestrate mounting and message handling, not accumulate feature-local state models, defaulting helpers, or import factories.

## TCSS

- When a rule sets `color: $text-muted;`, pair it with a nested `&:ansi { text-style: dim; }` so the muted intent survives under ANSI themes.
- Never use `ansi_*` colors (e.g. `ansi_red`, `ansi_bright_blue`). Use Textual theme variables like `$primary`, `$foreground`, `$surface`, `$error`, etc. — see https://textual.textualize.io/guide/design/. ANSI themes are derived from these variables automatically.

## Cross-platform

Vibe ships on Linux, macOS, and Windows, but **CI runs the test suite on Linux only**. The machine you develop on is not the machine that gates the PR — code and tests must pass on every platform, and must be *provably* correct on the platforms CI cannot exercise.

- Never rely on host-specific behavior (shell, path separator, line ending, available binaries, `$SHELL`, case sensitivity). Assume the same code runs under `cmd.exe`, Git Bash, `zsh`, and `sh`.
- Branch platform-specific logic behind the helpers in `vibe.core.utils.platform` (`is_windows()`, `resolve_windows_shell()`), not ad-hoc `sys.platform` checks. Keep POSIX-only assumptions (forward slashes, POSIX `shlex` escaping, `$SHELL`) out of shared paths and scope Windows-only handling to `is_windows()`.
- Use `pathlib.Path` for path composition; never hardcode `/` or `\\`.
- Test other-platform code paths **on Linux** by monkeypatching `sys.platform`, env vars, and probes like `shutil.which` — do not `@pytest.mark.skipif` them away. A Windows-only behavior with no Linux-runnable test is untested in CI.
- When an assertion depends on the platform, force it explicitly (e.g. `monkeypatch.setattr(module, "is_windows", lambda: True)`) instead of letting the test pass only because of the host it happened to run on. A test that would flip its result on a different OS is a bug.

## Tests

- Stack: `pytest` + `pytest-asyncio` + `pytest-textual-snapshot` + `respx`.
- Mark async tests with `@pytest.mark.asyncio`. Mock outbound HTTP with `respx`.
- Rely on the autouse fixtures in `tests/conftest.py` (`config_dir`, `tmp_working_directory`) for filesystem and home-dir isolation.
- No docstrings on test functions, methods, or classes — descriptive names like `test_create_user_returns_403_when_unauthorized` carry the intent. Pytest displays docstrings instead of node IDs when present, which hurts.
- Tests are exempt from the `ANN` and `PLR` ruff rules (see `per-file-ignores`).

## Git

- Never use `git commit --amend`, `git push --force`, or `git push --force-with-lease`.
- Always create new commits and push with a plain `git push`.
- Reconciling with the upstream of the current branch (e.g. push rejected because `origin/<current-branch>` advanced): rebase the current branch onto its upstream — do not merge the upstream branch into the current one, never force-push.
- Reconciling with the base branch (e.g. `origin/main`) once the PR is open: merge the base branch into the current branch — do not rebase, since rebasing rewrites already-pushed history and would require a force-push.
- Run git commands through `uv run` (e.g. `uv run git commit`, `uv run git push`) so pre-commit hooks resolve the project's venv — bare `git commit` fails pre-commit with `reportMissingImports` because pyright can't find third-party packages.

## CI / GitHub Actions

- Pin every `uses:` to a full **commit SHA** with an exact version comment: `uses: owner/action@<commit-sha> # vX.Y.Z`.
- Resolve to the commit, not the annotated-tag object: take the `refs/tags/vX^{}` line from `git ls-remote --tags`, or `gh api repos/<owner>/<repo>/git/refs/tags/<tag> --jq .object` peeled to a commit. Check with `git cat-file -t <sha>` → `commit`, not `tag`. Never pin a moving major tag (`v9`).

## Supply-chain pinning

Every external input to the build, CI, or install path must be pinned to an immutable identifier — never a mutable tag or an unverified download. Add a human-readable comment next to each pin.

- **Container images**: reference by `@sha256:<digest>`, never a bare tag (`:latest`, `:8`). Resolve the digest via the registry's `Docker-Content-Digest` header (`curl -sI -H 'Accept: application/vnd.oci.image.index.v1+json' <registry>/v2/<repo>/manifests/<tag>`). When the image lives inside a JSON matrix string, document the tag→digest mapping in an adjacent comment.
- **pre-commit hooks** (`.pre-commit-config.yaml`): pin every `rev:` to a full commit SHA with a `# vX.Y.Z` comment. Run `pre-commit autoupdate --freeze` to refresh, and resolve to the peeled commit ref (`refs/tags/vX^{}`), not the annotated-tag object — same rule as `uses:` above.
- **Build-system deps** (`pyproject.toml` `[build-system] requires`): pin `hatchling`, `hatch-vcs`, `editables` (and any addition) to exact `==` versions. These execute during source builds and are not covered by `uv.lock`.
- **External binary downloads** (e.g. `patchelf` in `scripts/ci/`): never pipe an unverified download straight into `tar`/`sh`. Download to a temp file, verify `sha256sum -c` against a known-good hash keyed by version (and arch when relevant), then extract. Hard-fail when no hash is registered for the requested version/arch so a bump forces updating the hash.

## Editor tip

In Cursor / Pyright, the "Add import" quick fix is missing — use the workspace snippets `acpschema`, `acphelpers`, `vibetypes`, `vibeconfig` to insert the import line, then rename the symbol.


## Autoimprovement

- Suggest to add new rules to AGENTS.md based on user input or PR comments, when a change request could be generalized as a rule.
- Suggest updates to the README.md file according to feature changes or additions
- Keep the builtin Vibe Skill (`vibe/core/skills/builtins/vibe.py`) up-to-date. It documents the CLI's features, such as args, flags, config options and persistence, commands, built-in agents, file discovery logic.

---

# MNEME build (hackathon fork — session memory for the build agent)

> This section is the working memory for the MNEME hackathon build. Everything above
> is upstream Vibe's contributor guide — keep following it (uv, ruff, pyright, style).

## What we're building
MNEME: a persistent, structured memory graph for Mistral Vibe, integrated into this fork.
Replaces lossy prose "compaction" with a graph of typed, clustered, toggleable memory nodes.

## Golden rules
- Demo-first. Each milestone runs end-to-end before the next. Commit after each.
- No DB, no over-engineering. JSON on disk. Fail-safe on every external call.
- MNEME lives in `mneme/` (isolated, repo root — NOT under `vibe/`). Exactly ONE call site inside Vibe's code.
- All external calls: 20s timeout, 1 retry, graceful fallback. Never crash/freeze the demo.

## Architecture decisions (update as they're made)
- **Integration hook location: `AgentLoop._open_user_turn` in `vibe/core/agent_loop/_loop.py` (~line 1284)**.
  It appends the user message then already injects context via `_inject_invoked_skill` /
  `_inject_mentioned_files` — MNEME follows that exact idiom. One `# --- MNEME hook ---` block does BOTH:
  (a) capture durable learnings from the messages accumulated since the previous user turn (write),
  (b) `memory_search(user_msg)` → append `LLMMessage(role=user, injected=True)` with retrieved memory (read).
  Rationale: single touchpoint, runs once per user turn, sees full history, native injection pattern.
- Memory file path: `.vibe/memory.json` (per project, repo root of the *target* project, via Path.cwd())
- Embeddings: Mistral `mistral-embed`, key from `MISTRAL_API_KEY` env (Vibe's own default:
  `DEFAULT_MISTRAL_API_ENV_KEY` in `vibe/core/config/_defaults.py`)
- Models: `ministral-8b-latest` for the curator, `mistral-large-latest` for conflict arbitration
- Retrieval logs: `.vibe/mneme_retrievals.jsonl` (one line per retrieval — pitch material)
- mneme/ is plain-Python importable from vibe (same venv); web server started separately (`uv run python -m mneme.server`)
- **Starlette instead of FastAPI** for `mneme/server.py` — starlette+uvicorn+websockets are already Vibe deps; zero new packages
- **UI server is fully decoupled from Vibe**: it watches `.vibe/memory.json` (mtime) and
  `.vibe/mneme_retrievals.jsonl` (append offset) with a 0.5s poll and pushes WS events
  (`graph`, `node_retrieved`, `counter`). So the M3 hook never talks to the server — it only
  appends to files, which `_log_retrieval` already does. Max fail-safety.
- Server env: `MNEME_PROJECT_ROOT` selects the watched project (default cwd); serves http://127.0.0.1:8765
- `cytoscape.min.js` (3.30.4) vendored in `mneme/static/` — demo does not depend on wifi/CDN
- pyproject.toml: added `mneme/**/*.py` to ruff + pyright `include` (config-only change, not core code)
- pyproject.toml: `[tool.hatch.build.targets.wheel] include` now ships `mneme/` too (editable .pth already
  put repo root on sys.path, so `uv run vibe` imports mneme; this makes built wheels correct as well)
- API key resolution: `mneme.config.api_key()` = `MISTRAL_API_KEY` env → fallback parse of `$CWD/.env`
  (python-dotenv, already a Vibe dep). Key also installed to `~/.vibe/.env` so Vibe itself finds it.
  Repo `.env` normalized to `MISTRAL_API_KEY=...` (was `mistral-api-key = ...`, which nothing reads).
- **Kill switch: `MNEME_DISABLED=1` no-ops recall + capture** (checked call-time in `mneme/hook.py`).
  Set autouse in `tests/conftest.py` — vibe's e2e tests mock the Mistral API with respx + a scripted
  fake and set `MISTRAL_API_KEY=mock`, so a live curator call would eat scripted replies
  ("coroutine raised StopIteration" in compaction e2e tests — found the hard way).
- Capture semantics: hook passes the FULL message list; `mneme/hook.py` keeps a per-session cursor and
  only curates the slice since the previous turn (assistant work lands one turn later — by design).
  Curator = `ministral-8b-latest`, JSON mode, Pydantic-validated, dedup ≥0.85 cosine, cluster-assign
  ≥0.70 to nearest centroid, else unclustered. Auto-writes (no approval queue) — demo-first.

## Key upstream facts (from exploration, v2.21.0)
- Entry points: `uv run vibe` (`vibe/cli/entrypoint.py`), agent engine `vibe/core/agent_loop/_loop.py` (class `AgentLoop`)
- Message flow: `act()` → `_conversation_loop()` → `_open_user_turn()` (user msg + injections) → middleware `run_before_turn` (incl. `AutoCompactMiddleware`) → `_perform_llm_turn()`
- Compaction: `vibe/core/compaction/manager.py` `CompactionManager.compact()` — resets history to `[system, envelope]`. M9 stretch would hook here.
- `LLMMessage` has `injected: bool` flag (`vibe/core/types.py:299`) — injected context, exactly what MNEME emits
- `MessageList` at `vibe/core/types.py:585`
- Tests: `uv run pytest`; strict pyright; ruff. AGENTS.md style rules apply to mneme/ too.

## Data model
- Node  = { id, type: Fact|Convention|Decision|Preference|Gotcha|Glossary, text, cluster_id, embedding[], enabled, created_at }
- Edge  = { source, target, kind: depends-on|contradicts|refines|part-of }
- Cluster = { id, name, enabled, manual }   # manual=true → protected from auto re-clustering

## Fusion v2 (2026-07-18 ~17:00) — hierarchical session graph + live Neo4j + Le Chat front

Second pass after review. The React front is now a faithful **Le Chat Work** clone
(`chat.mistral.ai/work`): sidebar (Chat/Work/Code, Nouveau chat, **Contexte**, Planifiées,
Projets, Chats, user card, Passez à Pro), welcome "Bon retour, Wassim", light cream charte,
real Mistral logo (white pixel-M on red-orange, `MistralMark.tsx`).

- **Data = session-mined KnowledgeGraph (teammate's) via live Neo4j**, not the flat MNEME
  facts. `vibe/core/memory/_neo4j.py` gained `load(dataset)` (read; was write-only). Neo4j runs
  via `docker compose -f compose.neo4j.yml up -d`. The believable demo graph is seeded by
  **`uv run python -m mneme.seed_real`** → Neo4j dataset **`vibe`** (real repos vibe-cli /
  checkout-service / web-dashboard / ml-gateway / data-pipeline / mobile-api, real stacks,
  real session topics + evidence). The old fictional `_demo.py` "FireWatch" dataset reads as
  mocked — do NOT use it for the graph. API source: Neo4j `load()` → JSON `refresh()` fallback.
- **Hierarchical API** `mneme/session_graph_api.py`: `GET /api/graph` (clusters→sessions by
  category, no summaries), `GET /api/session/{id}` (inner nodes + summaries + evidence, lazy),
  `GET /api/suggestions?prompt=` (reuses `KnowledgeGraphService.suggestions`, new
  `include_all_scopes` flag; avoidance kept scope-aware). Served alongside planet_api; the old
  MNEME cytoscape REST moved to `/api/mneme-graph`.
- **Contexte graph** (`ContexteGraph.tsx` + `PixelCat.tsx`): the animated pixel-cat galaxy from
  UI_Example (spring force layout, glow, zoom/pan/drag, orbital rings) that the user liked,
  re-applied to the 3-level hierarchy — click a cluster-cat → its sessions (sorted by category)
  → a session's reasoning-node cats; **summaries only on click** (right `DetailsPanel`). Light
  Le Chat theme. WS badge "N mémoire(s) rappelée(s)" + tokens counter stay live.
- **CLI proposes the URL**: `mneme/launcher.py` (`is_running`/`ensure_server`, spawns the server
  if down); TUI prints `🧠 MNEME memory graph → http://127.0.0.1:8765` at startup and
  `/memory-graph` opens the live app.
- **Known gap**: the WS `node_retrieved` pulse can't light a specific cat — MNEME recall ids
  (`.vibe/memory.json` facts) live in a different id space than Neo4j session-graph nodes. The
  badge + tokens counter still react live; unifying the two id spaces is future work.

### Bidirectional CLI ↔ app (shared Neo4j `vibe` graph) — 2026-07-18 ~17:30
- **CLI reads the same graph the app shows**: `load_first_turn_memory_suggestions`
  ([service.py]) now loads Neo4j `vibe` (localhost, `_shared_neo4j_graph`, `include_all_scopes`)
  and falls back to session-log mining only if Neo4j is down. So the first-turn AskUserQuestion
  proposes the exact nodes visible in the web app.
- **CLI writes back**: after the user picks memories, `_confirm_first_turn_session_memory` calls
  `mneme/cli_bridge.record_picks` → `Neo4jKnowledgeGraphStore.record_cli_session` creates a
  "CLI requests" project + a session labelled with the prompt + PREFERS edges to the chosen
  concepts. Verified: prompt "site pour mon club de théâtre" → picks React/Tailwind/Next.js →
  new cluster appears in `/api/graph`.
- **App live-updates**: the server polls Neo4j every ~4s (`_poll_session_graph` →
  `graph_signature`) and broadcasts `{"type":"graph"}`; the React app refetches.
- **Editable graph**: `/api/graph` returns `links` (auto "related" links between clusters that
  share their dominant category — e.g. all front-end projects — plus user `REFINES` links).
  The Contexte view has a **link mode** (Link2 button) → click two clusters → `POST /api/link`
  persists a `REFINES` edge in Neo4j (new `KnowledgeRelation.REFINES`, round-trips through
  `load()`). Node summaries are longer (relation + session count + confidence + evidence).
- Setup once: `docker compose -f compose.neo4j.yml up -d && uv run python -m mneme.seed_real`.
- Note: the interactive first-turn pick needs the TUI (`uv run vibe`, `experimental_session_memory
  = true` in `~/.vibe/config.toml`); the read + write-back layers are verified headless.

Demo v2: `docker compose -f compose.neo4j.yml up -d && uv run python -m mneme.seed_real`, then
`MNEME_PROJECT_ROOT=$PWD uv run python -m mneme.server` → open http://127.0.0.1:8765 → "Bon
retour" + memory suggestions; click **Contexte** → zoom clusters → sessions → nodes.

## Fusion branch (2026-07-18 ~15:30) — best of both + Memory Planet front

Branch `fusion` = teammate's `origin/agent/neo4j-knowledge-graph` (session-log mining,
regex extractor, first-turn AskUserQuestion confirmation, optional Neo4j, `/memory` CLI,
tests) **merged with** `mneme` (LLM curator, embedding recall per turn, clusters/toggles,
live WS server, fail-safety). Only conflict was the two hooks in `_open_user_turn` — both
kept, his first-turn confirmation runs before the MNEME per-turn hook. 7894 tests green.

Front = `origin/UI_Example` "AI Memory Planet" React app, adapted in `frontend/`:
- Gemini/express stripped; `mneme/planet_api.py` serves its exact API contract from the
  real MemoryGraph (`/api/conversations` + plant/link/delete/stitch), and `/api/chat` is
  now **Mistral** (`mistral-large` + memory_search context injection).
- App.tsx wired to the MNEME WS: `graph` → refetch, `node_retrieved` → select node +
  "N memories recalled" pulse badge + live "context tokens saved" counter.
- Charte Mistral: orange normalized to #FF8205 everywhere, title "MNEME — Mistral Vibe
  Memory", dark Le Chat look (already had pixel cats). Build: `cd frontend && npm run build`
  (dist/ is committed so the demo never needs npm).
- Server: React app at `/`, old Cytoscape view kept at `/classic` (cluster toggles beat).

## Demo runbook (verified 2026-07-18 ~14:40)

1. Reset state: `cp mneme/store/memory.json .vibe/memory.json && rm -f .vibe/mneme_retrievals.jsonl`
2. Terminal A: `MNEME_PROJECT_ROOT=$PWD uv run python -m mneme.server` → open http://127.0.0.1:8765
3. Terminal B: `uv run vibe` (key auto-loads from `~/.vibe/.env`)
4. **Beat 1** — ask "how must Python commands be run here?" → correct "uv" answer + graph pulse;
   toggle "Python tooling & style" off in the browser → same question → model guesses wrong (we saw
   it hallucinate "poetry run"). Toggle back on.
5. **Beat 2** — quit vibe, relaunch, ask about the TUI event-loop gotcha → recalled, no re-explanation.
6. **Capture live** — tell vibe a new convention, then ask ANY follow-up question (capture runs at the
   NEXT turn open, in the background); node appears in the graph ~3s later, auto-assigned to the right
   cluster. Caveat: in one-shot `vibe -p` runs the process can exit before the background capture
   finishes — in the interactive TUI this never matters.
7. **Beat 3** — teach 2-3 related facts on a new topic across turns → they self-form a named cluster;
   double-click to rename it live.
8. **Beat 4** — toggle a relevant cluster off, restart the browser tab → orange suggestion banner
   offers it back, one click reactivates.
9. Known-broken on this machine, NOT MNEME: `tests/tools/test_grep.py::test_preserves_accents_…`
   fails on the clean baseline too (locale issue).

## Task log (append as you work)
- [x] Task 1: AGENTS.md memory section created (2026-07-18), CLAUDE.md symlinked
- [x] Task 2: explored fork; hook = `_open_user_turn`; report sent, awaiting go-ahead for M3 core edit
- [x] M0 scaffold mneme/ package (committed da26347)
- [x] M1 graph + persistence — roundtrip + corrupt-file fallback verified (same commit)
- [x] M2 retrieval — keyword fallback + neighbor expansion verified; embedding path verified with live key (see below)
- [x] Session restore (2026-07-18 ~12:30): mneme/ working files were deleted on disk after commit
      f433fd2 (interrupted session?) — restored via `git restore mneme/`, M0-M2 re-verified green
- [x] M4 live graph UI — Starlette server + vendored Cytoscape + WS; verified end-to-end
      (connect→graph, JSONL append→node_retrieved pulse + tokens counter, toggle/rename→persist+broadcast)
- [x] M2 retrieval — embedding path verified live (2026-07-18 ~13:45, real mistral-embed calls)
- [x] M3 agent hook (2026-07-18 ~13:45) — `# --- MNEME hook ---` block in `_open_user_turn`
      (`contextlib.suppress` + lazy import; `spawn_capture` bg task + `recall_memory` with 10s cap,
      injected `LLMMessage(role=user, injected=True)`). New: mneme/hook.py, mneme/curator.py.
      Verified live: `vibe -p` in seeded tmp project → answer "Use uv for all Python commands",
      retrieval JSONL written; curator captured 2 real nodes in smoke test; corrupt memory.json → no-op.
- [x] M5 cluster toggle (Beat 1) — COMPLETE & verified live: same prompt with clusters disabled →
      no retrieval, model hallucinates "poetry run"; enabled → correct "uv" answer
- [x] M6 cross-session persistence (Beat 2) — verified 2026-07-18 ~13:55: two separate `vibe -p`
      processes in repo root both recalled from disk with embedding-ranked hits (TUI gotcha ↔
      arch cluster, force-push question ↔ git cluster). Seed enriched to 17 nodes / 4 manual
      clusters / 7 edges, all pre-embedded via `uv run python -m mneme.backfill [path]`.
      Canonical demo snapshot = `mneme/store/memory.json`; demo reset = `cp` it to `.vibe/memory.json`.
- [x] M7 auto-clustering (Beat 3) — `mneme/cluster.py` `recluster()` runs inside the capture write
      lock. Greedy: unassigned embedded nodes join the nearest non-manual cluster centroid at
      sim ≥ 0.70, leftovers pair up into new clusters (min size 2, singletons stay unclustered),
      ministral names them (fallback "Emergent cluster"). Manual clusters never touched — verified
      with 3 docker notes self-forming a named cluster while all 17 seeds stayed put.
- [x] M8 startup cluster suggestion (Beat 4) — zero extra vibe diff: on WS connect the server embeds
      `git branch --show-current` + `git status --short` (2s timeout, silent fallback), ranks
      DISABLED clusters by centroid sim (floor 0.30, top 3), pushes `{"type":"suggestion"}`;
      UI shows an orange banner with one-click activate chips (never auto-activates).
      Verified: disabled "MNEME project" cluster suggested at 0.828 on branch mneme.
- [x] Final E2E (2026-07-18 ~14:40): taught "v-prefix GPG-signed tags" in a live continued session →
      curator captured it, auto-assigned to Git & CI cluster, fresh process recalled it verbatim.
      Full suite 7879 passed (1 pre-existing env-only failure). All 4 beats verified.
- [ ] M9 compaction replacement (stretch) — NOT started; core demo is solid, only attempt if
      explicitly requested before ~15:30
