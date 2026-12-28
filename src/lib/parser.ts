import { makeId } from "./ids";
import { NUMBER_SRC, findRangeTokens, hasDecimalComma, parseRange, resultStatus, type RangeToken } from "./ranges";
import { UNIT_TOKEN, normalizeUnit } from "./units";
import type { LabResult, RangeIssue } from "./types";

/** Largest pasted or uploaded text that is read. Larger input is refused with a message, not truncated. */
export const MAX_TEXT_CHARS = 200_000;
/** A line longer than this is left unread. Real result lines are far shorter. */
const MAX_LINE_CHARS = 500;

/** Leading words that mark header or demographic lines rather than test results. */
const NON_RESULT_NAME =
  /^(date|collected|collection|reported|report|page|patient|dob|age|sex|gender|phone|tel|fax|id|mrn|accession|specimen|received|printed|address|ordering|physician|doctor|dr|ref|reference|note|notes|time|sample)\b/i;

/** Words the unit matcher can pick up by accident. */
const NOT_A_UNIT = new Set([
  "of", "to", "years", "year", "yrs", "yr", "y", "old", "am", "pm", "ref", "reference", "range", "normal",
  "optimal", "desirable", "target", "expected", "nr", "and", "or", "the", "at", "on", "in", "see", "note",
  "high", "low", "abnormal", "critical", "flag", "fasting", "age", "aged", "m", "f", "male", "female", "men",
  "women", "oh", "after", "within", "for", "over", "under",
]);

const FLAG_AT_START = /^(HH|LL|HIGH|LOW|High|Low|H|L)(?=\s|$|\*)\*?\s*/;
const SHORT_FLAG_AT_START = /^(HH|LL|H|L)(?=\s|$|\*)\*?\s*/;
/** A flag counts only as the last thing on the line, so words in a printed legend ("Low <3.5") are not flags. */
const TRAILING_FLAG = /^[)\]\s]*(HH|LL|HIGH|LOW|High|Low|H|L)\*?\s*$/;

const LINE = new RegExp(
  `^(?<name>(?:\\d{1,2}-)?[A-Za-z][A-Za-z0-9 ,()/%'&+.-]*?)\\s*[:\\s]\\s*(?<qual>[<>≤≥]=?\\s*)?(?<value>${NUMBER_SRC})(?![\\d.\\-/])(?<rest>.*)$`,
);

// Numbers that are not reference ranges: "fasting 8-12 h", "age 18-60", "after 2 hours", ">8h".
const TIME_H_AFTER = /^\s*h\b/; // lower case only, so a printed "H" flag is not mistaken for hours
const TIME_WORD_AFTER = /^\s*(?:hrs?|hours?|mins?|minutes?|days?|wks?|weeks?|months?|yrs?|years?|yo)\b/i;
/** A second number chained onto a range ("0.4 - 4.0 - 6.0"). */
const CHAINED_AFTER = /^\s*(?:-|–|—|to)\s*\d/i;
const CONTEXT_BEFORE = /\b(?:fasting|fast|age|aged|after|within|for|over|under|older|younger|since)\W{0,3}$/i;
const AGE_BEFORE = /\b(?:age|aged|older|younger|over|under)\W{0,3}$/i;
const AGE_AFTER = /^\s*(?:yrs?|years?|yo)\b/i;
const AGE_WORDS = /\b(?:age|aged|years?|yrs?|adults?|child|children|infants?|neonates?|newborns?|pediatric|paediatric|elderly|pregnan\w*|trimester)\b/i;
const SEX_WORDS = /\b(?:male|female|men|women|man|woman)\b/i;
const SEX_LETTERS = /(?:^|[\s(,;])[MF]\s*[:=)]|\([MF]\)/;
/** "M:" or "Female:" directly before a range. Only this prefix form is used to pick a range. */
const SEX_PREFIX = /(?:^|[\s(,;])(?:(male|female|men|women|man|woman)|([MF]))\s*[:=]\s*$/i;
const POSITION_OK = /(?:^|[(\[])\s*(?:(?:ref(?:erence)?(?:\s*(?:range|interval))?|normal(?:\s*range)?|range|target|expected)\s*[:=]?\s*)?[(\[]?\s*$/i;

const QUALITATIVE =
  /\b(?:positive|negative|reactive|non[- ]?reactive|detected|undetected|present|absent|trace|abnormal|normal|borderline|elevated|high|low|critical)\b|\+{1,4}/i;

export interface ParseContext {
  /** Sex stated in the report text, if it states exactly one. */
  sex?: "M" | "F" | "";
}

export interface SkippedLine {
  lineNumber: number;
  text: string;
}

export interface ParseOutcome {
  results: LabResult[];
  /** Non-empty lines that were not recognised as results. Shown to the user so nothing disappears silently. */
  skippedLines: SkippedLine[];
  /** The skipped lines that look like results (they hold a number or a qualitative word), as opposed to headers. */
  unread: SkippedLine[];
  /** The text was longer than MAX_TEXT_CHARS, so nothing was read. */
  tooLong: boolean;
}

/** True when a skipped line may carry a result: it is not a header line and holds a digit or a qualitative word. */
export function looksLikeResult(text: string): boolean {
  if (NON_RESULT_NAME.test(text.trim())) return false;
  return /\d/.test(text) || QUALITATIVE.test(text);
}

function sexOf(label: string | undefined, letter: string | undefined): "M" | "F" {
  const l = (label ?? letter ?? "").toLowerCase();
  return l === "f" || l === "female" || l === "women" || l === "woman" ? "F" : "M";
}

interface RangePick {
  tok: RangeToken | null;
  issue: RangeIssue;
  tokens: RangeToken[];
}

/**
 * Chooses the reference range in the text after the value and unit. A range is taken only when it is the
 * one clear candidate: next to the unit, or in parentheses. Several candidates, or sex or age wording,
 * give no range, because picking the first one can turn a value into the wrong status.
 */
function pickRange(rest: string, sex: "M" | "F" | ""): RangePick {
  const tokens = findRangeTokens(rest);
  const real: RangeToken[] = [];
  let ageContext = false;
  for (const t of tokens) {
    const before = rest.slice(Math.max(0, t.index - 16), t.index);
    const after = rest.slice(t.end);
    if (TIME_H_AFTER.test(after) || TIME_WORD_AFTER.test(after) || CONTEXT_BEFORE.test(before)) {
      if (AGE_BEFORE.test(before) || AGE_AFTER.test(after)) ageContext = true;
      continue;
    }
    real.push(t);
  }
  const prefix = (t: RangeToken) => {
    const m = SEX_PREFIX.exec(rest.slice(Math.max(0, t.index - 14), t.index));
    return m ? sexOf(m[1], m[2]) : "";
  };
  const ageMention = ageContext || AGE_WORDS.test(rest);
  const sexMention = SEX_WORDS.test(rest) || SEX_LETTERS.test(rest);
  const issue: RangeIssue = ageMention || sexMention ? "sex-age" : "several";

  if (real.length === 0) return { tok: null, issue: ageContext ? "sex-age" : "", tokens };
  if (real.length >= 2) {
    const labels = real.map(prefix);
    const mine = labels.filter((l) => l === sex).length;
    if (sex && !ageMention && labels.every(Boolean) && mine === 1) return { tok: real[labels.indexOf(sex)], issue: "", tokens };
    return { tok: null, issue, tokens };
  }
  const tok = real[0];
  if (CHAINED_AFTER.test(rest.slice(tok.end))) return { tok: null, issue: "several", tokens };
  if (ageMention) return { tok: null, issue: "sex-age", tokens };
  const label = prefix(tok);
  if (label) {
    const head = rest.slice(0, tok.index).replace(SEX_PREFIX, "");
    if (sex && label === sex && POSITION_OK.test(head)) return { tok, issue: "", tokens };
    return { tok: null, issue: "sex-age", tokens };
  }
  if (sexMention) return { tok: null, issue: "sex-age", tokens };
  if (!POSITION_OK.test(rest.slice(0, tok.index))) return { tok: null, issue: "", tokens };
  return { tok, issue: "", tokens };
}

/**
 * Tries to read one text line as a lab result. Returns null when the line does not look like one, or when
 * it uses a number format that is not supported (a decimal comma such as "4,2").
 */
export function parseLine(rawLine: string, lineNumber: number, ctx: ParseContext = {}): LabResult | null {
  // Whitespace runs are collapsed first: the name/separator part of LINE backtracks badly on long runs.
  const line = rawLine
    .replace(/[\t|]+/g, "  ")
    .replace(/\s{3,}/g, "  ")
    .replace(/^\s*[-*•]\s+/, "")
    .trim();
  if (!line || line.length > MAX_LINE_CHARS) return null;
  if (hasDecimalComma(line)) return null;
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
  if (!printedFlag) {
    const afterUnit = SHORT_FLAG_AT_START.exec(rest);
    if (afterUnit) {
      printedFlag = afterUnit[1];
      rest = rest.slice(afterUnit[0].length).trim();
    }
  }

  const pick = pickRange(rest, ctx.sex ?? "");
  let rangeText = "";
  let tail = rest;
  let leftover = rest;
  for (const t of [...pick.tokens].reverse()) leftover = leftover.slice(0, t.index) + " " + leftover.slice(t.end);
  if (pick.tok) {
    rangeText = pick.tok.text;
    tail = rest.slice(pick.tok.end);
    // Some labs print the range before the unit: "70-99 mg/dL".
    if (!unit) {
      const lead = tail.replace(/^[\s)\]]+/, "");
      const u = UNIT_TOKEN.exec(lead);
      if (u && !NOT_A_UNIT.has(u[1].toLowerCase()) && !FLAG_AT_START.test(lead)) {
        unit = u[1];
        tail = lead.slice(u[0].length);
        leftover = leftover.replace(u[0], " ");
      }
    }
  }
  if (!printedFlag) {
    const trailing = TRAILING_FLAG.exec(tail);
    if (trailing) printedFlag = trailing[1].toUpperCase();
  }

  // Without a unit, any other number on the line means the value itself may have been misread
  // ("Vitamin D 25 OH 22 ng/mL"). Leave such a line unread.
  if (!unit && /\d/.test(leftover)) return null;
  if (!unit && !rangeText && !pick.issue) return null;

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
    rangeIssue: range ? "" : pick.issue,
    printedFlag,
    sourceLine: rawLine.trim(),
    lineNumber,
  };
}

/** The sex a report states about its patient, when it states exactly one. */
function statedSex(text: string): "M" | "F" | "" {
  const found = new Set<string>();
  for (const m of text.matchAll(/\b(?:sex|gender)\s*[:=]\s*(male|female|m|f)\b/gi)) found.add(sexOf(m[1], undefined));
  return found.size === 1 ? ([...found][0] as "M" | "F") : "";
}

/** Parses a whole report text, one line at a time. Text over MAX_TEXT_CHARS is refused (`tooLong`). */
export function parseReportText(text: string): ParseOutcome {
  if (text.length > MAX_TEXT_CHARS) return { results: [], skippedLines: [], unread: [], tooLong: true };
  const ctx: ParseContext = { sex: statedSex(text) };
  const results: LabResult[] = [];
  const skippedLines: SkippedLine[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const parsed = parseLine(line, i + 1, ctx);
    if (parsed) results.push(parsed);
    else skippedLines.push({ lineNumber: i + 1, text: line.trim() });
  });
  return { results, skippedLines, unread: skippedLines.filter((l) => looksLikeResult(l.text)), tooLong: false };
}

/** Converts typed value text to a number. Anything that is not a plain number (including "4,2") gives null. */
export function parseValueText(text: string): number | null {
  const t = text.trim();
  if (!new RegExp(`^(?:${NUMBER_SRC})$`).test(t)) return null;
  return Number(t.replace(/,/g, ""));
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
      next.rangeIssue = "";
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
    rangeIssue: "",
    printedFlag: "",
    sourceLine: "",
    lineNumber: 0,
  };
}

export function statusOf(result: LabResult) {
  return resultStatus(result);
}
