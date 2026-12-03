"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ListBulletIcon, NumberedListIcon } from "@heroicons/react/24/outline";
import { parseRichText, richTextToPlain, sanitizeRichText, toHtml } from "@/lib/richText";
import { FieldLabel, FieldMessage } from "./Field";

const TOOLS = [
  { command: "bold", label: "Bold", face: <span className="font-bold">B</span> },
  { command: "italic", label: "Italic", face: <span className="font-serif italic">I</span> },
  { command: "underline", label: "Underline", face: <span className="underline">U</span> },
  { command: "insertUnorderedList", label: "Bullet list", face: <ListBulletIcon className="h-5 w-5" /> },
  { command: "insertOrderedList", label: "Numbered list", face: <NumberedListIcon className="h-5 w-5" /> },
];

/**
 * Small formatted-text box limited to what the report slides can show (lib/richText.ts).
 * Uncontrolled: `defaultValue` is read on mount, so give it a `key` to load different text.
 */
export default function RichTextEditor({
  id,
  label,
  hint,
  defaultValue,
  onChange,
  suggestedLength,
}: {
  id: string;
  label: string;
  hint?: string;
  defaultValue: string;
  onChange: (html: string) => void;
  /** Characters that fit comfortably; past it the hint says it will run on. */
  suggestedLength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [length, setLength] = useState(0);
  const [empty, setEmpty] = useState(true);

  const measure = (html: string) => {
    const plain = richTextToPlain(html);
    setLength(plain.length);
    setEmpty(!plain);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const html = sanitizeRichText(defaultValue);
    el.innerHTML = html || "<p><br></p>";
    measure(html);
    // New lines become paragraphs, formatting becomes plain tags.
    document.execCommand("defaultParagraphSeparator", false, "p");
    const onSelection = () => {
      if (!el.contains(document.getSelection()?.anchorNode ?? null)) return;
      setActive(Object.fromEntries(TOOLS.map((t) => [t.command, document.queryCommandState(t.command)])));
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => {
    const html = sanitizeRichText(ref.current?.innerHTML);
    measure(html);
    onChange(html);
  };

  const run = (command: string) => {
    ref.current?.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command);
    setActive((prev) => ({ ...prev, [command]: document.queryCommandState(command) }));
    emit();
  };

  const paste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    const rich = e.clipboardData.getData("text/html");
    const blocks = parseRichText(rich || text.replace(/</g, "&lt;"));
    // One plain line goes in as text so it joins the paragraph being typed.
    if (blocks.length === 1 && blocks[0].type === "p") document.execCommand("insertText", false, blocks[0].runs.map((r) => r.text).join(""));
    else if (blocks.length) document.execCommand("insertHTML", false, toHtml(blocks));
    emit();
  };

  const over = !!suggestedLength && length > suggestedLength;
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="overflow-hidden rounded-lg border border-neutral-300 bg-white focus-within:border-accent-500 focus-within:ring-2 focus-within:ring-accent-400">
        <div role="toolbar" aria-label={`${label} formatting`} className="flex gap-1 border-b border-neutral-200 bg-neutral-50 p-1">
          {TOOLS.map((t) => (
            <button
              key={t.command}
              type="button"
              aria-label={t.label}
              title={t.label}
              aria-pressed={!!active[t.command]}
              // Keeps the text selected while the button is pressed.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(t.command)}
              className={clsx(
                "flex h-11 w-11 items-center justify-center rounded-md text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 md:h-8 md:w-8",
                active[t.command] ? "bg-accent-100 text-accent-800" : "text-neutral-600 hover:bg-neutral-200",
              )}
            >
              {t.face}
            </button>
          ))}
        </div>
        <div className="relative">
          {empty && <p className="pointer-events-none absolute left-3 top-2 text-sm text-neutral-400">Write here…</p>}
          <div
            id={id}
            ref={ref}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={label}
            onInput={emit}
            onPaste={paste}
            onDrop={(e) => e.preventDefault()}
            className="min-h-32 max-h-96 overflow-y-auto px-3 py-2 text-sm text-neutral-900 focus:outline-none [&_li]:mb-1 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-6"
          />
        </div>
      </div>
      {over ? <p className="mt-1 text-xs text-warning-700">This is long, so the text will be smaller or continue on another slide.</p> : <FieldMessage hint={hint} />}
    </div>
  );
}
