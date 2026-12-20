/** Canonical spellings keyed by lower-case, whitespace-free input. */
const CANONICAL: Record<string, string> = {
  "mg/dl": "mg/dL",
  "g/dl": "g/dL",
  "g/l": "g/L",
  "mg/l": "mg/L",
  "ug/dl": "µg/dL",
  "µg/dl": "µg/dL",
  "mcg/dl": "µg/dL",
  "ug/l": "µg/L",
  "µg/l": "µg/L",
  "ng/ml": "ng/mL",
  "ng/dl": "ng/dL",
  "pg/ml": "pg/mL",
  "mmol/l": "mmol/L",
  "umol/l": "µmol/L",
  "µmol/l": "µmol/L",
  "nmol/l": "nmol/L",
  "pmol/l": "pmol/L",
  "meq/l": "mEq/L",
  "iu/l": "IU/L",
  "u/l": "U/L",
  "miu/l": "mIU/L",
  "uiu/ml": "µIU/mL",
  "µiu/ml": "µIU/mL",
  "miu/ml": "mIU/mL",
  "fl": "fL",
  "pg": "pg",
  "%": "%",
  "sec": "s",
  "s": "s",
  "mm/hr": "mm/h",
  "mm/h": "mm/h",
  "ml/min/1.73m2": "mL/min/1.73m²",
  "ml/min/1.73m^2": "mL/min/1.73m²",
  "ml/min/1.73m²": "mL/min/1.73m²",
  // Cell counts are printed in many equivalent spellings.
  "x10^3/ul": "10^3/µL",
  "10^3/ul": "10^3/µL",
  "10*3/ul": "10^3/µL",
  "x10*3/ul": "10^3/µL",
  "x10e3/ul": "10^3/µL",
  "k/ul": "10^3/µL",
  "x10^3/µl": "10^3/µL",
  "10^3/µl": "10^3/µL",
  "x10^6/ul": "10^6/µL",
  "10^6/ul": "10^6/µL",
  "m/ul": "10^6/µL",
  "x10^6/µl": "10^6/µL",
  "x10^9/l": "10^9/L",
  "10^9/l": "10^9/L",
  "x10^12/l": "10^12/L",
  "10^12/l": "10^12/L",
  "/ul": "/µL",
  "/µl": "/µL",
};

/** Returns a canonical unit spelling. Unknown units are returned tidied but otherwise unchanged. */
export function normalizeUnit(raw: string): string {
  const tidy = raw.trim().replace(/μ/g, "µ").replace(/\s+/g, " ");
  if (!tidy) return "";
  const key = tidy.replace(/\s+/g, "").toLowerCase();
  return CANONICAL[key] ?? tidy;
}

/** True when two unit strings denote the same unit after normalization. */
export function sameUnit(a: string, b: string): boolean {
  return normalizeUnit(a).toLowerCase() === normalizeUnit(b).toLowerCase();
}

/**
 * Matches a unit token at the start of text. Used by the parser to separate a unit
 * from the reference range that follows it.
 */
export const UNIT_TOKEN =
  /^(x?10[\^*e]?\d+\s*\/\s*[A-Za-zµμ]+|[A-Za-zµμ%][A-Za-zµμ0-9.%^²]*(?:\/[A-Za-zµμ0-9.%^²]+)*|\/[A-Za-zµμ]+)/;
