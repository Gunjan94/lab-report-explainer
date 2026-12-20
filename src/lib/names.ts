/**
 * Maps the many ways labs print a test name to one key so the same test can be
 * followed across reports. The map is deliberately small: unknown names fall
 * back to their cleaned-up text, so nothing is ever merged by guesswork.
 */
const ALIASES: Record<string, string> = {
  hgb: "hemoglobin",
  hb: "hemoglobin",
  haemoglobin: "hemoglobin",
  hba1c: "hba1c",
  "hemoglobin a1c": "hba1c",
  "haemoglobin a1c": "hba1c",
  "glycated hemoglobin": "hba1c",
  "glycosylated hemoglobin": "hba1c",
  "a1c": "hba1c",
  "fasting glucose": "glucose fasting",
  "glucose fasting": "glucose fasting",
  "fasting blood glucose": "glucose fasting",
  fbg: "glucose fasting",
  "fasting plasma glucose": "glucose fasting",
  "ldl cholesterol": "ldl cholesterol",
  "ldl c": "ldl cholesterol",
  ldl: "ldl cholesterol",
  "ldl cholesterol calc": "ldl cholesterol",
  "ldl cholesterol calculated": "ldl cholesterol",
  "hdl cholesterol": "hdl cholesterol",
  "hdl c": "hdl cholesterol",
  hdl: "hdl cholesterol",
  "total cholesterol": "total cholesterol",
  "cholesterol total": "total cholesterol",
  cholesterol: "total cholesterol",
  triglycerides: "triglycerides",
  triglyceride: "triglycerides",
  tg: "triglycerides",
  wbc: "white blood cells",
  "white blood cell count": "white blood cells",
  "white blood cell": "white blood cells",
  "white cell count": "white blood cells",
  rbc: "red blood cells",
  "red blood cell count": "red blood cells",
  "red blood cell": "red blood cells",
  plt: "platelets",
  "platelet count": "platelets",
  hct: "hematocrit",
  haematocrit: "hematocrit",
  tsh: "tsh",
  "thyroid stimulating hormone": "tsh",
  "thyrotropin": "tsh",
  "vitamin d": "vitamin d",
  "vitamin d 25 oh": "vitamin d",
  "25 oh vitamin d": "vitamin d",
  "25 hydroxy vitamin d": "vitamin d",
  "vitamin d 25 hydroxy": "vitamin d",
  "vitamin b12": "vitamin b12",
  "cobalamin": "vitamin b12",
  alt: "alt",
  sgpt: "alt",
  "alanine aminotransferase": "alt",
  ast: "ast",
  sgot: "ast",
  "aspartate aminotransferase": "ast",
  egfr: "egfr",
  "estimated gfr": "egfr",
  bun: "urea nitrogen",
  "blood urea nitrogen": "urea nitrogen",
  "urea nitrogen": "urea nitrogen",
  creatinine: "creatinine",
  "serum creatinine": "creatinine",
};

/** Lower-cases, strips punctuation and collapses whitespace. */
export function cleanName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[,()/:;_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTestName(name: string): string {
  const cleaned = cleanName(name);
  return ALIASES[cleaned] ?? cleaned;
}

export function sameTest(a: string, b: string): boolean {
  return normalizeTestName(a) === normalizeTestName(b);
}
