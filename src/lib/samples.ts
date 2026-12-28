import { parseReportText } from "./parser";
import { makeId } from "./ids";
import type { Report } from "./types";

/** Fictional demo data. No real person or laboratory is represented. */
export const SAMPLE_TEXTS: { label: string; date: string; text: string }[] = [
  {
    label: "Sample report A",
    date: "2024-03-12",
    text: `SAMPLE DIAGNOSTICS LABORATORY (FICTIONAL DEMO DATA)
Patient: Sample Patient    Age: 38 years
Collected: 2024-03-12      Reported: 2024-03-13

TEST                      RESULT   FLAG  UNIT        REFERENCE RANGE
Hemoglobin                13.4           g/dL        12.0 - 15.5
White Blood Cell Count    6.8            10^3/uL     4.0 - 11.0
Platelet Count            245            10^3/uL     150 - 400
Glucose, Fasting          104      H     mg/dL       70 - 99
HbA1c                     5.9      H     %           4.0 - 5.6
Total Cholesterol         212      H     mg/dL       <200
LDL Cholesterol           138      H     mg/dL       <100
HDL Cholesterol           52             mg/dL       >50
Triglycerides             140            mg/dL       <150
TSH                       2.1            mIU/L       0.4 - 4.0
Vitamin D, 25-OH          22       L     ng/mL       30 - 100
Creatinine                0.8            mg/dL       0.6 - 1.1
Ferritin                  22             ng/mL       13 - 150
Vitamin B12               450            pg/mL

Page 1 of 1
This is fictional sample data for software demonstration only. Ranges are illustrative, not clinical reference ranges.`,
  },
  {
    label: "Sample report B",
    date: "2024-09-05",
    text: `SAMPLE DIAGNOSTICS LABORATORY (FICTIONAL DEMO DATA)
Patient: Sample Patient
Specimen collected: 05 Sep 2024

Hgb: 12.6 g/dL (Ref: 12.0-15.5)
WBC: 7.2 x10^3/uL (Ref: 4.0-11.0)
Platelet Count: 252 x10^3/uL (Ref: 150-400)
Fasting Glucose: 98 mg/dL (Ref: 70-99)
HbA1c: 5.7 % (Ref: 4.0-5.6) H
Total Cholesterol: 198 mg/dL (Ref: <200)
LDL Cholesterol: 121 mg/dL (Ref: <100) H
HDL Cholesterol: 55 mg/dL (Ref: >50)
Triglycerides: 155 mg/dL (Ref: <150) H
TSH: 2.4 mIU/L (Ref: 0.4-4.0)
Vitamin D, 25-OH: 26 ng/mL (Ref: 30-100) L
Creatinine: 0.9 mg/dL (Ref: 0.6-1.1)
Ferritin: 17 ng/mL (Ref: 13-150)
Vitamin B12: 470 pg/mL

Fictional sample data for software demonstration only. Ranges are illustrative, not clinical reference ranges.`,
  },
  {
    label: "Sample report C",
    date: "2025-02-18",
    text: `SAMPLE DIAGNOSTICS LABORATORY (FICTIONAL DEMO DATA)
Patient: Sample Patient
Date collected: February 18, 2025

Hemoglobin | 11.8 | g/dL | 12.0 - 15.5 | L
White Blood Cell Count | 7.9 | 10^3/uL | 4.0 - 11.0
Platelet Count | 260 | 10^3/uL | 150 - 400
Glucose, Fasting | 94 | mg/dL | 70 - 99
HbA1c | 5.5 | % | 4.0 - 5.6
Total Cholesterol | 189 | mg/dL | <200
LDL Cholesterol | 104 | mg/dL | <100 | H
HDL Cholesterol | 58 | mg/dL | >50
Triglycerides | 132 | mg/dL | <150
TSH | 2.2 | mIU/L | 0.4 - 4.0
Vitamin D, 25-OH | 31 | ng/mL | 30 - 100
Creatinine | 74 | umol/L | 53 - 97
Ferritin | 12 | ng/mL
Vitamin B12 | 480 | pg/mL
CRP | <0.3 | mg/L

Fictional sample data for software demonstration only. Ranges are illustrative, not clinical reference ranges.`,
  },
];

export function createSampleReports(): Report[] {
  return SAMPLE_TEXTS.map((s, i) => ({
    id: makeId("rep"),
    label: s.label,
    date: s.date,
    createdAt: new Date(Date.UTC(2025, 0, 1, 0, 0, i)).toISOString(),
    sourceName: "Built-in sample",
    rawText: s.text,
    results: parseReportText(s.text).results,
    sample: true,
  }));
}
