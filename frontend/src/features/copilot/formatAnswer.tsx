import type { ReactNode } from "react";

// R-COP-16: paragraphs, bulleted and numbered lists, and bold. Everything else shows as the characters typed:
// the text only ever becomes React text nodes, so HTML, links and images can't load or be clicked.

type Block = { kind: "p" | "ul" | "ol"; lines: string[] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

function kindOf(line: string): Block["kind"] {
  if (BULLET.test(line)) return "ul";
  if (NUMBERED.test(line)) return "ol";
  return "p";
}

function blocks(text: string): Block[] {
  const result: Block[] = [];
  let open = false; // a blank line closes the block above it
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      open = false;
      continue;
    }
    const kind = kindOf(line);
    if (!open || result[result.length - 1].kind !== kind) result.push({ kind, lines: [] });
    open = true;
    result[result.length - 1].lines.push(kind === "p" ? line : line.replace(kind === "ul" ? BULLET : NUMBERED, "$1"));
  }
  return result;
}

/** **bold** becomes <strong>; any other character stays as it is. */
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
}

function paragraph(lines: string[]): ReactNode[] {
  return lines.flatMap((line, index) => (index ? [<br key={`br${index}`} />, ...inline(line)] : inline(line)));
}

export function formatAnswer(text: string): ReactNode[] {
  return blocks(text).map((block, index) => {
    if (block.kind === "p") return <p key={index}>{paragraph(block.lines)}</p>;
    const items = block.lines.map((line, n) => <li key={n}>{inline(line)}</li>);
    return block.kind === "ul" ? <ul key={index}>{items}</ul> : <ol key={index}>{items}</ol>;
  });
}
