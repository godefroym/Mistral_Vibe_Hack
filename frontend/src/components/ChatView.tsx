import { useEffect, useRef, useState } from "react";
import { Plus, ArrowUp, Check, Sparkles, Network, Brain } from "lucide-react";
import MistralMark from "./MistralMark";
import Markdown from "./Markdown";
import { Suggestion, categoryColor } from "../types";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  memories?: string[];
}

interface ChatViewProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onOpenContexte: (highlight?: string) => void;
  onGraphChanged: () => void;
}

const THINKING_STEPS = [
  "Searching session memory…",
  "Ranking relevant memories…",
  "Weighing past decisions…",
  "Composing the answer…",
];

function ThinkingIndicator({ recalled }: { recalled: number }) {
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const s = setInterval(() => setStep((v) => Math.min(v + 1, THINKING_STEPS.length - 1)), 2200);
    const t = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => {
      clearInterval(s);
      clearInterval(t);
    };
  }, []);
  return (
    <div className="flex gap-3 animate-fade-in">
      <MistralMark size={22} />
      <div className="flex flex-col gap-1.5 pt-0.5">
        <div className="flex items-center gap-2">
          <span className="shimmer text-[15px] font-medium">{THINKING_STEPS[step]}</span>
          <span className="text-[12px] text-muted tabular-nums">{elapsed}s</span>
        </div>
        {recalled > 0 && (
          <span className="text-[12.5px] text-muted flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5 text-mistral-orange" />
            using {recalled} recalled {recalled === 1 ? "memory" : "memories"}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ChatView({
  messages,
  setMessages,
  onOpenContexte,
  onGraphChanged,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<Suggestion[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [thinking, setThinking] = useState(false);
  const [recalling, setRecalling] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending, thinking]);

  const propose = async (text: string, history: ChatMessage[]) => {
    setPending([]);
    setPicked(new Set());
    setThinking(true);
    setRecalling(0);
    try {
      const res = await fetch(`/api/suggestions?prompt=${encodeURIComponent(text)}`);
      const data = await res.json();
      const suggestions: Suggestion[] = data.suggestions || [];
      if (suggestions.length > 0) {
        setPending(suggestions);
        setPicked(new Set(suggestions.slice(0, 3).map((s) => s.label)));
        setThinking(false);
        return;
      }
    } catch {
      /* fall through: answer without memory */
    }
    await answer([], history);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || thinking) return;
    setInput("");
    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);
    await propose(text, history);
  };

  // The first message is typed on the welcome screen; pick the flow up here.
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    if (messages.length === 1 && messages[0].role === "user") {
      bootstrapped.current = true;
      propose(messages[0].content, messages);
    }
  }, [messages]);

  const answer = async (memories: Suggestion[], history: ChatMessage[]) => {
    setThinking(true);
    setRecalling(memories.length);
    setPending([]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
          memories,
        }),
      });
      const data = await res.json();
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.reply || "…",
          memories: memories.map((x) => x.label),
        },
      ]);
      if (memories.length > 0) onGraphChanged();
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: "Network error while reaching MNEME." },
      ]);
    } finally {
      setThinking(false);
      setRecalling(0);
    }
  };

  const toggle = (label: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-8 flex flex-col gap-7">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="self-end max-w-[80%] animate-fade-in-up">
                <div className="bg-[#efece4] rounded-2xl px-4 py-2.5">
                  <p className="text-[15px] whitespace-pre-wrap">{m.content}</p>
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-3 animate-fade-in-up">
                <MistralMark size={22} />
                <div className="flex-1 min-w-0">
                  <Markdown text={m.content} />
                  {m.memories && m.memories.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-line">
                      <div className="flex items-center gap-1.5 mb-2 text-[12px] text-muted">
                        <Brain className="w-3.5 h-3.5 text-mistral-orange" />
                        Answered using {m.memories.length}{" "}
                        {m.memories.length === 1 ? "memory" : "memories"} — click one to
                        open it in the graph
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.memories.map((label) => (
                          <button
                            key={label}
                            onClick={() => onOpenContexte(label)}
                            className="group inline-flex items-center gap-1.5 text-[12.5px] border border-line hover:border-mistral-orange hover:bg-mistral-orange/5 rounded-full pl-2.5 pr-2 py-1 transition-colors"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-mistral-orange" />
                            {label}
                            <Network className="w-3 h-3 text-muted group-hover:text-mistral-orange" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {pending.length > 0 && (
            <div className="rounded-2xl border border-line bg-paper p-4 animate-fade-in-up">
              <div className="flex items-center gap-2 mb-1">
                <Sparkles className="w-4 h-4 text-mistral-orange" />
                <span className="text-[14px] font-semibold">
                  Relevant memories from your past sessions
                </span>
              </div>
              <p className="text-[13px] text-muted mb-3">
                Pick what MNEME should use to answer.
              </p>
              <div className="flex flex-col gap-1.5">
                {pending.map((s, idx) => {
                  const on = picked.has(s.label);
                  return (
                    <button
                      key={s.label}
                      onClick={() => toggle(s.label)}
                      style={{ animationDelay: `${idx * 70}ms` }}
                      className={`animate-fade-in-up flex items-start gap-3 text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        on ? "border-mistral-orange bg-mistral-orange/5" : "border-line hover:bg-hover"
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors ${
                          on ? "bg-mistral-orange" : "border border-[#c9c4b8]"
                        }`}
                      >
                        {on && <Check className="w-3 h-3 text-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: categoryColor(s.category) }}
                          />
                          <span className="text-[14px] font-medium">{s.label}</span>
                          <span className="text-[10.5px] uppercase tracking-wide text-muted border border-line rounded px-1.5 py-0.5">
                            {s.category}
                          </span>
                        </span>
                        <span className="block text-[13px] text-muted mt-0.5">{s.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={() => answer(pending.filter((s) => picked.has(s.label)), messages)}
                  className="px-3.5 py-2 rounded-lg bg-[#2a2a28] text-white text-[13px] font-medium hover:bg-black transition-colors"
                >
                  Use {picked.size} {picked.size === 1 ? "memory" : "memories"}
                </button>
                <button
                  onClick={() => answer([], messages)}
                  className="px-3.5 py-2 rounded-lg border border-line text-[13px] hover:bg-hover transition-colors"
                >
                  Answer without memory
                </button>
                <button
                  onClick={onOpenContexte}
                  className="ml-auto text-[12px] text-muted hover:text-ink flex items-center gap-1.5"
                >
                  <Network className="w-3.5 h-3.5" />
                  Open the graph
                </button>
              </div>
            </div>
          )}

          {thinking && <ThinkingIndicator recalled={recalling} />}
          <div ref={endRef} />
        </div>
      </div>

      <div className="px-6 pb-6">
        <div className="max-w-3xl mx-auto rounded-2xl border border-line bg-paper shadow-[0_1px_3px_rgba(0,0,0,0.04)] px-3 py-2.5 flex items-center gap-2">
          <button className="p-1.5 rounded-lg hover:bg-hover text-muted transition-colors">
            <Plus className="w-5 h-5" />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Reply to MNEME…"
            className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-muted"
          />
          <button
            onClick={send}
            disabled={thinking || !input.trim()}
            className="w-9 h-9 rounded-full bg-[#2a2a28] text-white flex items-center justify-center hover:bg-black disabled:opacity-40 transition-colors"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
