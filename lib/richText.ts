// A deliberately small rich-text format: paragraphs and lists with bold, italic and
// underline. Text is stored as HTML, but only ever HTML that `toHtml` wrote, so it is safe to
// render and maps one-to-one onto PowerPoint runs. Works on the server and in the browser.

export type Run = { text: string; b?: boolean; i?: boolean; u?: boolean };
export type Block = { type: "p" | "ul" | "ol"; runs: Run[] };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

const encode = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const MARK: Record<string, "b" | "i" | "u"> = { b: "b", strong: "b", i: "i", em: "i", u: "u" };
const BREAKS = new Set(["p", "div", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "tr", "blockquote", "section"]);
const SKIP = new Set(["script", "style", "head", "title", "template"]);

/** True for text saved by the editor; older reports hold plain text with line breaks. */
export const isRichText = (value: string) => /^<(p|ul|ol)>/.test(value);

/** Any HTML (or plain text) to blocks. Unknown tags and all attributes are dropped. */
export function parseRichText(value: string | null | undefined): Block[] {
  if (!value?.trim()) return [];
  if (!/<[a-z!/]/i.test(value)) return value.split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((text) => ({ type: "p", runs: [{ text }] }));

  const blocks: Block[] = [];
  const marks = { b: 0, i: 0, u: 0 };
  const lists: ("ul" | "ol")[] = [];
  let skip: string | null = null;
  let current: Block | null = null;
  let inItem = 0;

  const flush = () => {
    if (current) {
      const runs = tidy(current.runs);
      if (runs.length) blocks.push({ type: current.type, runs });
    }
    current = null;
  };

  const tokens = value.replace(/<!--[\s\S]*?-->/g, "").match(/<\/?[a-z][^>]*>|[^<]+|</gi) ?? [];
  for (const token of tokens) {
    const tag = /^<(\/?)([a-z][a-z0-9]*)/i.exec(token);
    if (tag) {
      const closing = !!tag[1];
      const name = tag[2].toLowerCase();
      if (skip) {
        if (closing && name === skip) skip = null;
        continue;
      }
      if (SKIP.has(name)) {
        if (!closing) skip = name;
        continue;
      }
      const mark = MARK[name];
      if (mark) marks[mark] = Math.max(0, marks[mark] + (closing ? -1 : 1));
      if (!BREAKS.has(name)) continue;
      flush();
      if (name === "ul" || name === "ol") {
        if (closing) lists.pop();
        else lists.push(name);
      }
      if (name === "li") inItem = Math.max(0, inItem + (closing ? -1 : 1));
      continue;
    }
    if (skip) continue;
    const text = decode(token).replace(/[\s ]+/g, " ");
    if (!current) {
      if (!text.trim()) continue;
      current = { type: inItem && lists.length ? lists[lists.length - 1] : "p", runs: [] };
    }
    (current as Block).runs.push({ text, b: marks.b > 0, i: marks.i > 0, u: marks.u > 0 });
  }
  flush();
  return blocks;
}

function tidy(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    const text = last?.text.endsWith(" ") || !last ? r.text.replace(/^ /, "") : r.text;
    if (!text) continue;
    if (last && last.b === r.b && last.i === r.i && last.u === r.u) last.text += text;
    else out.push({ ...r, text });
  }
  if (out.length) out[out.length - 1].text = out[out.length - 1].text.replace(/ $/, "");
  return out.filter((r) => r.text);
}

export function toHtml(blocks: Block[]): string {
  let html = "";
  let open: "ul" | "ol" | null = null;
  for (const block of blocks) {
    const list = block.type === "p" ? null : block.type;
    if (open && open !== list) html += `</${open}>`;
    if (list && open !== list) html += `<${list}>`;
    open = list;
    const inner = block.runs
      .map((r) => {
        let t = encode(r.text);
        if (r.u) t = `<u>${t}</u>`;
        if (r.i) t = `<i>${t}</i>`;
        if (r.b) t = `<b>${t}</b>`;
        return t;
      })
      .join("");
    html += list ? `<li>${inner}</li>` : `<p>${inner}</p>`;
  }
  return open ? `${html}</${open}>` : html;
}

export const sanitizeRichText = (value: string | null | undefined) => toHtml(parseRichText(value));

export const richTextToPlain = (value: string | null | undefined) =>
  parseRichText(value)
    .map((b) => b.runs.map((r) => r.text).join(""))
    .join("\n");
