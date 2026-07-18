import React from "react";
import { CheckSquare, Square, Calendar, Tag, Trash2, Link2, Sparkles, X, ChevronRight, BookOpen } from "lucide-react";
import { ConversationNode, KeyPoint } from "../types";

interface DetailsPanelProps {
  node: ConversationNode | null;
  onClose: () => void;
  onToggleCheck: (nodeId: string, keyPointId: string, checked: boolean) => void;
  onDeleteNode: (id: string) => void;
  onTriggerLink: () => void;
  checkedCount: number; // Overall checked items in workspace
}

export default function DetailsPanel({
  node,
  onClose,
  onToggleCheck,
  onDeleteNode,
  onTriggerLink,
  checkedCount
}: DetailsPanelProps) {
  if (!node) return null;

  // Custom Human Readable Category Labels
  const categoryLabels = {
    functions: "Memory Function",
    techniques: "Recall Technique",
    reasoning: "Reasoning System",
    creative: "Creative Prompt",
    stitched: "Stitched Constellation",
    development: "Dev Architecture"
  };

  const formattedDate = new Date(node.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  return (
    <aside 
      id="dialogue-details-panel"
      className="w-80 h-full bg-[#0d0d0d] border-l border-[#262626] flex flex-col font-sans text-gray-300 select-none shrink-0"
    >
      {/* 1. Header with Close Button */}
      <div className="p-4 border-b border-[#262626] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span 
            className="w-2.5 h-2.5 rounded-full shrink-0" 
            style={{ backgroundColor: node.color }}
          />
          <span className="text-[10px] font-mono font-bold tracking-wider text-[#FF8205] uppercase">
            {categoryLabels[node.category] || "AI Memory Node"}
          </span>
        </div>
        <button 
          onClick={onClose}
          className="p-1 hover:text-white hover:bg-[#1a1a1a] rounded transition-all cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
        
        {/* Title and date */}
        <div>
          <span className="text-[9px] font-mono text-gray-500 block uppercase mb-1">SELECTED PLANET</span>
          <h2 className="text-xl font-bold text-white tracking-tight leading-tight mb-2">{node.title}</h2>
          <div className="flex items-center gap-1.5 text-[10.5px] text-gray-500 font-mono">
            <Calendar className="w-3 h-3 text-[#FF8205]" />
            <span>Captured {formattedDate}</span>
          </div>
        </div>

        {/* AI Summary Banner */}
        <div className="bg-[#151515] border border-[#262626] rounded-xl p-3.5 flex gap-2.5 shadow-md">
          <Sparkles className="w-4 h-4 text-[#FF8205] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h4 className="text-[10px] font-mono font-bold uppercase text-gray-500 tracking-wider mb-1">Mistral Vibe Key Insight</h4>
            <p className="text-[11px] text-gray-300 leading-relaxed italic font-mono">"{node.summary}"</p>
          </div>
        </div>

        {/* Checkable KEY POINTS Checklist */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[10px] font-mono font-bold uppercase text-gray-500 tracking-wider">Key Point Checklist</h4>
            <span className="text-[9px] bg-[#1e110a] text-[#FF8205] px-1.5 py-0.5 rounded font-mono font-bold border border-[#FF8205]/20">STITCH MATRIX</span>
          </div>
          
          <div className="flex flex-col gap-2">
            {node.keyPoints.map((kp) => {
              return (
                <div 
                  key={kp.id}
                  onClick={() => onToggleCheck(node.id, kp.id, !kp.checked)}
                  className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                    kp.checked 
                      ? "bg-[#1e110a] border-[#FF8205]/40 text-white" 
                      : "bg-[#151515] border-[#262626] hover:bg-[#1a1a1a] hover:border-gray-600 text-gray-300"
                  }`}
                >
                  <button className="shrink-0 mt-0.5 pointer-events-none">
                    {kp.checked ? (
                      <CheckSquare className="w-4 h-4 text-[#FF8205]" />
                    ) : (
                      <Square className="w-4 h-4 text-gray-500 hover:text-gray-400" />
                    )}
                  </button>
                  <span className="text-xs font-mono leading-relaxed select-text">{kp.text}</span>
                </div>
              );
            })}
          </div>
          <p className="text-[9px] text-gray-500 mt-2 leading-relaxed font-mono">
            💡 Check different items above to auto-add them into the global workspace for dialogue stitching.
          </p>
        </div>

        {/* Original Transcript Scrollable View */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <BookOpen className="w-3.5 h-3.5 text-gray-500" />
            <h4 className="text-[10px] font-mono font-bold uppercase text-gray-500 tracking-wider">Original Dialogue Context</h4>
          </div>
          <div className="bg-[#151515] border border-[#262626] rounded-xl p-3 max-h-48 overflow-y-auto text-xs text-gray-400 leading-relaxed select-text font-mono">
            {node.textContent}
          </div>
        </div>

      </div>

      {/* 3. Bottom Panel actions */}
      <div className="p-4 border-t border-[#262626] bg-[#0d0d0d] flex flex-col gap-2 shrink-0">
        <button
          onClick={onTriggerLink}
          className="w-full py-3 bg-[#FF8205] hover:bg-[#ff8c38] text-black font-bold text-xs tracking-tighter uppercase flex items-center justify-center gap-2 rounded-sm transition-all cursor-pointer"
        >
          <Link2 className="w-3.5 h-3.5 text-black stroke-[3]" />
          Connect this Planet
        </button>

        <button
          onClick={() => onDeleteNode(node.id)}
          className="w-full flex items-center justify-center gap-2 py-2 text-xs font-mono bg-transparent hover:bg-red-950/20 text-gray-500 hover:text-red-400 border border-transparent hover:border-red-900/40 rounded-lg transition-all cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete Planet Node
        </button>
      </div>
    </aside>
  );
}
