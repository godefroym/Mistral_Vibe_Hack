interface MarkdownProps {
  text: string;
}

function inline(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-hover font-mono text-[13px]">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold">$1</strong>')
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="underline text-mistral-orange">$1</a>');
}

type Block =
  | { kind: "code"; lang: string; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "rule" }
  | { kind: "para"; lines: string[] };

function parse(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i++]);
      i++;
      out.push({ kind: "code", lang, lines: body });
      continue;
    }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      out.push({ kind: "rule" });
      i++;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      out.push({ kind: "heading", level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      out.push({ kind: "quote", text: line.replace(/^\s*>\s?/, "") });
      i++;
      continue;
    }
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      const items: string[] = [];
      while (i < lines.length) {
        const b = /^\s*[-*+]\s+(.*)$/.exec(lines[i]);
        const n = /^\s*\d+[.)]\s+(.*)$/.exec(lines[i]);
        if (ordered && n) items.push(n[1]);
        else if (!ordered && b) items.push(b[1]);
        else break;
        i++;
      }
      out.push({ kind: "list", ordered, items });
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|```)/.test(lines[i])
    ) {
      para.push(lines[i++]);
    }
    out.push({ kind: "para", lines: para });
  }
  return out;
}

export default function Markdown({ text }: MarkdownProps) {
  const blocks = parse(text);
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "code":
            return (
              <pre
                key={i}
                className="rounded-xl bg-[#1f1e1c] text-[#f2efe7] p-3.5 overflow-x-auto text-[13px] font-mono leading-relaxed"
              >
                {block.lang && (
                  <div className="text-[11px] uppercase tracking-wide text-[#9a958a] mb-2">
                    {block.lang}
                  </div>
                )}
                <code>{block.lines.join("\n")}</code>
              </pre>
            );
          case "heading": {
            const size =
              block.level <= 1 ? "text-[20px]" : block.level === 2 ? "text-[17px]" : "text-[15px]";
            return (
              <p
                key={i}
                className={`${size} font-semibold mt-1`}
                dangerouslySetInnerHTML={{ __html: inline(block.text) }}
              />
            );
          }
          case "list":
            return block.ordered ? (
              <ol key={i} className="list-decimal pl-5 flex flex-col gap-1.5">
                {block.items.map((item, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: inline(item) }} />
                ))}
              </ol>
            ) : (
              <ul key={i} className="list-disc pl-5 flex flex-col gap-1.5">
                {block.items.map((item, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: inline(item) }} />
                ))}
              </ul>
            );
          case "quote":
            return (
              <blockquote
                key={i}
                className="border-l-2 border-line pl-3 text-muted"
                dangerouslySetInnerHTML={{ __html: inline(block.text) }}
              />
            );
          case "rule":
            return <hr key={i} className="border-line" />;
          default:
            return (
              <p key={i} dangerouslySetInnerHTML={{ __html: inline(block.lines.join(" ")) }} />
            );
        }
      })}
    </div>
  );
}
