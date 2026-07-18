import React from "react";
import { 
  Sparkles, 
  Trash2, 
  Layers, 
  ArrowRight, 
  FileCheck, 
  X, 
  Compass, 
  Orbit,
  GitCommit,
  CheckCircle2,
  BookmarkPlus
} from "lucide-react";
import { KeyPoint, ConversationNode } from "../types";

interface CheckedItem {
  nodeId: string;
  keyPointId: string;
  text: string;
  sourceTitle: string;
}

interface StitchWorkspaceProps {
  checkedItems: CheckedItem[];
  onClearChecks: () => void;
  onRemoveCheckedItem: (nodeId: string, keyPointId: string) => void;
  onStitchComplete: (newNode: ConversationNode) => void;
}

export default function StitchWorkspace({
  checkedItems,
  onClearChecks,
  onRemoveCheckedItem,
  onStitchComplete
}: StitchWorkspaceProps) {
  const [stitchedTitle, setStitchedTitle] = React.useState("");
  const [isStitching, setIsStitching] = React.useState(false);
  const [stitchResult, setStitchResult] = React.useState<ConversationNode | null>(null);
  const [errorMsg, setErrorMsg] = React.useState("");

  const handleStitch = async () => {
    if (checkedItems.length === 0) return;
    setIsStitching(true);
    setErrorMsg("");
    setStitchResult(null);

    const title = stitchedTitle.trim() || `Stitched Constellation #${Math.floor(Math.random() * 900) + 100}`;

    try {
      const res = await fetch("/api/conversations/stitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          checkedItems
        })
      });

      if (!res.ok) {
        throw new Error("Stitch server error");
      }

      const data = await res.json();
      if (data.success && data.node) {
        setStitchResult(data.node);
      } else {
        throw new Error("Invalid response format");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Stitching failed. Make sure your API key is correct or check connection.");
    } finally {
      setIsStitching(false);
    }
  };

  const handleSaveToCosmos = () => {
    if (stitchResult) {
      onStitchComplete(stitchResult);
      // Reset workspace
      setStitchResult(null);
      setStitchedTitle("");
      onClearChecks();
    }
  };

  return (
    <div 
      id="stitch-workspace-tray"
      className="bg-[#0d0d0d] border-t border-[#262626] p-4 text-gray-300 font-sans select-none relative shadow-[0_-10px_35px_rgba(0,0,0,0.7)] z-20 flex flex-col md:flex-row gap-5"
    >
      {/* 1. Left side: Checked Items Queue */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#FF8205] animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Stitched Workspace ({checkedItems.length} checked concepts)
            </span>
          </div>
          {checkedItems.length > 0 && (
            <button
              onClick={onClearChecks}
              className="text-[10.5px] text-gray-500 hover:text-red-400 font-semibold cursor-pointer flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Selection
            </button>
          )}
        </div>

        {/* Selected Points list scroll area */}
        <div className="flex-1 max-h-40 overflow-y-auto bg-[#0a0a0a] border border-[#262626] rounded-xl p-2.5 flex flex-col gap-2">
          {checkedItems.map((item, idx) => (
            <div 
              key={`${item.nodeId}-${item.keyPointId}`} 
              className="flex items-start justify-between gap-3 bg-[#151515] border border-[#262626] rounded-lg p-2 group transition-all"
            >
              <div className="flex-1 min-w-0">
                <span className="text-[9.5px] text-[#A259FF] font-bold uppercase block mb-0.5 tracking-wider">
                  🪐 {item.sourceTitle}
                </span>
                <p className="text-[11px] text-gray-300 leading-normal select-text">"{item.text}"</p>
              </div>
              <button
                onClick={() => onRemoveCheckedItem(item.nodeId, item.keyPointId)}
                className="text-gray-600 hover:text-red-400 p-0.5 rounded cursor-pointer"
                title="Remove from stitch queue"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {checkedItems.length === 0 && (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-6 text-gray-600">
              <Orbit className="w-8 h-8 text-gray-700 mb-2 animate-spin-slow" />
              <p className="text-xs">No checklist points are checked.</p>
              <p className="text-[10.5px] text-gray-500 mt-1 max-w-xs">
                Open a memory planet, check some actionable takeaways, and they'll gather here to be synthesized.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. Middle area: Synthesis trigger controls */}
      {checkedItems.length > 0 && !stitchResult && (
        <div className="w-full md:w-80 flex flex-col justify-center gap-3 bg-[#0a0a0a] border border-[#262626] rounded-xl p-4">
          <h4 className="text-[10px] font-mono font-bold uppercase text-gray-500 tracking-wider">Planetary Fusion Settings</h4>
          
          <div>
            <label className="text-[10px] text-gray-500 block mb-1">STITCHED CONSTELLATION NAME</label>
            <input
              type="text"
              value={stitchedTitle}
              onChange={(e) => setStitchedTitle(e.target.value)}
              placeholder="e.g. Memory Retention Prompt System"
              disabled={isStitching}
              className="w-full bg-[#151515] border border-[#262626] focus:border-[#FF8205] rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-[#FF8205] transition-all"
            />
          </div>

          {errorMsg && (
            <p className="text-[10px] text-red-400 font-semibold">{errorMsg}</p>
          )}

          <button
            onClick={handleStitch}
            disabled={isStitching}
            className="w-full flex items-center justify-center gap-2 py-3 bg-[#FF8205] hover:bg-[#ff8c38] disabled:bg-[#302117] text-black font-bold uppercase rounded-sm text-xs transition-all duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {isStitching ? (
              <>
                <Orbit className="w-4 h-4 animate-spin text-black" />
                <span>Orbiting Mistral Vibe...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 animate-pulse" />
                <span>Mistral Vibe</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* 3. Right side: Synthesized Result Preview */}
      {stitchResult && (
        <div className="flex-1 bg-[#111111] border border-[#FF8205]/30 rounded-xl p-4 flex flex-col gap-2.5 shadow-2xl relative select-text">
          <div className="absolute top-3 right-3 bg-[#1e110a] border border-[#FF8205]/30 text-[#FF8205] text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
            Fused Constellation Preview
          </div>
          
          <div>
            <span className="text-[9.5px] text-[#FF8205] font-bold uppercase tracking-wider block mb-0.5">Title: {stitchResult.title}</span>
            <h3 className="text-sm font-semibold text-white leading-snug">"{stitchResult.summary}"</h3>
          </div>

          <div className="bg-[#0a0a0a] rounded-lg p-2.5 max-h-28 overflow-y-auto border border-[#262626] text-[11px] text-gray-400 leading-relaxed font-mono">
            {stitchResult.textContent}
          </div>

          <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-[#262626]">
            <span className="text-[10px] text-gray-500">
              🔗 Generates dynamic link paths back to parent origin nodes!
            </span>
            <button
              onClick={handleSaveToCosmos}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#FF8205] hover:bg-[#ff8c38] text-black text-xs font-bold rounded-sm transition-all cursor-pointer uppercase font-mono"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Plant into Galaxy Map
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
