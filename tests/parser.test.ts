import { describe, expect, it } from "vitest";
import { applyEdit, parseLine, parseReportText } from "../src/lib/parser";
import { detectReportDate, findDate } from "../src/lib/dates";
import { createSampleReports } from "../src/lib/samples";
import { classify } from "../src/lib/ranges";

describe("parseLine", () => {
  it("reads a columnar line with unit and range", () => {
    const r = parseLine("Hemoglobin                13.4           g/dL        12.0 - 15.5", 7);
    expect(r).toMatchObject({ name: "Hemoglobin", value: 13.4, unit: "g/dL", rangeText: "12.0 - 15.5", rangeSource: "printed", lineNumber: 7 });
    expect(r?.range).toEqual({ low: 12, high: 15.5, lowInclusive: true, highInclusive: true });
  });

  it("keeps the untouched source line for provenance", () => {
    const line = "  Glucose, Fasting   104   H   mg/dL   70 - 99 ";
    const r = parseLine(line, 3);
    expect(r?.sourceLine).toBe(line.trim());
    expect(r?.name).toBe("Glucose, Fasting");
    expect(r?.printedFlag).toBe("H");
  });

  it("reads colon and parenthesised Ref formats, and a trailing flag", () => {
    const r = parseLine("LDL Cholesterol: 121 mg/dL (Ref: <100) H", 1);
    expect(r).toMatchObject({ name: "LDL Cholesterol", value: 121, unit: "mg/dL", rangeText: "<100", printedFlag: "H" });
    expect(r?.range).toMatchObject({ low: null, high: 100, highInclusive: false });
  });

  it("reads pipe-separated tables and names containing digits or commas", () => {
    const r = parseLine("Vitamin D, 25-OH | 31 | ng/mL | 30 - 100", 1);
    expect(r).toMatchObject({ name: "Vitamin D, 25-OH", value: 31, unit: "ng/mL" });
    expect(parseLine("Vitamin B12 450 pg/mL", 1)?.name).toBe("Vitamin B12");
  });

  it("reads a range printed before the unit", () => {
    const r = parseLine("Sodium 140 135-145 mmol/L", 1);
    expect(r).toMatchObject({ value: 140, unit: "mmol/L", rangeText: "135-145" });
  });

  it("leaves the range empty and the source 'none' when no range is printed", () => {
    const r = parseLine("Vitamin B12 450 pg/mL", 1);
    expect(r?.range).toBeNull();
    expect(r?.rangeText).toBe("");
    expect(r?.rangeSource).toBe("none");
    expect(classify(r!.value, r!.range)).toBe("unknown");
  });

  it("keeps qualified values such as <0.3 as text and never as numbers", () => {
    const r = parseLine("CRP <0.3 mg/L", 1);
    expect(r?.valueText).toBe("<0.3");
    expect(r?.value).toBeNull();
  });

  it("handles thousands separators", () => {
    expect(parseLine("Platelets 1,250 /uL 150-400", 1)?.value).toBe(1250);
  });

  it("ignores header, demographic and date lines", () => {
    for (const line of ["Patient: Jane Doe Age: 38 years", "Collected: 2024-03-12", "Page 1 of 2", "Phone 555-1234", "Date: 03 Mar 2024", "Hello world"]) {
      expect(parseLine(line, 1)).toBeNull();
    }
  });
});

describe("parseReportText", () => {
  it("returns results and reports skipped lines instead of dropping them silently", () => {
    const out = parseReportText("Header line\nHemoglobin 13 g/dL 12-15\n\nNote: nothing here");
    expect(out.results).toHaveLength(1);
    expect(out.skippedLines.map((s) => s.lineNumber)).toEqual([1, 4]);
    expect(out.results[0].lineNumber).toBe(2);
  });

  it("parses every built-in sample report with the expected shape", () => {
    const reports = createSampleReports();
    expect(reports.map((r) => r.results.length)).toEqual([14, 14, 15]);
    // each result keeps a source line that really occurs in the raw text
    for (const rep of reports) {
      for (const r of rep.results) expect(rep.rawText.split("\n")[r.lineNumber - 1].trim()).toBe(r.sourceLine);
    }
  });
});

describe("applyEdit", () => {
  it("recomputes value and marks an edited range as manual, without touching the source line", () => {
    const base = parseLine("Ferritin 12 ng/mL", 5)!;
    const edited = applyEdit(base, { rangeText: "13 - 150" });
    expect(edited.rangeSource).toBe("manual");
    expect(classify(edited.value, edited.range)).toBe("low");
    expect(edited.sourceLine).toBe("Ferritin 12 ng/mL");
    const cleared = applyEdit(edited, { rangeText: "" });
    expect(cleared.rangeSource).toBe("none");
    expect(classify(cleared.value, cleared.range)).toBe("unknown");
    expect(applyEdit(base, { valueText: "abc" }).value).toBeNull();
  });
});

describe("report dates", () => {
  it("reads ISO, named-month and unambiguous numeric dates", () => {
    expect(findDate("Collected: 2024-03-12")).toBe("2024-03-12");
    expect(findDate("05 Sep 2024")).toBe("2024-09-05");
    expect(findDate("February 18, 2025")).toBe("2025-02-18");
    expect(findDate("25/03/2024")).toBe("2024-03-25");
    expect(findDate("03/25/2024")).toBe("2024-03-25");
  });

  it("refuses ambiguous or impossible dates", () => {
    expect(findDate("03/04/2024")).toBeNull();
    expect(findDate("2024-02-31")).toBeNull();
  });

  it("prefers collection dates and ignores birth dates", () => {
    const text = "DOB: 1985-01-02\nReported: 2024-03-13\nCollected: 2024-03-12";
    expect(detectReportDate(text)).toBe("2024-03-12");
    expect(detectReportDate("nothing to see")).toBe("");
  });
});
