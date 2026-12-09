"use client";

// Lightweight, dependency-free formatting for assistant/user message text —
// fenced code blocks, inline code, bold, headings, lists and tables. No
// markdown library is added; everything renders through normal React text
// nodes, so there's no HTML-injection surface even though the input is
// model-authored. Deliberately NOT a full markdown/LaTeX renderer — math
// is expected as plain Unicode/ASCII notation or a fenced code block (see
// src/lib/systemPrompt.ts), since there's no typesetting engine here.
import { useState } from "react";

type CodeSegment = { type: "code"; lang: string; content: string };
type TextSegment = { type: "text"; content: string };
type Segment = CodeSegment | TextSegment;

const CODE_FENCE = /```(\w*)\n?([\s\S]*?)```/g;

function splitCodeBlocks(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  CODE_FENCE.lastIndex = 0;
  while ((match = CODE_FENCE.exec(text))) {
    if (match.index > last) segments.push({ type: "text", content: text.slice(last, match.index) });
    segments.push({ type: "code", lang: match[1] ?? "", content: match[2].replace(/\n$/, "") });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ type: "text", content: text.slice(last) });
  return segments;
}

// Inline `code` and **bold** only — deliberately not a full markdown parser.
function renderInline(text: string, keyPrefix: string) {
  const nodes: React.ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(
        <code key={`${keyPrefix}-${i++}`} className="rounded bg-background/80 px-1 py-0.5 font-mono text-[0.85em]">
          {match[1]}
        </code>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-${i++}`}>{match[2]}</strong>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-1.5 overflow-hidden rounded-lg border border-card-border bg-background">
      <div className="flex items-center justify-between border-b border-card-border px-2.5 py-1">
        <span className="text-[10px] uppercase tracking-wide text-text-muted">{lang || "code"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(content).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
          className="text-[10px] text-text-muted hover:text-foreground"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2 text-[12.5px] leading-relaxed">
        <code className="font-mono">{content}</code>
      </pre>
    </div>
  );
}

// Safety net for when the model ignores the "no raw LaTeX" instruction in
// src/lib/systemPrompt.ts (observed happening on some real Gemini answers,
// e.g. "$a^2 + b^2 = c^2$", "$$\sigma = \frac{F}{A}$$") — there's no
// typesetting engine here, so unconverted LaTeX would otherwise show up as
// literal backslash commands and dollar signs. Only common constructs are
// handled; this never claims to be a full LaTeX parser.
const GREEK_COMMANDS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", zeta: "ζ", eta: "η",
  theta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ",
  pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Delta: "Δ", Sigma: "Σ", Omega: "Ω", Pi: "Π", Phi: "Φ", Psi: "Ψ", Theta: "Θ", Lambda: "Λ", Gamma: "Γ",
};

function normalizeMathNotation(text: string): string {
  let out = text;
  for (let pass = 0; pass < 3; pass++) {
    out = out.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)");
  }
  out = out
    .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\\sqrt/g, "√")
    .replace(/\\cdot/g, "·")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\le\b/g, "≤")
    .replace(/\\ge\b/g, "≥")
    .replace(/\\neq\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\pm\b/g, "±")
    .replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\([a-zA-Z]+)/g, (m, word) => GREEK_COMMANDS[word] ?? word)
    // unwrap simple ^{...} / _{...} superscript/subscript braces
    .replace(/([\^_])\{([^{}]*)\}/g, "$1$2")
    // block math: always safe to unwrap, two consecutive $$ pairs never
    // collide with currency the way single $ amounts can
    .replace(/\$\$([\s\S]*?)\$\$/g, (m, inner) => inner.trim())
    .replace(/\\\[([\s\S]*?)\\\]/g, (m, inner) => inner.trim())
    .replace(/\\\(([\s\S]*?)\\\)/g, (m, inner) => inner.trim());

  // Inline $...$ is ambiguous with currency ("$100 and $50") — only unwrap
  // when the content actually looks like math (has ^, _, =, or is a short
  // bare variable token), otherwise leave the dollar signs alone.
  out = out.replace(/\$([^$\n]+?)\$/g, (m, inner) => {
    const looksLikeMath = /[\^_=]/.test(inner) || /^[A-Za-z]\w{0,3}$/.test(inner.trim());
    return looksLikeMath ? inner.trim() : m;
  });

  return out;
}

const HEADING_RE = /^(#{1,3})\s+(.*)$/;
const UL_RE = /^[-*]\s+(.*)$/;
const OL_RE = /^\d+\.\s+(.*)$/;
const TABLE_ROW_RE = /^\|(.*)\|$/;
const TABLE_SEPARATOR_RE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;

type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseBlocks(text: string): Block[] {
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    const heading = line.match(HEADING_RE);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      i++;
      continue;
    }

    if (TABLE_ROW_RE.test(line) && i + 1 < lines.length && TABLE_SEPARATOR_RE.test(lines[i + 1])) {
      const header = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && TABLE_ROW_RE.test(lines[i])) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", header, rows });
      continue;
    }

    if (UL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length && UL_RE.test(lines[i])) {
        items.push(lines[i].match(UL_RE)![1]);
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (OL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length && OL_RE.test(lines[i])) {
        items.push(lines[i].match(OL_RE)![1]);
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !HEADING_RE.test(lines[i]) &&
      !UL_RE.test(lines[i]) &&
      !OL_RE.test(lines[i]) &&
      !(TABLE_ROW_RE.test(lines[i]) && i + 1 < lines.length && TABLE_SEPARATOR_RE.test(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: "paragraph", text: paraLines.join("\n") });
  }

  return blocks;
}

const HEADING_CLASSES: Record<1 | 2 | 3, string> = {
  1: "text-base font-semibold",
  2: "text-[0.95em] font-semibold",
  3: "text-[0.9em] font-medium",
};

function TextBlocks({ text, keyPrefix }: { text: string; keyPrefix: string }) {
  const blocks = parseBlocks(normalizeMathNotation(text));
  return (
    <>
      {blocks.map((block, bi) => {
        const key = `${keyPrefix}-b${bi}`;
        if (block.type === "heading") {
          return (
            <p key={key} className={`${HEADING_CLASSES[block.level]} mt-2 mb-1 first:mt-0`}>
              {renderInline(block.text, key)}
            </p>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={key} className="my-1 list-disc space-y-0.5 pl-5">
              {block.items.map((item, ii) => (
                <li key={`${key}-${ii}`}>{renderInline(item, `${key}-${ii}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={key} className="my-1 list-decimal space-y-0.5 pl-5">
              {block.items.map((item, ii) => (
                <li key={`${key}-${ii}`}>{renderInline(item, `${key}-${ii}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "table") {
          return (
            <div key={key} className="my-1.5 overflow-x-auto">
              <table className="w-full border-collapse text-[0.9em]">
                <thead>
                  <tr>
                    {block.header.map((cell, ci) => (
                      <th key={`${key}-h${ci}`} className="border-b border-card-border px-2 py-1 text-left font-medium">
                        {renderInline(cell, `${key}-h${ci}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={`${key}-r${ri}`}>
                      {row.map((cell, ci) => (
                        <td key={`${key}-r${ri}-${ci}`} className="border-b border-card-border/50 px-2 py-1">
                          {renderInline(cell, `${key}-r${ri}-${ci}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={key} className="whitespace-pre-wrap">
            {renderInline(block.text, key)}
          </p>
        );
      })}
    </>
  );
}

export default function MessageContent({ text }: { text: string }) {
  if (!text) return null;
  const segments = splitCodeBlocks(text);
  return (
    <>
      {segments.map((seg, i) =>
        seg.type === "code" ? <CodeBlock key={i} lang={seg.lang} content={seg.content} /> : <TextBlocks key={i} text={seg.content} keyPrefix={`t${i}`} />,
      )}
    </>
  );
}
