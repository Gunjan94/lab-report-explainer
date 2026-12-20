import { describe, expect, it } from "vitest";
import { classify, findRangeText, formatRange, parseRange, rangePosition } from "../src/lib/ranges";
import { normalizeUnit, sameUnit } from "../src/lib/units";
import { normalizeTestName, sameTest } from "../src/lib/names";

describe("parseRange", () => {
  it("parses two-sided ranges with several dash styles and 'to'", () => {
    for (const t of ["70-99", "70 - 99", "70–99", "70 to 99", "(70 - 99)", "Ref: 70-99"]) {
      expect(parseRange(t)).toEqual({ low: 70, high: 99, lowInclusive: true, highInclusive: true });
    }
  });

  it("parses one-sided ranges with strict and inclusive comparators", () => {
    expect(parseRange("<100")).toEqual({ low: null, high: 100, lowInclusive: false, highInclusive: false });
    expect(parseRange("≤ 5.0")).toMatchObject({ high: 5, highInclusive: true });
    expect(parseRange(">50")).toMatchObject({ low: 50, lowInclusive: false, high: null });
    expect(parseRange(">= 60")).toMatchObject({ low: 60, lowInclusive: true });
  });

  it("returns null for text it cannot read, including inverted ranges", () => {
    expect(parseRange("")).toBeNull();
    expect(parseRange("negative")).toBeNull();
    expect(parseRange("99-70")).toBeNull();
  });

  it("finds a range fragment inside free text", () => {
    expect(findRangeText("mg/dL (Ref: 12.0-15.5) H")).toBe("12.0-15.5");
    expect(findRangeText("no range here")).toBeNull();
    expect(formatRange(parseRange("<100"))).toBe("<100");
  });
});

describe("classify", () => {
  const range = parseRange("70-99");
  it("flags values below, above and inside a range, inclusive at the bounds", () => {
    expect(classify(69.9, range)).toBe("low");
    expect(classify(99.1, range)).toBe("high");
    expect(classify(70, range)).toBe("normal");
    expect(classify(99, range)).toBe("normal");
  });

  it("treats strict bounds as out of range at the bound itself", () => {
    expect(classify(100, parseRange("<100"))).toBe("high");
    expect(classify(99.9, parseRange("<100"))).toBe("normal");
    expect(classify(50, parseRange(">50"))).toBe("low");
  });

  it("says unknown rather than guessing when the range or value is missing", () => {
    expect(classify(88, null)).toBe("unknown");
    expect(classify(null, range)).toBe("unknown");
    expect(classify(Number.NaN, range)).toBe("unknown");
  });

  it("places values on a range bar and returns null for open ranges", () => {
    expect(rangePosition(84.5, range)).toBeCloseTo(0.5, 5);
    expect(rangePosition(500, range)).toBe(1);
    expect(rangePosition(80, parseRange("<100"))).toBeNull();
  });
});

describe("units and names", () => {
  it("normalises equivalent unit spellings to one form", () => {
    expect(normalizeUnit("MG/DL")).toBe("mg/dL");
    expect(normalizeUnit("x10^3/uL")).toBe("10^3/µL");
    expect(normalizeUnit("K/uL")).toBe("10^3/µL");
    expect(normalizeUnit("umol/L")).toBe("µmol/L");
    expect(normalizeUnit("mL/min/1.73m2")).toBe("mL/min/1.73m²");
    expect(normalizeUnit("furlongs")).toBe("furlongs");
  });

  it("compares units after normalisation and never equates different units", () => {
    expect(sameUnit("ng/ml", "ng/mL")).toBe(true);
    expect(sameUnit("mg/dL", "mmol/L")).toBe(false);
    expect(sameUnit("", "mg/dL")).toBe(false);
  });

  it("matches the same test under different printed names", () => {
    expect(sameTest("Hgb", "Hemoglobin")).toBe(true);
    expect(sameTest("Fasting Glucose", "Glucose, Fasting")).toBe(true);
    expect(sameTest("LDL-C", "LDL Cholesterol")).toBe(true);
    expect(sameTest("Hemoglobin", "Hematocrit")).toBe(false);
    expect(normalizeTestName("Mystery Marker")).toBe("mystery marker");
  });
});
