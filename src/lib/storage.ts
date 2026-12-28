import { parseRange } from "./ranges";
import type { LabResult, RangeIssue, RangeSource, Report } from "./types";

export const STORAGE_KEY = "lablens.v1";
/** Where an unreadable copy of the saved data is kept. An existing backup is never replaced. */
export const BACKUP_KEY = "lablens.v1.bak";

const RANGE_ISSUES: RangeIssue[] = ["", "sex-age", "several"];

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
    rangeIssue: !range && RANGE_ISSUES.includes(r.rangeIssue as RangeIssue) ? (r.rangeIssue as RangeIssue) : "",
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

export interface LoadOutcome {
  reports: Report[];
  /** Plain-language description when saved data could not be fully read; "" when all was fine. */
  problem: string;
}

type ReadWriteStorage = Pick<Storage, "getItem" | "setItem">;

/** Copies the raw stored text to a backup key that does not exist yet. Returns the key, or "" on failure. */
function backUp(raw: string, storage: ReadWriteStorage): string {
  try {
    let key = BACKUP_KEY;
    for (let i = 2; storage.getItem(key) !== null; i++) key = `${BACKUP_KEY}.${i}`;
    storage.setItem(key, raw);
    return key;
  } catch {
    return "";
  }
}

/**
 * Reads saved reports. When the stored text is not valid, is not a list of reports (for example a newer
 * format), or contains entries that had to be dropped, a copy is kept under a second key and the problem
 * is described so the app can show it. The original value is not touched here.
 */
export function loadStored(storage: ReadWriteStorage = localStorage): LoadOutcome {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { reports: [], problem: "Saved data could not be read because the browser refused access to its storage." };
  }
  if (!raw) return { reports: [], problem: "" };
  let reports: Report[] = [];
  let dropped = 0;
  let unreadable = false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      reports = sanitizeReports(parsed);
      dropped = parsed.length - reports.length;
    } else {
      unreadable = true;
    }
  } catch {
    unreadable = true;
  }
  if (!unreadable && dropped === 0) return { reports, problem: "" };
  const key = backUp(raw, storage);
  const kept = key ? `A copy was kept in this browser under the storage key "${key}" and will not be deleted.` : "A copy could not be made, so do not clear site data until you have looked at it.";
  const what = unreadable ? "Saved data could not be read, so no saved reports are shown." : `${dropped} saved entr${dropped === 1 ? "y" : "ies"} could not be read and ${dropped === 1 ? "is" : "are"} not shown.`;
  return { reports, problem: `${what} ${kept}` };
}

export function loadReports(storage: ReadWriteStorage = localStorage): Report[] {
  return loadStored(storage).reports;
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
