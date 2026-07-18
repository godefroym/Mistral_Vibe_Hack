import { X, Quote, Moon, Sun } from "lucide-react";
import { SessionNode, categoryColor } from "../types";

interface DetailsPanelProps {
  node: SessionNode | null;
  onClose: () => void;
  onToggleEnabled: (node: SessionNode) => void;
}

export default function DetailsPanel({ node, onClose, onToggleEnabled }: DetailsPanelProps) {
  if (!node) return null;
  return (
    <div className="w-80 h-full border-l border-line bg-paper flex flex-col shrink-0 animate-fade-in">
      <div className="px-4 py-3 flex items-start justify-between border-b border-line">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ background: categoryColor(node.category) }}
          />
          <div className="min-w-0">
            <div className="font-semibold text-[15px] truncate">{node.label}</div>
            <div className="text-[12px] text-muted capitalize">
              {node.type} · {node.category}
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-1 rounded-md hover:bg-hover text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 overflow-y-auto flex flex-col gap-4">
        <button
          onClick={() => onToggleEnabled(node)}
          className={`flex items-center justify-center gap-2 py-2 rounded-lg border text-[13px] font-medium transition-colors ${
            node.enabled
              ? "border-line hover:bg-hover"
              : "border-mistral-orange bg-mistral-orange/10 text-mistral-orange"
          }`}
        >
          {node.enabled ? (
            <>
              <Moon className="w-4 h-4" /> Put this memory to sleep
            </>
          ) : (
            <>
              <Sun className="w-4 h-4" /> Wake this memory up
            </>
          )}
        </button>
        {!node.enabled && (
          <p className="text-[12px] text-muted -mt-2">
            Sleeping memories are excluded from what MNEME recalls.
          </p>
        )}

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
            Relation
          </div>
          <span
            className="inline-block text-[12px] font-medium px-2 py-0.5 rounded-full"
            style={{
              background: `${categoryColor(node.category)}1a`,
              color: categoryColor(node.category),
            }}
          >
            {node.relation}
          </span>
        </div>

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
            Summary
          </div>
          <p className="text-[13.5px] leading-relaxed text-ink/90">{node.summary}</p>
        </div>

        {node.evidence.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
              Evidence ({node.evidence.length})
            </div>
            <div className="flex flex-col gap-2">
              {node.evidence.map((excerpt, i) => (
                <div
                  key={i}
                  className="flex gap-2 text-[12.5px] text-ink/80 bg-hover/60 rounded-lg p-2.5"
                >
                  <Quote className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                  <span>{excerpt}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
