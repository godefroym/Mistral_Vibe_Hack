import { useState } from "react";
import { Plus, Mic, ArrowUp, FlaskConical, Compass, Plug, Sparkles } from "lucide-react";
import MistralMark from "./MistralMark";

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
            Ask something — MNEME will surface the memories that apply
          </span>
          <button
            onClick={onOpenContexte}
            className="text-[13px] text-muted hover:text-ink transition-colors"
          >
            Open context
          </button>
        </div>

        <div className="flex flex-col">
          {FALLBACK.map(({ icon: Icon, text }) => (
            <button
              key={text}
              onClick={() => onSend(text)}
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
