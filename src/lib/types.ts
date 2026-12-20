export type Status = "low" | "high" | "normal" | "unknown";

/** A numeric reference range. A missing bound means the range is open on that side. */
export interface ParsedRange {
  low: number | null;
  high: number | null;
  lowInclusive: boolean;
  highInclusive: boolean;
}

/**
 * Where the reference range of a result came from.
 * - printed: parsed from the report text (provenance is the source line)
 * - manual: typed by the user while reviewing
 * - none: no range is known; the result is shown as "unknown", never guessed
 */
export type RangeSource = "printed" | "manual" | "none";

export interface LabResult {
  id: string;
  name: string;
  /** Numeric value; null when the value is not a plain number. */
  value: number | null;
  /** The value exactly as printed or typed. */
  valueText: string;
  unit: string;
  /** Range text exactly as printed or typed. Empty when unknown. */
  rangeText: string;
  range: ParsedRange | null;
  rangeSource: RangeSource;
  /** Flag printed by the lab (H, L, HIGH, LOW...), kept only as provenance. */
  printedFlag: string;
  /** The untouched line the result was extracted from. Empty for manual rows. */
  sourceLine: string;
  /** 1-based line number inside the report text; 0 for manual rows. */
  lineNumber: number;
}

export interface Report {
  id: string;
  label: string;
  /** Collection date as YYYY-MM-DD, or "" when unknown. */
  date: string;
  createdAt: string;
  sourceName: string;
  rawText: string;
  results: LabResult[];
  sample?: boolean;
}

export interface TrendPoint {
  reportId: string;
  reportLabel: string;
  date: string;
  value: number;
  unit: string;
  status: Status;
  range: ParsedRange | null;
  rangeText: string;
}

export type Direction = "up" | "down" | "stable" | "single" | "incomparable";
export type RangeMovement = "entered-range" | "left-range" | "stayed-in-range" | "stayed-out-of-range" | "unclear";

export interface TrendSeries {
  key: string;
  name: string;
  /** Unit of the latest point; the chart only plots points that share it. */
  unit: string;
  points: TrendPoint[];
  /** Points excluded from the chart because their unit differs from the latest. */
  excluded: TrendPoint[];
  unitConflict: boolean;
  direction: Direction;
  changePct: number | null;
  movement: RangeMovement;
}
