const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?";

/** Something that looks like a numeric date, whether or not it can be read unambiguously. */
const DATE_LIKE = /\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/;

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function iso(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Finds the first unambiguous date in a string and returns it as YYYY-MM-DD, or null. */
export function findDate(text: string): string | null {
  let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (m) return iso(+m[1], +m[2], +m[3]);

  m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[ -]${MON}[ ,-]*(\\d{4})\\b`, "i").exec(text);
  if (m) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);

  m = new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "i").exec(text);
  if (m) return iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);

  m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/.exec(text);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    // Only accept numeric dates that can be read one way. 03/04/2024 is ambiguous, so it is left for the user.
    if (a > 12 && b <= 12) return iso(+m[3], b, a);
    if (b > 12 && a <= 12) return iso(+m[3], a, b);
    if (a === b) return iso(+m[3], a, b);
    return null;
  }
  return null;
}

/**
 * Detects the collection date of a report. Lines mentioning collection, sampling or specimens win over
 * generic report dates; birth dates are ignored. Returns "" when no clear date exists.
 */
export function detectReportDate(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => !/birth|\bdob\b/i.test(l));
  const tiers = [/collect|drawn|specimen|sampl|received/i, /report|date|test/i];
  for (const [i, tier] of tiers.entries()) {
    for (const line of lines) {
      if (!tier.test(line)) continue;
      const d = findDate(line);
      if (d) return d;
      // A collection line with a date that cannot be read one way must not fall through to the report date.
      if (i === 0 && DATE_LIKE.test(line)) return "";
    }
  }
  return "";
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return "Date not set";
  const [y, m, d] = isoDate.split("-").map(Number);
  const mon = MONTH_NAMES[m - 1];
  if (!mon || !y || !d) return isoDate;
  return `${d} ${mon} ${y}`;
}
