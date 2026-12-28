import type { LabResult, ParsedRange, Status } from "./types";

/**
 * One number grammar for values and ranges: plain digits with an optional decimal part, or digits with
 * three-digit thousands groups ("4,000", "11,000.5"). A decimal comma ("4,2") is not a number here.
 */
export const NUMBER_SRC = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?";
const NUM = `(${NUMBER_SRC})`;
const BETWEEN = new RegExp(`(?<![\\d.,])${NUM}\\s*(?:-|–|—|to)\\s*${NUM}(?!\\d)`, "i");
const COMPARATOR = new RegExp(`(<=|>=|≤|≥|<|>)\\s*${NUM}(?!\\d)`);

/** True when text has a comma between digits that is not a three-digit thousands group, such as "4,2". */
export function hasDecimalComma(text: string): boolean {
  return /\d,(?!\d{3}(?!\d))\d/.test(text);
}

const toNumber = (t: string) => Number(t.replace(/,/g, ""));

/**
 * Parses printed reference range text such as "70-99", "70 – 99", "<100", ">= 60",
 * "(0.4 to 4.0)" or "Ref: 12.0-15.5". Returns null when the text is not a numeric range.
 * Inverted ranges (low greater than high) and decimal commas are rejected rather than repaired.
 */
export function parseRange(text: string): ParsedRange | null {
  const t = text.trim();
  if (!t || hasDecimalComma(t)) return null;
  const cmp = COMPARATOR.exec(t);
  if (cmp) {
    const n = toNumber(cmp[2]);
    const op = cmp[1];
    if (op === "<" || op === "<=" || op === "≤") {
      return { low: null, high: n, lowInclusive: false, highInclusive: op !== "<" };
    }
    return { low: n, high: null, lowInclusive: op !== ">", highInclusive: false };
  }
  const between = BETWEEN.exec(t);
  if (between) {
    const low = toNumber(between[1]);
    const high = toNumber(between[2]);
    if (low > high) return null;
    return { low, high, lowInclusive: true, highInclusive: true };
  }
  return null;
}

export interface RangeToken {
  text: string;
  index: number;
  end: number;
}

/** Every range-looking fragment in free text, in order of appearance, without overlaps. */
export function findRangeTokens(text: string): RangeToken[] {
  const all: RangeToken[] = [];
  for (const re of [COMPARATOR, BETWEEN]) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
    for (const m of text.matchAll(g)) all.push({ text: m[0].trim(), index: m.index, end: m.index + m[0].length });
  }
  all.sort((a, b) => a.index - b.index);
  const out: RangeToken[] = [];
  for (const t of all) if (out.length === 0 || t.index >= out[out.length - 1].end) out.push(t);
  return out;
}

/** Locates the first range-looking fragment in free text and returns it verbatim. */
export function findRangeText(text: string): string | null {
  return findRangeTokens(text)[0]?.text ?? null;
}

/** Classifies a value against a range. Without both a numeric value and a range the answer is "unknown". */
export function classify(value: number | null, range: ParsedRange | null): Status {
  if (value === null || !Number.isFinite(value) || range === null) return "unknown";
  if (range.low !== null && (value < range.low || (value === range.low && !range.lowInclusive))) return "low";
  if (range.high !== null && (value > range.high || (value === range.high && !range.highInclusive))) return "high";
  return "normal";
}

const FLAG_SIDE: Record<string, Status> = { H: "high", HH: "high", HIGH: "high", L: "low", LL: "low", LOW: "low" };

/**
 * The status shown to the user. It is the computed status, except that a printed lab flag which
 * disagrees with it gives "conflict" so a row is never shown as reassuring when the lab said otherwise.
 */
export function resultStatus(r: Pick<LabResult, "value" | "range" | "printedFlag">): Status {
  const computed = classify(r.value, r.range);
  const flagged = FLAG_SIDE[r.printedFlag.toUpperCase()];
  if (flagged && computed !== "unknown" && computed !== flagged) return "conflict";
  return computed;
}

export function formatRange(range: ParsedRange | null): string {
  if (!range) return "";
  if (range.low !== null && range.high !== null) return `${range.low}-${range.high}`;
  if (range.high !== null) return `${range.highInclusive ? "≤" : "<"}${range.high}`;
  if (range.low !== null) return `${range.lowInclusive ? "≥" : ">"}${range.low}`;
  return "";
}

/**
 * Position of a value relative to a two-sided range as 0..1 (clamped), for the range bar.
 * The range occupies the middle half of the bar. Returns null for open-ended ranges or non-numeric values.
 */
export function rangePosition(value: number | null, range: ParsedRange | null): number | null {
  if (value === null || !range || range.low === null || range.high === null) return null;
  const span = range.high - range.low;
  if (span <= 0) return null;
  const pad = span / 2;
  const pos = (value - (range.low - pad)) / (span + 2 * pad);
  return Math.min(1, Math.max(0, pos));
}
