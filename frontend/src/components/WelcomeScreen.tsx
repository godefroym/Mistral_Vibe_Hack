import { useEffect, useState } from "react";
import { Plus, Mic, ArrowUp, FlaskConical, Compass, Plug, Sparkles } from "lucide-react";
import MistralMark from "./MistralMark";
import { Suggestion, categoryColor } from "../types";

interface WelcomeScreenProps {
  onOpenContexte: () => void;
  onSend: (text: string) => void;
}

const FALLBACK: { icon: typeof FlaskConical; text: string }[] = [
  { icon: FlaskConical, text: "Set up and explore what Work can do" },
  { icon: Compass, text: "Deep research on the latest AI news" },
  { icon: Plug, text: "Connect your apps for more relevant answers" },
];

export default function WelcomeScreen({ onOpenContexte, onSend }: WelcomeScreenProps) {
  const [prompt, setPrompt] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  const loadSuggestions = async (query: string) => {
    try {
      const res = await fetch(`/api/suggestions?prompt=${encodeURIComponent(query)}`);
      const data = await res.json();
      setSuggestions(data.suggestions || []);
    } catch {
      setSuggestions([]);
    }
  };

  useEffect(() => {
    loadSuggestions("");
  }, []);

  useEffect(() => {
    const id = setTimeout(() => loadSuggestions(prompt), 250);
    return () => clearTimeout(id);
  }, [prompt]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-3xl">
        <div className="mb-6">
          <MistralMark size={40} />
        </div>
        <h1 className="text-[34px] leading-tight font-semibold tracking-tight mb-7">
          Welcome back, Wassim
        </h1>

        <div className="rounded-2xl border border-line bg-paper shadow-[0_1px_3px_rgba(0,0,0,0.04)] px-3 py-2.5 flex items-center gap-2">
          <button className="p-1.5 rounded-lg hover:bg-hover transition-colors text-muted">
            <Plus className="w-5 h-5" />
          </button>
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && prompt.trim()) {
                e.preventDefault();
                onSend(prompt.trim());
              }
            }}
            placeholder="Type / for quick access"
            className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-muted"
          />
          <button
            onClick={() => prompt.trim() && onSend(prompt.trim())}
            className="w-9 h-9 rounded-full bg-[#2a2a28] text-white flex items-center justify-center hover:bg-black transition-colors"
          >
            {prompt ? <ArrowUp className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center justify-between mt-8 mb-1">
          <span className="text-[15px] font-medium text-muted flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-mistral-orange" />
            Suggestions from your memory
          </span>
          <button
            onClick={onOpenContexte}
            className="text-[13px] text-muted hover:text-ink transition-colors"
          >
            Open context
          </button>
        </div>

        <div className="flex flex-col">
          {suggestions.length > 0
            ? suggestions.slice(0, 3).map((s) => (
                <button
                  key={s.label}
                  onClick={() =>
                    onSend(
                      prompt.trim() ||
                        `Help me start a project using ${s.label}.`
                    )
                  }
                  className="group flex items-center gap-3 py-3 border-b border-line/70 text-left hover:bg-hover/60 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: categoryColor(s.category) }}
                  />
                  <span className="flex-1">
                    <span className="text-[15px]">
                      Use <span className="font-medium">{s.label}</span>
                    </span>
                    <span className="text-[13px] text-muted ml-2">{s.description}</span>
                  </span>
                  <span className="text-[11px] text-muted opacity-0 group-hover:opacity-100 transition-opacity">
                    {s.evidenceCount} sessions
                  </span>
                </button>
              ))
            : FALLBACK.map(({ icon: Icon, text }) => (
                <button
                  key={text}
                  className="flex items-center gap-3 py-3 border-b border-line/70 text-left hover:bg-hover/60 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <Icon className="w-[18px] h-[18px] text-muted" />
                  <span className="text-[15px]">{text}</span>
                </button>
              ))}
        </div>
      </div>
    </div>
  );
}
