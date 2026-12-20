import { describe, expect, it } from "vitest";
import { buildSeries, direction, rangeMovement } from "../src/lib/trends";
import { createSampleReports } from "../src/lib/samples";
import { generateQuestions } from "../src/lib/questions";
import { escapeHtml, guardCell, toCSV, toHTMLReport, toJSON } from "../src/lib/export";
import { itemsToLines } from "../src/lib/pdf";
import { sanitizeReports } from "../src/lib/storage";
import { parseLine } from "../src/lib/parser";
import type { Report } from "../src/lib/types";

const samples = createSampleReports();
const find = (name: string) => buildSeries(samples).find((s) => s.name.toLowerCase().includes(name))!;

describe("trends", () => {
  it("builds a dated series across reports, matching aliases like Hgb and Hemoglobin", () => {
    const hb = find("hemoglobin");
    expect(hb.points.map((p) => p.value)).toEqual([13.4, 12.6, 11.8]);
    expect(hb.points.map((p) => p.date)).toEqual(["2024-03-12", "2024-09-05", "2025-02-18"]);
    expect(hb.direction).toBe("down");
    expect(hb.movement).toBe("left-range");
    expect(hb.points.map((p) => p.status)).toEqual(["normal", "normal", "low"]);
  });

  it("sorts by date even when reports are stored out of order", () => {
    const shuffled = [samples[2], samples[0], samples[1]];
    expect(buildSeries(shuffled).find((s) => s.key === "hba1c")!.points.map((p) => p.value)).toEqual([5.9, 5.7, 5.5]);
  });

  it("does not convert units: differing units are excluded and flagged", () => {
    const cr = find("creatinine");
    expect(cr.unitConflict).toBe(true);
    expect(cr.unit).toBe("µmol/L");
    expect(cr.points).toHaveLength(1);
    expect(cr.excluded).toHaveLength(2);
    expect(cr.direction).toBe("incomparable");
  });

  it("keeps a result with an unknown range as unknown inside a series", () => {
    const fer = find("ferritin");
    expect(fer.points.map((p) => p.status)).toEqual(["normal", "normal", "unknown"]);
    expect(fer.movement).toBe("unclear");
  });

  it("classifies change direction with a 2% stable band and range movement", () => {
    expect(direction(100, 101)).toBe("stable");
    expect(direction(100, 103)).toBe("up");
    expect(direction(100, 90)).toBe("down");
    expect(rangeMovement("high", "normal")).toBe("entered-range");
    expect(rangeMovement("high", "low")).toBe("stayed-out-of-range");
  });

  it("ignores reports with no date", () => {
    const undated: Report = { ...samples[0], id: "x", date: "" };
    expect(buildSeries([undated])).toHaveLength(0);
  });
});

describe("questions", () => {
  it("asks about out-of-range, unknown-range and changed results with evidence", () => {
    const qs = generateQuestions(samples[2], samples);
    const groups = new Set(qs.map((q) => q.group));
    expect(groups).toEqual(new Set(["out-of-range", "unknown-range", "trend", "general"]));
    expect(qs.some((q) => q.group === "out-of-range" && /Hemoglobin/.test(q.text) && /below/.test(q.text))).toBe(true);
    expect(qs.some((q) => q.group === "unknown-range" && /Ferritin/.test(q.text))).toBe(true);
    expect(qs.some((q) => q.group === "trend" && /different units/.test(q.text))).toBe(true);
  });

  it("never contains diagnosis, treatment, supplement or dosage language", () => {
    const banned = /diagnos|treat|therap|supplement|dosage|\bdose\b|\btake\b|prescri|medicat|\bcure\b|you have|you should/i;
    for (const rep of samples) {
      for (const q of generateQuestions(rep, samples)) {
        expect(q.text, q.text).not.toMatch(banned);
        expect(q.text.trim().endsWith("?"), q.text).toBe(true);
      }
    }
  });
});

describe("export", () => {
  const evil = parseLine("Glucose 5 mg/dL 1-10", 1)!;
  const report: Report = { ...samples[0], label: "<b>x</b>", results: [{ ...evil, name: "<img src=x onerror=alert(1)>", sourceLine: "<script>alert(1)</script>" }] };

  it("escapes every user-controlled string in the HTML report", () => {
    const html = toHTMLReport(report, [report]);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(escapeHtml(`a&b"c'd`)).toBe("a&amp;b&quot;c&#39;d");
  });

  it("states the educational disclaimer in the HTML report", () => {
    expect(toHTMLReport(samples[0], samples)).toMatch(/Educational only\. Not medical advice\./);
  });

  it("writes CSV with provenance columns, quoting and formula guarding", () => {
    const csv = toCSV([{ ...samples[0], results: [{ ...samples[0].results[0], name: "=HYPERLINK(\"x\")", sourceLine: "a,b" }] }]);
    const [header, row] = csv.split("\r\n");
    expect(header).toContain("range_source");
    expect(row).toContain("'=HYPERLINK(\"\"x\"\")");
    expect(row).toContain('"a,b"');
    expect(guardCell("-5")).toBe("-5");
    expect(guardCell("-cmd")).toBe("'-cmd");
  });

  it("writes JSON that round-trips through validation with statuses", () => {
    const parsed = JSON.parse(toJSON(samples, "2025-01-01T00:00:00.000Z"));
    expect(parsed.app).toBe("LabLens");
    expect(parsed.disclaimer).toMatch(/not medical advice/i);
    expect(parsed.reports[0].results[0].status).toBe("normal");
    const back = sanitizeReports(parsed.reports);
    expect(back[0].results[0].range).toEqual(samples[0].results[0].range);
  });
});

describe("storage validation and PDF line rebuilding", () => {
  it("drops malformed stored data instead of crashing", () => {
    expect(sanitizeReports("nope")).toEqual([]);
    const out = sanitizeReports([{ id: "r1", date: "garbage", results: [{ id: "a", rangeText: "1-5", value: 3 }, { nope: true }] }, 7]);
    expect(out).toHaveLength(1);
    expect(out[0].date).toBe("");
    expect(out[0].results).toHaveLength(1);
    expect(out[0].results[0].range).toMatchObject({ low: 1, high: 5 });
  });

  it("groups PDF text items into lines and turns wide gaps into column spaces", () => {
    const lines = itemsToLines([
      { str: "Glucose", x: 10, y: 700, width: 40 },
      { str: "98", x: 150, y: 700.5, width: 10 },
      { str: "mg/dL", x: 200, y: 700, width: 30 },
      { str: "TEST", x: 10, y: 720, width: 24 },
    ]);
    expect(lines).toEqual(["TEST", "Glucose   98   mg/dL"]);
  });
});
