import { normalizeTestName } from "./names";
import { resultStatus } from "./ranges";
import { sameUnit } from "./units";
import type { Direction, RangeMovement, Report, Status, TrendPoint, TrendSeries } from "./types";

const STABLE_THRESHOLD_PCT = 2;

function isOut(s: Status): boolean {
  return s === "low" || s === "high";
}

export function rangeMovement(prev: Status, last: Status): RangeMovement {
  if (prev === "unknown" || last === "unknown" || prev === "conflict" || last === "conflict") return "unclear";
  if (isOut(prev) && last === "normal") return "entered-range";
  if (prev === "normal" && isOut(last)) return "left-range";
  if (prev === "normal" && last === "normal") return "stayed-in-range";
  return "stayed-out-of-range";
}

export function direction(prev: number, last: number): Direction {
  if (prev === last) return "stable";
  if (prev === 0) return last > prev ? "up" : "down";
  // Rounded so that a change of exactly 2% is not decided by floating-point noise.
  const pct = Math.round(((last - prev) / Math.abs(prev)) * 100 * 1e6) / 1e6;
  if (Math.abs(pct) < STABLE_THRESHOLD_PCT) return "stable";
  return pct > 0 ? "up" : "down";
}

/** Reports in chronological order. Reports without a date cannot be placed on a timeline and are left out. */
export function datedReports(reports: Report[]): Report[] {
  return reports
    .map((r, index) => ({ r, index }))
    .filter(({ r }) => r.date !== "")
    .sort((a, b) => a.r.date.localeCompare(b.r.date) || a.index - b.index)
    .map(({ r }) => r);
}

/**
 * Builds one series per test across all dated reports. Tests are matched by normalised name.
 * Values are never converted between units: points whose unit differs from the latest one are
 * kept aside in `excluded` and flagged with `unitConflict`.
 */
export function buildSeries(reports: Report[]): TrendSeries[] {
  const byKey = new Map<string, { name: string; points: TrendPoint[] }>();
  for (const report of datedReports(reports)) {
    const seenInReport = new Set<string>();
    for (const res of report.results) {
      if (res.value === null || !res.name.trim()) continue;
      const key = normalizeTestName(res.name);
      if (seenInReport.has(key)) continue;
      seenInReport.add(key);
      const entry = byKey.get(key) ?? { name: res.name, points: [] };
      entry.name = res.name;
      entry.points.push({
        reportId: report.id,
        reportLabel: report.label,
        date: report.date,
        value: res.value,
        unit: res.unit,
        status: resultStatus(res),
        range: res.range,
        rangeText: res.rangeText,
      });
      byKey.set(key, entry);
    }
  }

  const out: TrendSeries[] = [];
  for (const [key, entry] of byKey) {
    const latest = entry.points[entry.points.length - 1];
    const points = entry.points.filter((p) => sameUnit(p.unit, latest.unit));
    const excluded = entry.points.filter((p) => !sameUnit(p.unit, latest.unit));
    const unitConflict = excluded.length > 0;
    let dir: Direction = "single";
    let changePct: number | null = null;
    let movement: RangeMovement = "unclear";
    if (points.length >= 2) {
      const prev = points[points.length - 2];
      const last = points[points.length - 1];
      dir = direction(prev.value, last.value);
      changePct = prev.value === 0 ? null : ((last.value - prev.value) / Math.abs(prev.value)) * 100;
      movement = rangeMovement(prev.status, last.status);
    } else if (unitConflict) {
      dir = "incomparable";
    }
    out.push({ key, name: entry.name, unit: latest.unit, points, excluded, unitConflict, direction: dir, changePct, movement });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function seriesWithHistory(series: TrendSeries[]): TrendSeries[] {
  return series.filter((s) => s.points.length + s.excluded.length >= 2);
}

export function describeDirection(s: TrendSeries): string {
  if (s.direction === "incomparable") return "Reported in different units, so the values cannot be compared directly.";
  if (s.direction === "single") return "Only one dated result so far.";
  if (s.direction === "stable") return "About the same as the previous result.";
  return s.direction === "up" ? "Higher than the previous result." : "Lower than the previous result.";
}

export function describeMovement(m: RangeMovement): string {
  switch (m) {
    case "entered-range":
      return "Moved from outside to inside the printed range.";
    case "left-range":
      return "Moved from inside to outside the printed range.";
    case "stayed-in-range":
      return "Stayed inside the printed range.";
    case "stayed-out-of-range":
      return "Stayed outside the printed range.";
    default:
      return "Range comparison unavailable because a printed range is missing.";
  }
}
