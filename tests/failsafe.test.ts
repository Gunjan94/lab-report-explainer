import { describe, expect, it } from "vitest";
import { MAX_TEXT_CHARS, parseLine, parseReportText, parseValueText } from "../src/lib/parser";
import { parseRange, resultStatus } from "../src/lib/ranges";
import { detectReportDate } from "../src/lib/dates";
import { guardCell, resultStatusLabel, toCSV, toHTMLReport } from "../src/lib/export";
import { BACKUP_KEY, STORAGE_KEY, loadStored } from "../src/lib/storage";
import { direction } from "../src/lib/trends";
import { generateQuestions } from "../src/lib/questions";
import { createSampleReports } from "../src/lib/samples";
import type { LabResult, Report, Status } from "../src/lib/types";

interface Fixture {
  line: string;
  /** Expected status, or "skipped" when the line must land in the could-not-read list. */
  expect: Status | "skipped";
  value?: number | null;
  unit?: string;
  rangeText?: string;
  rangeIssue?: LabResult["rangeIssue"];
  printedFlag?: string;
}

// Table-driven fixtures: good lines must keep working, bad lines must fail safe. The expected
// values are written from the lab-report conventions, not copied from the parser output.
const FIXTURES: Fixture[] = [
  // good lines
  { line: "Hemoglobin                13.4           g/dL        12.0 - 15.5", expect: "normal", value: 13.4, unit: "g/dL", rangeText: "12.0 - 15.5" },
  { line: "Glucose, Fasting   104   H   mg/dL   70 - 99", expect: "high", value: 104, unit: "mg/dL", rangeText: "70 - 99", printedFlag: "H" },
  { line: "LDL Cholesterol: 121 mg/dL (Ref: <100) H", expect: "high", value: 121, rangeText: "<100", printedFlag: "H" },
  { line: "Sodium 140 135-145 mmol/L", expect: "normal", value: 140, unit: "mmol/L", rangeText: "135-145" },
  { line: "Vitamin D, 25-OH | 31 | ng/mL | 30 - 100", expect: "normal", value: 31, unit: "ng/mL" },
  { line: "Vitamin B12 450 pg/mL", expect: "unknown", value: 450, rangeText: "" },
  { line: "CRP <0.3 mg/L", expect: "unknown", value: null },
  // L2: thousands separators use the same number grammar for the value and the range
  { line: "WBC 3,000 /uL 4,000 - 11,000", expect: "low", value: 3000, rangeText: "4,000 - 11,000" },
  { line: "WBC 7,500 /uL 4,000 - 11,000", expect: "normal", value: 7500, rangeText: "4,000 - 11,000" },
  // L1: decimal commas are not supported, so the line is not read at all
  { line: "Potassium 4,2 mmol/L 3,5 - 5,0", expect: "skipped" },
  { line: "Glucose 5,5 mmol/L 3,0 - 7,8", expect: "skipped" },
  { line: "Glucose 5,5 mmol/L 3.0 - 7.8", expect: "skipped" },
  { line: "Glucose 5.5 mmol/L 3,0 - 7,8", expect: "skipped" },
  // L3: a stray number or comparator is never the range
  { line: "Glucose 95 mg/dL Fasting >8h", expect: "unknown", value: 95, unit: "mg/dL", rangeText: "" },
  { line: "Glucose 9.0 H mmol/L (fasting 8-12 h) 3.9-5.5", expect: "unknown", value: 9, rangeText: "", printedFlag: "H" },
  { line: "Vitamin D 25 OH 22 ng/mL 30 - 100", expect: "skipped" },
  { line: "Vitamin D 25 OH 22 ng/mL (30 - 100)", expect: "skipped" },
  // L4: more than one range on a line is never resolved by taking the first
  { line: "Hemoglobin 12.5 g/dL M: 13.5-17.5 F: 12.0-15.5", expect: "unknown", value: 12.5, rangeText: "", rangeIssue: "sex-age" },
  { line: "Hemoglobin 13.0 g/dL F: 12.0-15.5 M: 13.5-17.5", expect: "unknown", value: 13, rangeText: "", rangeIssue: "sex-age" },
  { line: "Hemoglobin 13.0 g/dL Male 13.5-17.5 Female 12.0-15.5", expect: "unknown", rangeIssue: "sex-age" },
  { line: "Hemoglobin 13.0 g/dL 12.0-15.5 (Age 18-60)", expect: "unknown", rangeIssue: "sex-age" },
  { line: "Potassium 4.2 mmol/L (3.5-5.0) Low <3.5 High >5.0", expect: "unknown", rangeText: "", printedFlag: "", rangeIssue: "several" },
  { line: "Cholesterol 5.2 mmol/L Desirable <5.2 Borderline 5.2-6.2 High >6.2", expect: "unknown", rangeText: "", printedFlag: "", rangeIssue: "several" },
  // L5: a printed flag that disagrees with the computed status is a conflict, never "In range"
  { line: "Glucose 5.0 H mmol/L 3.9-5.5", expect: "conflict", printedFlag: "H" },
  { line: "Glucose 3.0 mmol/L 3.9-5.5 H", expect: "conflict", printedFlag: "H" },
  { line: "Glucose 9.0 L mmol/L 3.9-5.5", expect: "conflict", printedFlag: "L" },
  { line: "Glucose 9.0 H mmol/L 3.9-5.5", expect: "high", printedFlag: "H" },
];

describe("parser fixtures (good and bad inputs)", () => {
  it.each(FIXTURES)("$line", (f) => {
    const r = parseLine(f.line, 1);
    if (f.expect === "skipped") {
      expect(r).toBeNull();
      return;
    }
    expect(r).not.toBeNull();
    expect(resultStatus(r!)).toBe(f.expect);
    if (f.value !== undefined) expect(r!.value).toBe(f.value);
    if (f.unit !== undefined) expect(r!.unit).toBe(f.unit);
    if (f.rangeText !== undefined) expect(r!.rangeText).toBe(f.rangeText);
    if (f.printedFlag !== undefined) expect(r!.printedFlag).toBe(f.printedFlag);
    expect(r!.rangeIssue).toBe(f.rangeIssue ?? "");
  });
});

describe("unknown input never reported as normal", () => {
  const HOSTILE = FIXTURES.filter((f) => f.expect === "skipped" || f.expect === "unknown" || f.expect === "conflict").map((f) => f.line).concat([
    "Potassium 4,2 mmol/L (3,5 - 5,0)",
    "WBC 3.000,5 /uL 4.000 - 11.000",
    "Glucose 95 mg/dL after 8 hours 70-99 100-125",
    "Hemoglobin 12.5 g/dL F: 12.0-15.5",
    "Hemoglobin 12.5 g/dL Adults 12.0-15.5 Children 11.0-14.0",
    "Ferritin 12 ng/mL age 18-60 13-150",
    "Glucose 9.0 H mmol/L fasting 8-12 h 3.9-5.5",
    "TSH 2.1 mIU/L 0.4 - 4.0 - 6.0",
  ]);

  it("none of the hostile lines produces an In range result", () => {
    for (const line of HOSTILE) {
      const r = parseLine(line, 1);
      if (r) expect(resultStatus(r), line).not.toBe("normal");
    }
  });

  it("qualitative and unreadable lines are reported as unread, never as results", () => {
    const text = ["Urine Glucose: Positive (++)", "HIV 1/2 Antibody: Reactive", "Hepatitis B Surface Antigen: Detected", "Hemoglobin 13 g/dL 12-15"].join("\n");
    const out = parseReportText(text);
    expect(out.results).toHaveLength(1);
    expect(out.unread.map((u) => u.lineNumber)).toEqual([1, 2, 3]);
  });

  it("any In range result has a numeric value and a printed range that is present in its own source line", () => {
    // Seeded pseudo-random lines built from realistic and hostile pieces.
    let seed = 12345;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    const names = ["Glucose", "Hemoglobin", "Vitamin D 25 OH", "WBC", "Potassium", "Cholesterol"];
    const vals = ["5.0", "4,2", "3,000", "95", "12.5", "<0.3", "1,2345"];
    const mids = ["", "H", "L", "mg/dL", "mmol/L", "H mg/dL", "g/dL M:", "(fasting 8-12 h)", "Fasting >8h", "/uL", "22 ng/mL"];
    const ranges = ["", "3.9-5.5", "3,5 - 5,0", "4,000 - 11,000", "<5.2", "(70-99)", "M: 13.5-17.5 F: 12.0-15.5", ">8", "Low <3.5 High >5.0", "12-15 H"];
    for (let i = 0; i < 3000; i++) {
      const line = `${names[rnd(names.length)]} ${vals[rnd(vals.length)]} ${mids[rnd(mids.length)]} ${ranges[rnd(ranges.length)]}`;
      const r = parseLine(line, 1);
      if (!r || resultStatus(r) !== "normal") continue;
      expect(r.value, line).not.toBeNull();
      expect(r.rangeSource, line).toBe("printed");
      expect(r.sourceLine.includes(r.rangeText), line).toBe(true);
      expect(/\d,\d(?!\d\d\d(?!\d))/.test(r.sourceLine), line).toBe(false);
    }
  });

  it("an edited or cleared range never leaves a stale In range status", () => {
    const r = parseLine("Glucose 5.0 mmol/L 3.9-5.5", 1)!;
    expect(resultStatus(r)).toBe("normal");
    expect(resultStatus({ ...r, range: null })).toBe("unknown");
    expect(resultStatus({ ...r, value: null })).toBe("unknown");
  });
});

describe("number grammar is shared by values and ranges", () => {
  it("does not turn a decimal comma into a thousands separator", () => {
    expect(parseValueText("4,2")).toBeNull();
    expect(parseValueText("1,2345")).toBeNull();
    expect(parseValueText("1,250")).toBe(1250);
    expect(parseValueText("4.2")).toBe(4.2);
    expect(parseRange("4,2 - 5,0")).toBeNull();
    expect(parseRange("4,000 - 11,000")).toEqual({ low: 4000, high: 11000, lowInclusive: true, highInclusive: true });
  });
});

describe("status labels", () => {
  it("names the reason when a range is unknown or conflicts", () => {
    const sexAge = parseLine("Hemoglobin 12.5 g/dL M: 13.5-17.5 F: 12.0-15.5", 1)!;
    expect(resultStatusLabel(sexAge)).toBe("Range depends on sex/age: unknown");
    const conflict = parseLine("Glucose 5.0 H mmol/L 3.9-5.5", 1)!;
    expect(resultStatusLabel(conflict)).toMatch(/conflict/i);
    expect(resultStatusLabel(conflict)).not.toMatch(/in range/i);
  });

  it("uses the sex stated in the report text to pick a labelled range, and otherwise leaves it unknown", () => {
    const line = "Hemoglobin 12.5 g/dL M: 13.5-17.5 F: 12.0-15.5";
    const female = parseReportText(`Sex: Female\n${line}`).results[0];
    expect(female.rangeText).toBe("12.0-15.5");
    expect(resultStatus(female)).toBe("normal");
    const male = parseReportText(`Sex: M\n${line}`).results[0];
    expect(male.rangeText).toBe("13.5-17.5");
    expect(resultStatus(male)).toBe("low");
    expect(resultStatus(parseReportText(line).results[0])).toBe("unknown");
  });
});

describe("unread lines are surfaced", () => {
  it("counts only result-like skipped lines, so ordinary header lines do not raise the banner", () => {
    for (const rep of createSampleReports()) expect(parseReportText(rep.rawText).unread).toEqual([]);
    const out = parseReportText("Page 1 of 2\nPatient: Jane Doe\nLaboratory results follow\nPotassium 4,2 mmol/L 3,5 - 5,0\nResult: Negative");
    expect(out.unread.map((u) => u.lineNumber)).toEqual([4, 5]);
  });

  it("adds a question about unread lines and conflicts, without advice wording", () => {
    const text = "Glucose 5.0 H mmol/L 3.9-5.5\nHIV 1/2 Antibody: Reactive";
    const rep: Report = { id: "r", label: "L", date: "", createdAt: "", sourceName: "", rawText: text, results: parseReportText(text).results };
    const qs = generateQuestions(rep, [rep]);
    expect(qs.some((q) => /HIV 1\/2 Antibody/.test(q.text))).toBe(true);
    expect(qs.some((q) => /Glucose/.test(q.text) && /flag/i.test(q.text))).toBe(true);
    for (const q of qs) expect(q.text.trim().endsWith("?")).toBe(true);
  });

  it("the HTML export says when lines were not read and when a flag conflicts", () => {
    const text = "Glucose 5.0 H mmol/L 3.9-5.5\nHIV 1/2 Antibody: Reactive";
    const rep: Report = { id: "r", label: "L", date: "", createdAt: "", sourceName: "", rawText: text, results: parseReportText(text).results };
    const html = toHTMLReport(rep, [rep]);
    expect(html).toMatch(/not read as results/);
    expect(html).toMatch(/conflict/i);
    expect(html).toContain("Content-Security-Policy");
  });
});

describe("input size limits", () => {
  const time = (fn: () => void) => {
    const t = Date.now();
    fn();
    return Date.now() - t;
  };

  it("a line of 8,000 spaces finishes quickly", () => {
    const line = `Comment${" ".repeat(8000)}end`;
    expect(time(() => parseLine(line, 1))).toBeLessThan(500);
    expect(time(() => parseReportText(line))).toBeLessThan(500);
    const tabs = `Glucose${"\t ".repeat(4000)}5 mg/dL`;
    expect(time(() => parseReportText(tabs))).toBeLessThan(500);
  });

  it("300,000 characters finish in under 2 seconds and are refused with a flag the UI can show", () => {
    const text = "Glucose 104 mg/dL 70-99\n".repeat(13000);
    expect(text.length).toBeGreaterThan(300000);
    let out!: ReturnType<typeof parseReportText>;
    expect(time(() => (out = parseReportText(text)))).toBeLessThan(2000);
    expect(out.tooLong).toBe(true);
    expect(out.results).toEqual([]);
    expect(MAX_TEXT_CHARS).toBeLessThan(300000);
  });

  it("a long text just under the limit still parses quickly", () => {
    const text = "Glucose 104 mg/dL 70-99\n".repeat(Math.floor((MAX_TEXT_CHARS - 10) / 24));
    let out!: ReturnType<typeof parseReportText>;
    expect(time(() => (out = parseReportText(text)))).toBeLessThan(2000);
    expect(out.tooLong).toBe(false);
    expect(out.results.length).toBeGreaterThan(1000);
  });

  it("a single very long line is left unread instead of parsed", () => {
    const out = parseReportText(`Glucose 5 mg/dL ${"1 ".repeat(400)}`);
    expect(out.results).toEqual([]);
    expect(out.skippedLines).toHaveLength(1);
  });
});

describe("CSV formula guard", () => {
  it.each([
    ["=1+1", "'=1+1"],
    ["+1+1", "'+1+1"],
    ["-1+1", "'-1+1"],
    ["-1+cmd|' /C calc'!A0", "'-1+cmd|' /C calc'!A0"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\tx", "'\tx"],
    ["\rx", "'\rx"],
    ["-cmd", "'-cmd"],
    ["-5", "-5"],
    ["-5.25", "-5.25"],
    ["104", "104"],
    ["Glucose", "Glucose"],
  ])("guardCell(%j)", (input, expected) => {
    expect(guardCell(input)).toBe(expected);
  });

  it("guards the test name column of a CSV export", () => {
    const rep = createSampleReports()[0];
    const csv = toCSV([{ ...rep, results: [{ ...rep.results[0], name: "-1+cmd|' /C calc'!A0" }] }]);
    expect(csv.split("\r\n")[1]).toContain(",'-1+cmd|");
  });
});

describe("saved data that cannot be read is kept, not overwritten", () => {
  function fakeStorage(initial: Record<string, string> = {}) {
    const data = { ...initial };
    return {
      data,
      getItem: (k: string) => (k in data ? data[k] : null),
      setItem: (k: string, v: string) => {
        data[k] = v;
      },
    };
  }

  it("copies corrupt JSON to a backup key and reports it", () => {
    const s = fakeStorage({ [STORAGE_KEY]: "{this is corrupt but valuable" });
    const out = loadStored(s);
    expect(out.reports).toEqual([]);
    expect(out.problem).toMatch(/could not be read/);
    expect(s.data[BACKUP_KEY]).toBe("{this is corrupt but valuable");
    expect(s.data[STORAGE_KEY]).toBe("{this is corrupt but valuable");
  });

  it("treats a newer wrapper format as unreadable and keeps it", () => {
    const wrapper = JSON.stringify({ app: "LabLens", format: 2, reports: [{ id: "x" }] });
    const s = fakeStorage({ [STORAGE_KEY]: wrapper });
    const out = loadStored(s);
    expect(out.problem).not.toBe("");
    expect(s.data[BACKUP_KEY]).toBe(wrapper);
  });

  it("keeps a copy when some entries are malformed, and never replaces an earlier backup", () => {
    const mixed = JSON.stringify([{ id: "r1", results: [] }, 7]);
    const s = fakeStorage({ [STORAGE_KEY]: mixed, [BACKUP_KEY]: "older backup" });
    const out = loadStored(s);
    expect(out.reports).toHaveLength(1);
    expect(out.problem).toMatch(/1 saved entr/);
    expect(s.data[BACKUP_KEY]).toBe("older backup");
    expect(Object.entries(s.data).some(([k, v]) => k.startsWith(`${BACKUP_KEY}.`) && v === mixed)).toBe(true);
  });

  it("reports a failed backup instead of hiding it", () => {
    const s = fakeStorage({ [STORAGE_KEY]: "{broken" });
    s.setItem = () => {
      throw new Error("quota");
    };
    expect(loadStored(s).problem).toMatch(/copy could not be made/);
  });

  it("is silent for empty or valid storage", () => {
    expect(loadStored(fakeStorage()).problem).toBe("");
    expect(loadStored(fakeStorage({ [STORAGE_KEY]: "[]" })).problem).toBe("");
  });
});

describe("collection date", () => {
  it("leaves the date empty when the collected date is ambiguous instead of using the reported date", () => {
    expect(detectReportDate("Collected: 12/03/2024\nReported: 14/03/2024")).toBe("");
    expect(detectReportDate("Collected: 12.03.24\nReported: 2024-03-14")).toBe("");
    expect(detectReportDate("Collected: 2024-03-12\nReported: 14/03/2024")).toBe("2024-03-12");
    expect(detectReportDate("Reported: 2024-03-14")).toBe("2024-03-14");
  });
});

describe("trend direction at the threshold", () => {
  it("treats exactly 2 percent as a change in both cases, not by floating point luck", () => {
    expect(direction(100, 102)).toBe("up");
    expect(direction(5.0, 5.1)).toBe("up");
    expect(direction(100, 101.9)).toBe("stable");
    expect(direction(100, 98)).toBe("down");
  });
});
