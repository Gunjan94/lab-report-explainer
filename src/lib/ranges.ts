import type { ParsedRange, Status } from "./types";

const NUM = "(\\d+(?:\\.\\d+)?)";
const BETWEEN = new RegExp(`${NUM}\\s*(?:-|–|—|to)\\s*${NUM}`, "i");
const COMPARATOR = new RegExp(`(<=|>=|≤|≥|<|>)\\s*${NUM}`);

/**
 * Parses printed reference range text such as "70-99", "70 – 99", "<100", ">= 60",
 * "(0.4 to 4.0)" or "Ref: 12.0-15.5". Returns null when the text is not a numeric range.
 * Inverted ranges (low greater than high) are rejected rather than repaired.
 */
export function parseRange(text: string): ParsedRange | null {
  const t = text.replace(/,/g, "").trim();
  if (!t) return null;
  const cmp = COMPARATOR.exec(t);
  if (cmp) {
    const n = Number(cmp[2]);
    const op = cmp[1];
    if (op === "<" || op === "<=" || op === "≤") {
      return { low: null, high: n, lowInclusive: false, highInclusive: op !== "<" };
    }
    return { low: n, high: null, lowInclusive: op !== ">", highInclusive: false };
  }
  const between = BETWEEN.exec(t);
  if (between) {
    const low = Number(between[1]);
    const high = Number(between[2]);
    if (low > high) return null;
    return { low, high, lowInclusive: true, highInclusive: true };
  }
  return null;
}

/** Locates the first range-looking fragment in free text and returns it verbatim. */
export function findRangeText(text: string): string | null {
  const cmp = COMPARATOR.exec(text);
  const between = BETWEEN.exec(text);
  const candidates = [cmp, between].filter((m): m is RegExpExecArray => m !== null);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.index - b.index);
  return candidates[0][0].trim();
}

/** Classifies a value against a range. Without both a numeric value and a range the answer is "unknown". */
export function classify(value: number | null, range: ParsedRange | null): Status {
  if (value === null || !Number.isFinite(value) || range === null) return "unknown";
  if (range.low !== null && (value < range.low || (value === range.low && !range.lowInclusive))) return "low";
  if (range.high !== null && (value > range.high || (value === range.high && !range.highInclusive))) return "high";
  return "normal";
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
