import { formatDate } from "./dates";
import { resultStatus } from "./ranges";
import { parseReportText } from "./parser";
import { buildSeries, rangeMovement } from "./trends";
import { normalizeTestName } from "./names";
import type { LabResult, Report } from "./types";

export type QuestionGroup = "out-of-range" | "unknown-range" | "unchecked" | "trend" | "general";

export interface Question {
  id: string;
  group: QuestionGroup;
  text: string;
  /** Plain statement of the data the question is based on. */
  evidence: string;
}

export const GROUP_TITLES: Record<QuestionGroup, string> = {
  "out-of-range": "Results outside the printed range",
  "unknown-range": "Results with no printed range",
  unchecked: "Lines LabLens could not read or check",
  trend: "Changes between reports",
  general: "General questions",
};

function show(r: LabResult): string {
  return [r.valueText, r.unit].filter(Boolean).join(" ");
}

function where(r: LabResult): string {
  return r.lineNumber > 0 ? `line ${r.lineNumber}` : "entered by you";
}

/**
 * Generates questions to bring to a clinician. Questions ask for explanation and next steps from the
 * doctor. They never state or imply a diagnosis, treatment, supplement or dosage.
 */
export function generateQuestions(report: Report, allReports: Report[]): Question[] {
  const qs: Question[] = [];
  const named = report.results.filter((r) => r.name.trim() !== "");

  for (const r of named) {
    const status = resultStatus(r);
    if (status !== "high" && status !== "low") continue;
    const side = status === "high" ? "above" : "below";
    const rangeNote = r.rangeSource === "manual" ? `the range I entered (${r.rangeText})` : `the range printed on my report (${r.rangeText})`;
    qs.push({
      id: `oor-${r.id}`,
      group: "out-of-range",
      text: `My ${r.name} was ${show(r)}, which is ${side} ${rangeNote}. What does this mean for me, and should it be rechecked?`,
      evidence: `${r.name}: ${show(r)}, range ${r.rangeText} (${where(r)})`,
    });
  }

  const unknown = named.filter((r) => resultStatus(r) === "unknown");
  const numericUnknown = unknown.filter((r) => r.value !== null);
  const nonNumeric = unknown.filter((r) => r.value === null && r.valueText.trim() !== "");
  for (const r of numericUnknown.slice(0, 6)) {
    qs.push({
      id: `unk-${r.id}`,
      group: "unknown-range",
      text: `My report shows ${r.name} as ${show(r)} but prints no usable reference range. Which range does the lab use, and where does my result sit against it?`,
      evidence: `${r.name}: ${show(r)}, no reference range (${where(r)})`,
    });
  }
  if (numericUnknown.length > 6) {
    qs.push({
      id: "unk-more",
      group: "unknown-range",
      text: `${numericUnknown.length - 6} more results on my report have no printed reference range. Could you go through which ranges apply to them?`,
      evidence: `${numericUnknown.length} results without a printed range`,
    });
  }
  for (const r of nonNumeric) {
    qs.push({
      id: `nn-${r.id}`,
      group: "unknown-range",
      text: `My report lists ${r.name} as "${r.valueText}${r.unit ? ` ${r.unit}` : ""}". How should I read a value written this way?`,
      evidence: `${r.name}: "${r.valueText}" is not a plain number (${where(r)})`,
    });
  }

  for (const r of named.filter((x) => resultStatus(x) === "conflict")) {
    qs.push({
      id: `conflict-${r.id}`,
      group: "unchecked",
      text: `The lab printed the flag "${r.printedFlag}" next to my ${r.name} (${show(r)}), but the range I read from my report (${r.rangeText}) points the other way. Which one is right, and what range does the lab use?`,
      evidence: `${r.name}: ${show(r)}, lab flag ${r.printedFlag}, range ${r.rangeText} (${where(r)})`,
    });
  }
  const unread = parseReportText(report.rawText).unread;
  for (const u of unread.slice(0, 6)) {
    qs.push({
      id: `unread-${u.lineNumber}`,
      group: "unchecked",
      text: `This line of my report was not read by the app: "${u.text.slice(0, 120)}". What is the result, and is it inside the lab's range?`,
      evidence: `Line ${u.lineNumber} of the report text was not read as a result`,
    });
  }
  if (unread.length > 6) {
    qs.push({
      id: "unread-more",
      group: "unchecked",
      text: `${unread.length - 6} more lines of my report were not read by the app. Could you go through them with me?`,
      evidence: `${unread.length} lines not read`,
    });
  }

  const reportKeys = new Set(named.map((r) => normalizeTestName(r.name)));
  for (const s of buildSeries(allReports)) {
    if (!reportKeys.has(s.key)) continue;
    if (s.unitConflict) {
      const units = [...new Set([...s.points, ...s.excluded].map((p) => p.unit || "no unit"))].join(" and ");
      qs.push({
        id: `unit-${s.key}`,
        group: "trend",
        text: `My ${s.name} was reported in different units on different dates (${units}). Can those results be compared directly?`,
        evidence: `${s.name}: units ${units}`,
      });
      continue;
    }
    const idx = s.points.findIndex((p) => p.reportId === report.id);
    if (idx < 1) continue;
    const prev = s.points[idx - 1];
    const here = s.points[idx];
    // Only raise a question when the change is worth asking about: a range crossing, a result
    // outside the range, or a move of 10% or more. Small shifts inside the range stay quiet.
    const crossed = rangeMovement(prev.status, here.status);
    const pct = prev.value === 0 ? 100 : (Math.abs(here.value - prev.value) / Math.abs(prev.value)) * 100;
    const outside = here.status === "high" || here.status === "low";
    if (!(outside || crossed === "entered-range" || crossed === "left-range" || pct >= 10)) continue;
    qs.push({
      id: `trend-${s.key}`,
      group: "trend",
      text: `My ${s.name} changed from ${prev.value} to ${here.value}${s.unit ? ` ${s.unit}` : ""} between ${formatDate(prev.date)} and ${formatDate(here.date)}. Is that change meaningful, and when should it be checked again?`,
      evidence: `${s.name}: ${prev.value} on ${prev.date}, ${here.value} on ${here.date}`,
    });
  }

  const anyOut = qs.some((q) => q.group === "out-of-range");
  qs.push({
    id: "gen-priority",
    group: "general",
    text: anyOut
      ? "Which of these results matter most right now, and which can wait until my next routine check?"
      : "Is there anything on this report you would like to keep an eye on over time?",
    evidence: "General",
  });
  qs.push({
    id: "gen-prep",
    group: "general",
    text: "Could anything about how I prepared for this test, such as fasting, time of day or recent illness, have affected these numbers?",
    evidence: "General",
  });
  qs.push({
    id: "gen-repeat",
    group: "general",
    text: "Which of these tests should be repeated, and when?",
    evidence: "General",
  });
  return qs;
}
