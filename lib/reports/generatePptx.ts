import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { formatMoney } from "@/lib/formatMoney";
import { parseRichText, type Block as TextBlock } from "@/lib/richText";
import { DAVIDS_ARMY_LOGO_BASE64 } from "./davidsArmyLogoBase64";
import { splitIncome, type MoneyItem } from "./income";
import type { MonthlyReportData } from "./monthly";

// The monthly report as presented to the church. Every slide earns its place: sections with
// nothing to say are left out, long text continues on another slide instead of overflowing.

const INK = "26301F";
const MUTED = "6B6F64";
const RULE = "D9DCD3";
const GREEN = "3F6B34";
const GREEN_SOFT = "B7CBB0";
const GOLD = "C79A4B";
const PAPER = "F5F5F2";
const HEAD = "Georgia";
const BODY = "Calibri";

const W = 13.333;
const LEFT = 0.75;
const CONTENT_W = W - LEFT * 2;
const TOP = 1.55;
const BOTTOM = 6.75;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export type MonthlyReportInput = {
  baseLabel: string;
  baseName: string;
  month: number;
  year: number;
  auto: MonthlyReportData;
  openingBalance: number;
  /** Full income; incomeItems are the part of it that isn't offerings. */
  income: number;
  incomeItems: MoneyItem[];
  expenseItems: { description: string; amount: number }[];
  theme: string;
  sundayTeaching: string;
  victories: string[];
  challenges: string[];
  plans: string[];
  updateOnTeens: string;
};

/** Numbered items carry their number, so a list that continues on the next slide keeps counting. */
type Block = TextBlock & { n?: number };
const numbered = (blocks: TextBlock[]): Block[] => {
  let n = 0;
  return blocks.map((b) => {
    n = b.type === "ol" ? n + 1 : 0;
    return n ? { ...b, n } : b;
  });
};

// --- Text fitting -----------------------------------------------------------------------

const lineHeight = (size: number) => (size * 1.22) / 72;
const blockGap = (size: number) => (size * 0.55) / 72;

function blockHeight(block: Block, width: number, size: number) {
  const usable = width - (block.type === "p" ? 0 : 0.3);
  // Calibri averages about 0.45 of its point size per character; 0.47 errs on the safe side.
  const perLine = Math.max(10, Math.floor((usable * 72) / (size * 0.47)));
  const chars = block.runs.reduce((n, r) => n + r.text.length, 0);
  return Math.max(1, Math.ceil(chars / perLine)) * lineHeight(size) + blockGap(size);
}

const textHeight = (blocks: Block[], width: number, size: number) => blocks.reduce((h, b) => h + blockHeight(b, width, size), 0);

/** Cuts one block in two at a word boundary, keeping the formatting. */
function splitBlock(block: Block, maxChars: number): [Block, Block] {
  const head: Block = { type: block.type, n: block.n, runs: [] };
  const tail: Block = { type: "p", runs: [] };
  let left = maxChars;
  for (const run of block.runs) {
    if (left <= 0) tail.runs.push(run);
    else if (run.text.length <= left) {
      head.runs.push(run);
      left -= run.text.length;
    } else {
      const space = run.text.lastIndexOf(" ", left);
      const at = space > 0 ? space : head.runs.length ? 0 : left;
      if (at) head.runs.push({ ...run, text: run.text.slice(0, at) });
      tail.runs.push({ ...run, text: run.text.slice(at).trimStart() });
      left = 0;
    }
  }
  return [head, tail];
}

/** Takes as many blocks as fit; returns them and what's left for the next slide. */
function takeFitting(blocks: Block[], width: number, height: number, size: number): [Block[], Block[]] {
  const taken: Block[] = [];
  let used = 0;
  for (let i = 0; i < blocks.length; i++) {
    const h = blockHeight(blocks[i], width, size);
    if (used + h <= height) {
      taken.push(blocks[i]);
      used += h;
      continue;
    }
    if (taken.length) return [taken, blocks.slice(i)];
    // A single paragraph taller than the slide.
    const lines = Math.max(1, Math.floor((height - blockGap(size)) / lineHeight(size)));
    const perLine = Math.floor((width * 72) / (size * 0.47));
    const [head, tail] = splitBlock(blocks[i], lines * perLine - perLine);
    return [[head], tail.runs.length ? [tail, ...blocks.slice(i + 1)] : blocks.slice(i + 1)];
  }
  return [taken, []];
}

const bestSize = (sizes: number[], fits: (size: number) => boolean) => sizes.find(fits) ?? sizes[sizes.length - 1];

function toRuns(blocks: Block[], size: number): PptxGenJS.TextProps[] {
  return blocks.flatMap((block, i) => {
    const last = i === blocks.length - 1;
    return block.runs.map((run, j): PptxGenJS.TextProps => ({
      text: run.text,
      options: {
        bold: run.b,
        italic: run.i,
        ...(run.u ? { underline: { style: "sng" as const } } : {}),
        // pptxgenjs starts a new paragraph at every run with a bullet, so paragraph settings
        // go on the first run only.
        ...(j > 0 ? {} : { paraSpaceAfter: size * 0.55 }),
        ...(j > 0 ? {} : block.type === "ul" ? { bullet: { indent: 16 } } : block.type === "ol" ? { bullet: { type: "number" as const, indent: 20, numberStartAt: block.n ?? 1 } } : {}),
        ...(j === block.runs.length - 1 && !last ? { breakLine: true } : {}),
      },
    }));
  });
}

const plainBlocks = (items: string[]): Block[] => items.map((text) => ({ type: "ul", runs: [{ text }] }));

// --- Charts -----------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };

/** A hairline, as a thin box: some previewers misplace line shapes. */
function rule(slide: PptxGenJS.Slide, x: number, y: number, w: number, color: string) {
  slide.addShape("rect", { x, y, w, h: 0.02, fill: { color } });
}

/**
 * One quiet bar chart: values on the bars, no axis or gridlines. Drawn as shapes rather than a
 * PowerPoint chart object, which iPhone and Mac previews (WhatsApp, Mail) show as a blank.
 */
function barChart(slide: PptxGenJS.Slide, bars: { label: string; value: number; color: string }[], box: Box, format: (n: number) => string = String) {
  if (!bars.length) return;
  const max = Math.max(0, ...bars.map((b) => b.value));
  const min = Math.min(0, ...bars.map((b) => b.value));
  const VALUE_H = 0.35;
  const LABEL_H = 0.4;
  const plotTop = box.y + VALUE_H;
  // A negative bar needs room for its value below it too.
  const plotH = box.h - VALUE_H - LABEL_H - (min < 0 ? VALUE_H : 0);
  const scale = plotH / (max - min || 1);
  const zero = plotTop + max * scale;
  const slot = box.w / bars.length;
  const barW = Math.min(slot * 0.58, 1.0);
  const big = bars.length <= 5 ? 15 : 13;
  bars.forEach((bar, i) => {
    const x = box.x + slot * i;
    const h = Math.abs(bar.value) * scale;
    if (h > 0.01) slide.addShape("rect", { x: x + (slot - barW) / 2, y: bar.value >= 0 ? zero - h : zero, w: barW, h, fill: { color: bar.color }});
    slide.addText(format(bar.value), { x: x - 0.1, y: bar.value >= 0 ? zero - h - VALUE_H : zero + h, w: slot + 0.2, h: VALUE_H, margin: 0, align: "center", valign: "middle", fontFace: BODY, fontSize: big, bold: true, color: INK });
    slide.addText(bar.label, { x, y: box.y + box.h - LABEL_H, w: slot, h: LABEL_H, margin: 0, align: "center", valign: "middle", fontFace: BODY, fontSize: big - 1, color: MUTED });
  });
  rule(slide, box.x, zero, box.w, MUTED);
}

/** Short money for bar labels: the table beside the chart has the exact figures. */
function shortMoney(n: number) {
  const abs = Math.abs(n);
  const text = abs >= 1_000_000 ? `${+(abs / 1_000_000).toFixed(2)}m` : abs >= 1_000 ? `${+(abs / 1_000).toFixed(1)}k` : String(Math.round(abs));
  return `${n < 0 ? "-" : ""}₦${text}`;
}

const dayMonth = (date: string, long = false) => {
  const d = new Date(date);
  const name = MONTHS[d.getUTCMonth()];
  return `${d.getUTCDate()} ${long ? name : name.slice(0, 3)}`;
};
const people = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// --- Report -----------------------------------------------------------------------------

export function buildMonthlyReportPptx(data: MonthlyReportInput): PptxGenJS {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "DA_WIDE", width: W, height: 7.5 });
  pptx.layout = "DA_WIDE";
  pptx.author = "David's Army";
  pptx.company = "David's Army";
  const period = `${MONTHS[data.month - 1]} ${data.year}`;
  pptx.title = `${data.baseLabel} monthly report, ${period}`;
  pptx.theme = { headFontFace: HEAD, bodyFontFace: BODY };

  const contentSlide = (title: string) => {
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addText(title, { x: LEFT, y: 0.5, w: 9.6, h: 0.7, margin: 0, fontFace: HEAD, fontSize: 30, color: GREEN, valign: "middle" });
    slide.addImage({ data: DAVIDS_ARMY_LOGO_BASE64, x: W - LEFT - 1.24, y: 0.42, w: 1.24, h: 0.8, altText: "David's Army" });
    rule(slide, LEFT, 1.32, CONTENT_W, RULE);
    slide.addText(`${data.baseLabel}, ${period}`, { x: LEFT, y: 6.95, w: 8, h: 0.3, margin: 0, fontFace: BODY, fontSize: 11, color: MUTED });
    slide.slideNumber = { x: W - LEFT - 0.5, y: 6.95, w: 0.5, h: 0.3, align: "right", fontFace: BODY, fontSize: 11, color: MUTED };
    return slide;
  };
  const label = (slide: PptxGenJS.Slide, text: string, x: number, y: number, w: number) =>
    slide.addText(text, { x, y, w, h: 0.35, margin: 0, fontFace: BODY, fontSize: 14, bold: true, color: MUTED, valign: "middle" });
  const body = (slide: PptxGenJS.Slide, runs: PptxGenJS.TextProps[], box: Box, size: number) =>
    slide.addText(runs, { ...box, margin: 0, fontFace: BODY, fontSize: size, color: INK, valign: "top" });

  // 1. Cover
  const cover = pptx.addSlide();
  cover.background = { color: PAPER };
  cover.addImage({ data: DAVIDS_ARMY_LOGO_BASE64, x: LEFT, y: 0.8, w: 4.03, h: 2.6, altText: "David's Army" });
  cover.addText("Monthly Report", { x: LEFT, y: 4.0, w: CONTENT_W, h: 0.95, margin: 0, fontFace: HEAD, fontSize: 50, color: GREEN });
  cover.addText(period, { x: LEFT, y: 4.95, w: CONTENT_W, h: 0.6, margin: 0, fontFace: BODY, fontSize: 26, color: INK });
  cover.addText(data.baseLabel, { x: LEFT, y: 5.6, w: CONTENT_W, h: 0.5, margin: 0, fontFace: BODY, fontSize: 18, color: MUTED });
  cover.addShape("rect", { x: 0, y: 7.3, w: W, h: 0.2, fill: { color: GREEN } });

  // 2. Executive Summary
  const attendance = data.auto.attendance ?? { sundays: [], average: null, trend: [] };
  const exec = contentSlide("Executive Summary");
  let y = TOP;
  if (data.theme) {
    label(exec, "Theme for the month", LEFT, y, 6);
    const size = data.theme.length > 90 ? 18 : 22;
    exec.addText(data.theme, { x: LEFT, y: y + 0.35, w: CONTENT_W, h: 0.7, margin: 0, fontFace: HEAD, fontSize: size, italic: true, color: INK, valign: "top", fit: "shrink" });
    y += 1.25;
  }

  const recorded = attendance.trend.filter((t) => t.average !== null) as { month: number; year: number; average: number }[];
  const previous = attendance.trend[attendance.trend.length - 2];
  const current = attendance.average;
  label(exec, "Average Sunday attendance", LEFT, y, 4.2);
  exec.addText(current === null ? "Not recorded" : String(current), {
    x: LEFT, y: y + 0.35, w: 4.2, h: current === null ? 0.6 : 1.0, margin: 0, fontFace: BODY, fontSize: current === null ? 24 : 64, bold: current !== null, color: GREEN, valign: "middle",
  });
  let fy = y + (current === null ? 1.05 : 1.4);
  if (current !== null && previous && previous.average !== null) {
    const diff = current - previous.average;
    const month = MONTHS[previous.month - 1];
    exec.addText(diff === 0 ? `Same as ${month} (${previous.average})` : `${Math.abs(diff)} ${diff > 0 ? "more" : "fewer"} than ${month} (${previous.average})`, {
      x: LEFT, y: fy, w: 4.2, h: 0.35, margin: 0, fontFace: BODY, fontSize: 15, color: INK,
    });
    fy += 0.4;
  }
  fy = Math.max(fy + 0.15, y + 1.75);
  const facts: [string, number][] = [
    ["Members", data.auto.membership],
    ["New converts", data.auto.newConverts.count],
    ["First timers", data.auto.firstTimers ?? 0],
  ];
  facts.forEach(([name, value], i) => {
    const rowY = fy + i * 0.48;
    rule(exec, LEFT, rowY, 4.2, RULE);
    exec.addText(name, { x: LEFT, y: rowY + 0.05, w: 2.8, h: 0.4, margin: 0, fontFace: BODY, fontSize: 16, color: INK, valign: "middle" });
    exec.addText(String(value), { x: LEFT + 2.8, y: rowY + 0.05, w: 1.4, h: 0.4, margin: 0, align: "right", fontFace: BODY, fontSize: 18, bold: true, color: INK, valign: "middle" });
  });

  const chartX = 5.75;
  const chartW = W - LEFT - chartX;
  if (current !== null) {
    const monthly = recorded.length >= 2;
    label(exec, monthly ? "Average Sunday attendance by month" : "Attendance by Sunday", chartX, y, chartW);
    const bars = monthly
      ? recorded.map((t) => ({ label: MONTHS[t.month - 1].slice(0, 3), value: t.average, color: t.month === data.month ? GREEN : GREEN_SOFT }))
      : attendance.sundays.map((d) => ({ label: dayMonth(d.date), value: d.count, color: GREEN }));
    barChart(exec, bars, { x: chartX, y: y + 0.4, w: chartW, h: BOTTOM - y - 0.95 });
    const best = attendance.sundays.reduce((a, b) => (b.count > a.count ? b : a));
    if (attendance.sundays.length > 1) {
      exec.addText(`Highest attendance: ${best.count} on ${dayMonth(best.date, true)}. Figures are from ${people(attendance.sundays.length, "Sunday", "Sundays")}.`, {
        x: chartX, y: BOTTOM - 0.45, w: chartW, h: 0.35, margin: 0, fontFace: BODY, fontSize: 14, color: MUTED,
      });
    }
  }

  // 3. Sunday Service
  let teaching = numbered(parseRichText(data.sundayTeaching));
  const hadTeaching = teaching.length > 0;
  if (teaching.length || attendance.sundays.length) {
    const hasChart = attendance.sundays.length > 0;
    const textW = hasChart ? 6.4 : CONTENT_W;
    const height = BOTTOM - TOP - 0.45;
    const size = bestSize([20, 18, 16, 15, 14, 13], (s) => textHeight(teaching, textW, s) <= height);
    const slide = contentSlide("Sunday Service");
    if (teaching.length) {
      label(slide, "What we taught", LEFT, TOP, textW);
      const [fits, rest] = takeFitting(teaching, textW, height, size);
      body(slide, toRuns(fits, size), { x: LEFT, y: TOP + 0.45, w: textW, h: height }, size);
      teaching = rest;
    }
    if (hasChart) {
      const x = hadTeaching ? 7.75 : LEFT;
      const w = W - LEFT - x;
      label(slide, "Attendance by Sunday", x, TOP, w);
      barChart(slide, attendance.sundays.map((d) => ({ label: dayMonth(d.date), value: d.count, color: GREEN })), { x, y: TOP + 0.4, w, h: height });
    }
    while (teaching.length) {
      const more = contentSlide("Sunday Service (continued)");
      const [fits, rest] = takeFitting(teaching, CONTENT_W, BOTTOM - TOP, size);
      body(more, toRuns(fits, size), { x: LEFT, y: TOP, w: CONTENT_W, h: BOTTOM - TOP }, size);
      teaching = rest;
    }
  }

  // 4. Financial Summary
  const expenses = data.expenseItems.reduce((sum, e) => sum + e.amount, 0);
  const closing = data.openingBalance + data.income - expenses;
  const cell = (text: string, options: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({ text, options: { border: [{ type: "none" }, { type: "none" }, { type: "solid", color: RULE, pt: 0.75 }, { type: "none" }], ...options } });
  const row = (name: string, amount: number, options: PptxGenJS.TableCellProps = {}): PptxGenJS.TableRow => [cell(name, options), cell(formatMoney(amount), { ...options, align: "right" })];
  const strong = { bold: true, color: INK };
  // With other income the offerings get their own line too, so the lines add up to the total.
  const { offerings } = splitIncome(data.income, data.incomeItems, data.income);
  const incomeLines = data.incomeItems.length ? [...(offerings ? [{ description: "Offerings", amount: offerings }] : []), ...data.incomeItems] : [];
  const incomeRows = incomeLines.map((e) => row(e.description, e.amount, { color: MUTED }));
  const expenseRows = data.expenseItems.map((e) => row(e.description, e.amount, { color: MUTED }));
  // Short lists sit inside the summary; when they don't both fit, the longer one gets its own slide.
  const ROOM = 8;
  const bothFit = incomeRows.length + expenseRows.length <= ROOM;
  const expensesInline = expenseRows.length <= ROOM && (bothFit || expenseRows.length < incomeRows.length);
  const incomeInline = incomeRows.length <= ROOM && (bothFit || !expensesInline);
  const rows: PptxGenJS.TableRow[] = [
    row("Opening balance", data.openingBalance, strong),
    ...(incomeInline ? incomeRows : []),
    row(incomeRows.length ? "Total income" : "Income", data.income, strong),
    ...(expensesInline ? expenseRows : []),
    row("Total expenses", expenses, strong),
    row("Closing balance", closing, { bold: true, color: "FFFFFF", fill: { color: GREEN } }),
  ];
  const table = (slide: PptxGenJS.Slide, tableRows: PptxGenJS.TableRow[], x: number, w: number, fontSize: number, rowH: number) =>
    slide.addTable(tableRows, { x, y: TOP + 0.05, w, colW: [w - 2.1, 2.1], rowH, fontFace: BODY, fontSize, valign: "middle", margin: [0, 0.1, 0, 0.1] });
  const money = [
    { label: "Opening", value: data.openingBalance, color: GREEN_SOFT },
    { label: "Income", value: data.income, color: GREEN },
    { label: "Expenses", value: expenses, color: GOLD },
    { label: "Closing", value: closing, color: GREEN },
  ];
  const showMoney = money.some((m) => m.value !== 0);
  const finance = contentSlide("Financial Summary");
  table(finance, rows, LEFT, showMoney ? 6.4 : CONTENT_W, rows.length > 9 ? 15 : 18, Math.min(0.62, (BOTTOM - TOP - 0.1) / rows.length));
  if (showMoney) {
    label(finance, "Money for the month", 7.75, TOP, 4.8);
    barChart(finance, money, { x: 7.75, y: TOP + 0.4, w: W - LEFT - 7.75, h: BOTTOM - TOP - 0.4 }, shortMoney);
  }
  const itemSlides = (title: string, itemRows: PptxGenJS.TableRow[]) => {
    const COLUMN = 12;
    for (let start = 0; start < itemRows.length; start += COLUMN * 2) {
      const slide = contentSlide(start ? `${title} (continued)` : title);
      const part = itemRows.slice(start, start + COLUMN * 2);
      const half = part.length > 6 ? Math.ceil(part.length / 2) : part.length;
      table(slide, part.slice(0, half), LEFT, 5.7, 15, 0.42);
      if (part.length > half) table(slide, part.slice(half), LEFT + 6.1, 5.7, 15, 0.42);
    }
  };
  if (!incomeInline) itemSlides("Income", incomeRows);
  if (!expensesInline) itemSlides("Expenses", expenseRows);

  // 5. Victories, Challenges, Plans + Update on Teens
  let lists = [
    { title: "Victories", blocks: plainBlocks(data.victories) },
    { title: "Challenges", blocks: plainBlocks(data.challenges) },
    { title: "Plans", blocks: plainBlocks(data.plans) },
  ].filter((l) => l.blocks.length);
  let update = numbered(parseRichText(data.updateOnTeens));
  let freeY: number | null = null;
  let current5: PptxGenJS.Slide | null = null;

  if (lists.length) {
    const title = `${lists.map((l) => l.title).join(", ").replace(/, ([^,]*)$/, " and $1")}`;
    const gap = 0.45;
    const full = BOTTOM - TOP - 0.5;
    const width = (n: number) => (CONTENT_W - gap * (n - 1)) / n;
    const size = bestSize([20, 18, 17, 16, 15, 14, 13], (s) => lists.every((l) => textHeight(l.blocks, width(lists.length), s) <= full));
    const titles = lists.length;
    let first = true;
    while (lists.length) {
      const slide = contentSlide(first ? title : `${title} (continued)`);
      const colW = width(lists.length);
      let tallest = 0;
      lists = lists
        .map((l, i) => {
          const x = LEFT + i * (colW + gap);
          const [fits, rest] = takeFitting(l.blocks, colW, full, size);
          // With a single list the slide's own title already says it.
          if (titles > 1) slide.addText(l.title, { x, y: TOP, w: colW, h: 0.4, margin: 0, fontFace: HEAD, fontSize: 18, color: GREEN, valign: "middle" });
          body(slide, toRuns(fits, size), { x, y: TOP + (titles > 1 ? 0.5 : 0), w: colW, h: full }, size);
          tallest = Math.max(tallest, textHeight(fits, colW, size));
          return { ...l, blocks: rest };
        })
        // Whatever is left gets the full width of the next slide.
        .filter((l) => l.blocks.length);
      freeY = TOP + 0.5 + tallest + 0.25;
      current5 = slide;
      first = false;
    }
  }
  if (update.length) {
    // Share the slide when the whole update fits under the lists, else give it its own.
    const room = freeY === null ? 0 : BOTTOM - freeY - 0.5;
    const shared = current5 && room > 0 && [18, 17, 16, 15, 14].find((s) => textHeight(update, CONTENT_W, s) <= room);
    if (current5 && shared && freeY !== null) {
      rule(current5, LEFT, freeY, CONTENT_W, RULE);
      current5.addText("Update on Teens", { x: LEFT, y: freeY + 0.1, w: CONTENT_W, h: 0.4, margin: 0, fontFace: HEAD, fontSize: 18, color: GREEN, valign: "middle" });
      body(current5, toRuns(update, shared), { x: LEFT, y: freeY + 0.55, w: CONTENT_W, h: room }, shared);
    } else {
      const size = bestSize([20, 18, 16, 15], (s) => textHeight(update, CONTENT_W, s) <= BOTTOM - TOP);
      let first = true;
      while (update.length) {
        const slide = contentSlide(first ? "Update on Teens" : "Update on Teens (continued)");
        const [fits, rest] = takeFitting(update, CONTENT_W, BOTTOM - TOP, size);
        body(slide, toRuns(fits, size), { x: LEFT, y: TOP, w: CONTENT_W, h: BOTTOM - TOP }, size);
        update = rest;
        first = false;
      }
    }
  }

  return pptx;
}

/**
 * Writes the file. pptxgenjs repeats <a:pPr> before every run of a mixed-format paragraph, which
 * the format doesn't allow (PowerPoint can ask to "repair" the file), so the repeats are removed.
 */
export async function writePptx(pptx: PptxGenJS): Promise<Buffer> {
  const zip = await JSZip.loadAsync((await pptx.write({ outputType: "nodebuffer" })) as Buffer);
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    const xml = await zip.file(name)!.async("string");
    zip.file(name, xml.replace(/<\/a:r><a:pPr\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/a:pPr>)/g, "</a:r>"));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
