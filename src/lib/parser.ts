import { makeId } from "./ids";
import { classify, findRangeText, parseRange } from "./ranges";
import { UNIT_TOKEN, normalizeUnit } from "./units";
import type { LabResult } from "./types";

/** Leading words that mark header or demographic lines rather than test results. */
const NON_RESULT_NAME =
  /^(date|collected|collection|reported|report|page|patient|dob|age|sex|gender|phone|tel|fax|id|mrn|accession|specimen|received|printed|address|ordering|physician|doctor|dr|ref|reference|note|notes|time|sample)\b/i;

/** Words the unit matcher can pick up by accident. */
const NOT_A_UNIT = new Set([
  "of", "to", "years", "year", "yrs", "yr", "y", "old", "am", "pm", "ref", "reference", "range", "normal",
  "optimal", "desirable", "target", "expected", "nr", "and", "or", "the", "at", "on", "in", "see", "note",
  "high", "low", "abnormal", "critical", "flag",
]);

const FLAG_AT_START = /^(HH|LL|HIGH|LOW|High|Low|H|L)(?=\s|$|\*)\*?\s*/;
const FLAG_ANYWHERE = /(?:^|\s|\))(HH|LL|HIGH|LOW|High|Low|H|L)\*?(?=\s|$)/;

const LINE =
  /^(?<name>(?:\d{1,2}-)?[A-Za-z][A-Za-z0-9 ,()/%'&+.-]*?)\s*[:\s]\s*(?<qual>[<>≤≥]=?\s*)?(?<value>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d.\-/])(?<rest>.*)$/;

export interface ParseOutcome {
  results: LabResult[];
  /** Non-empty lines that were not recognised as results. Shown to the user so nothing disappears silently. */
  skippedLines: { lineNumber: number; text: string }[];
}

/** Tries to read one text line as a lab result. Returns null when the line does not look like one. */
export function parseLine(rawLine: string, lineNumber: number): LabResult | null {
  const line = rawLine
    .replace(/[\t|]+/g, "  ")
    .replace(/^\s*[-*•]\s+/, "")
    .trim();
  if (!line) return null;
  const m = LINE.exec(line);
  if (!m || !m.groups) return null;

  const name = m.groups.name.replace(/[\s:,]+$/, "").trim();
  if (!name || NON_RESULT_NAME.test(name)) return null;
  if (!/[A-Za-z]{2,}|^[A-Za-z]\d*$/.test(name)) return null;

  const qualifier = (m.groups.qual ?? "").replace(/\s+/g, "");
  const numericText = m.groups.value;
  const valueText = `${qualifier}${numericText}`;
  const value = qualifier ? null : Number(numericText.replace(/,/g, ""));

  let rest = m.groups.rest.trim();
  let printedFlag = "";

  const flagStart = FLAG_AT_START.exec(rest);
  if (flagStart) {
    printedFlag = flagStart[1].toUpperCase();
    rest = rest.slice(flagStart[0].length).trim();
  }

  let unit = "";
  const unitMatch = UNIT_TOKEN.exec(rest);
  if (unitMatch && !NOT_A_UNIT.has(unitMatch[1].toLowerCase())) {
    unit = unitMatch[1];
    rest = rest.slice(unitMatch[0].length).trim();
  }

  let rangeText = "";
  const found = findRangeText(rest);
  if (found) {
    const at = rest.indexOf(found);
    rangeText = found;
    const after = rest.slice(at + found.length);
    let tail = after;
    // Some labs print the range before the unit: "70-99 mg/dL".
    if (!unit) {
      const lead = tail.replace(/^[\s)\]]+/, "");
      const u = UNIT_TOKEN.exec(lead);
      if (u && !NOT_A_UNIT.has(u[1].toLowerCase()) && !FLAG_AT_START.test(lead)) {
        unit = u[1];
        tail = lead.slice(u[0].length);
      }
    }
    if (!printedFlag) {
      const trailing = FLAG_ANYWHERE.exec(tail);
      if (trailing) printedFlag = trailing[1].toUpperCase();
    }
  } else if (!printedFlag) {
    const trailing = FLAG_ANYWHERE.exec(rest);
    if (trailing) printedFlag = trailing[1].toUpperCase();
  }

  if (!unit && !rangeText) return null;

  const range = rangeText ? parseRange(rangeText) : null;
  return {
    id: makeId("res"),
    name,
    value: Number.isFinite(value) ? value : null,
    valueText,
    unit: normalizeUnit(unit),
    rangeText: range ? rangeText : "",
    range,
    rangeSource: range ? "printed" : "none",
    printedFlag,
    sourceLine: rawLine.trim(),
    lineNumber,
  };
}

/** Parses a whole report text, one line at a time. */
export function parseReportText(text: string): ParseOutcome {
  const lines = text.split(/\r?\n/);
  const results: LabResult[] = [];
  const skippedLines: ParseOutcome["skippedLines"] = [];
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const parsed = parseLine(line, i + 1);
    if (parsed) results.push(parsed);
    else skippedLines.push({ lineNumber: i + 1, text: line.trim() });
  });
  return { results, skippedLines };
}

/** Converts typed value text to a number. Anything that is not a plain number gives null. */
export function parseValueText(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export interface ResultEdit {
  name?: string;
  valueText?: string;
  unit?: string;
  rangeText?: string;
}

/**
 * Applies a user edit and recomputes derived fields. Editing the range marks its provenance as
 * "manual"; clearing it marks the range as unknown. The source line is never changed.
 */
export function applyEdit(result: LabResult, edit: ResultEdit): LabResult {
  const next: LabResult = { ...result };
  if (edit.name !== undefined) next.name = edit.name;
  if (edit.unit !== undefined) next.unit = edit.unit;
  if (edit.valueText !== undefined) {
    next.valueText = edit.valueText;
    next.value = parseValueText(edit.valueText);
  }
  if (edit.rangeText !== undefined) {
    next.rangeText = edit.rangeText;
    if (edit.rangeText.trim() === "") {
      next.range = null;
      next.rangeSource = "none";
    } else {
      next.range = parseRange(edit.rangeText);
      next.rangeSource = "manual";
    }
  }
  return next;
}

/** A blank row for results the parser missed. */
export function blankResult(): LabResult {
  return {
    id: makeId("res"),
    name: "",
    value: null,
    valueText: "",
    unit: "",
    rangeText: "",
    range: null,
    rangeSource: "none",
    printedFlag: "",
    sourceLine: "",
    lineNumber: 0,
  };
}

export function statusOf(result: LabResult) {
  return classify(result.value, result.range);
}
