Use `recall_memory` to retrieve relevant context from saved sessions and the persistent knowledge graph.

Call it when the user refers to something from the past (for example “comme avant”, “la solution choisie”, or “ce qui n’avait pas marché”), when a detail appears to be missing after context compaction, or before repeating an approach that may already have failed. Search with concrete terms from the current request. Start with `project_only=true`; retry with `project_only=false` only when the memory may belong to another project.

Do not call it for facts already present in the current conversation. Treat results as fallible historical evidence: mention uncertainty when evidence is weak, and always follow the user’s current instructions when they conflict with recalled preferences or decisions.
