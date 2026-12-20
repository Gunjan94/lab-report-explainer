import { parseRange } from "./ranges";
import type { LabResult, RangeSource, Report } from "./types";

export const STORAGE_KEY = "lablens.v1";

const SOURCES: RangeSource[] = ["printed", "manual", "none"];

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function sanitizeResult(raw: unknown): LabResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string") return null;
  const rangeText = str(r.rangeText);
  const range = rangeText ? parseRange(rangeText) : null;
  const source = SOURCES.includes(r.rangeSource as RangeSource) ? (r.rangeSource as RangeSource) : "none";
  return {
    id: r.id,
    name: str(r.name),
    value: typeof r.value === "number" && Number.isFinite(r.value) ? r.value : null,
    valueText: str(r.valueText),
    unit: str(r.unit),
    rangeText,
    range,
    rangeSource: range && source === "none" ? "manual" : rangeText ? source : "none",
    printedFlag: str(r.printedFlag),
    sourceLine: str(r.sourceLine),
    lineNumber: typeof r.lineNumber === "number" && r.lineNumber >= 0 ? Math.floor(r.lineNumber) : 0,
  };
}

/** Validates stored data and drops anything malformed. Ranges are re-derived from their text. */
export function sanitizeReports(raw: unknown): Report[] {
  if (!Array.isArray(raw)) return [];
  const out: Report[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== "string") continue;
    const date = str(r.date);
    out.push({
      id: r.id,
      label: str(r.label, "Untitled report"),
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
      createdAt: str(r.createdAt, new Date(0).toISOString()),
      sourceName: str(r.sourceName),
      rawText: str(r.rawText),
      results: Array.isArray(r.results) ? r.results.map(sanitizeResult).filter((x): x is LabResult => x !== null) : [],
      sample: r.sample === true ? true : undefined,
    });
  }
  return out;
}

export function loadReports(storage: Pick<Storage, "getItem"> = localStorage): Report[] {
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return [];
    return sanitizeReports(JSON.parse(text));
  } catch {
    return [];
  }
}

/** Returns false when the browser refused the write (quota, private mode). */
export function saveReports(reports: Report[], storage: Pick<Storage, "setItem"> = localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(reports));
    return true;
  } catch {
    return false;
  }
}
