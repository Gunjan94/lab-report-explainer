import { formatDate } from "./dates";
import { DISCLAIMER_LONG, DISCLAIMER_SHORT } from "./disclaimer";
import { generateQuestions, GROUP_TITLES, type QuestionGroup } from "./questions";
import { resultStatus } from "./ranges";
import { parseReportText } from "./parser";
import { buildSeries, describeDirection, describeMovement } from "./trends";
import { normalizeTestName } from "./names";
import type { LabResult, Report, Status } from "./types";

export const STATUS_LABEL: Record<Status, string> = {
  high: "High",
  low: "Low",
  normal: "In range",
  unknown: "Range unknown",
  conflict: "Conflicts with lab flag",
};

/** The status text for a result. A line with several candidate ranges says why its range is unknown. */
export function resultStatusLabel(r: LabResult): string {
  const st = resultStatus(r);
  if (st === "unknown" && r.rangeIssue === "sex-age") return "Range depends on sex/age: unknown";
  if (st === "unknown" && r.rangeIssue === "several") return "Several ranges on this line: unknown";
  return STATUS_LABEL[st];
}

/** Explains a conflict between the lab's printed flag and the status computed from the printed range. */
export function conflictNote(r: LabResult): string {
  return `The lab printed “${r.printedFlag}” but the range LabLens read (${r.rangeText || "none"}) gives a different result. Check the source line.`;
}

export function provenanceText(r: LabResult): string {
  if (r.rangeSource === "printed") return `Printed on report${r.lineNumber ? `, line ${r.lineNumber}` : ""}`;
  if (r.rangeSource === "manual") return r.range ? "Entered by you" : "Entered by you, could not be read";
  if (r.rangeIssue === "sex-age") return "Not chosen: the line has ranges for different sexes or ages";
  if (r.rangeIssue === "several") return "Not chosen: the line has more than one range";
  return "No range printed";
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Neutralises spreadsheet formula injection: any cell that starts with = + - @ tab or CR gets a leading apostrophe, except a plain number. */
export function guardCell(text: string): string {
  if (/^[+-]?\d+(\.\d+)?$/.test(text)) return text;
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function csvCell(text: string): string {
  const g = guardCell(text);
  return /[",\r\n]/.test(g) ? `"${g.replace(/"/g, '""')}"` : g;
}

export const CSV_HEADER = [
  "report",
  "report_date",
  "test",
  "value",
  "unit",
  "status",
  "reference_range",
  "range_source",
  "printed_flag",
  "source_line_number",
  "source_line",
];

export function toCSV(reports: Report[]): string {
  const rows: string[][] = [CSV_HEADER];
  for (const rep of reports) {
    for (const r of rep.results) {
      rows.push([
        rep.label,
        rep.date,
        r.name,
        r.valueText,
        r.unit,
        resultStatusLabel(r),
        r.rangeText,
        r.rangeSource,
        r.printedFlag,
        r.lineNumber ? String(r.lineNumber) : "",
        r.sourceLine,
      ]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function toJSON(reports: Report[], exportedAt = new Date().toISOString()): string {
  return JSON.stringify(
    {
      app: "LabLens",
      format: 1,
      disclaimer: DISCLAIMER_LONG,
      exportedAt,
      reports: reports.map((rep) => ({
        ...rep,
        results: rep.results.map((r) => ({ ...r, status: resultStatus(r) })),
      })),
    },
    null,
    2,
  );
}

const REPORT_CSS = `
body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#0b2e33;margin:0;background:#f3faf9}
main{max-width:980px;margin:0 auto;padding:24px}
h1{margin:0 0 4px}h2{margin-top:28px;color:#0f766e}
.notice{background:#fff3f1;border:1px solid #f26b5b;border-radius:10px;padding:12px 16px;margin:16px 0;font-weight:600}
table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid #cfe3e0;padding:8px 10px;text-align:left;vertical-align:top;font-size:14px}
th{background:#e3f3f1}
.s-high,.s-low,.s-conflict{color:#b42318;font-weight:700}.s-normal{color:#0f766e;font-weight:700}.s-unknown{color:#475467;font-weight:700}
code{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#344054}
li{margin:6px 0}.meta{color:#475467}
@media print{body{background:#fff}}
`;

/** Self-contained HTML report for one report, including trends and doctor questions. All user text is escaped. */
export function toHTMLReport(report: Report, allReports: Report[]): string {
  const e = escapeHtml;
  const counts = { high: 0, low: 0, normal: 0, unknown: 0, conflict: 0 };
  for (const r of report.results) counts[resultStatus(r)]++;
  const unread = parseReportText(report.rawText).unread;

  const rows = report.results
    .map((r) => {
      const st = resultStatus(r);
      const note = st === "conflict" ? `<br><span class="meta">${e(conflictNote(r))}</span>` : "";
      return `<tr><td>${e(r.name)}</td><td>${e(r.valueText)} ${e(r.unit)}</td><td class="s-${st}">${e(resultStatusLabel(r))}${note}</td><td>${e(r.rangeText || "Unknown")}</td><td>${e(provenanceText(r))}</td><td><code>${e(r.sourceLine || "(entered by you)")}</code></td></tr>`;
    })
    .join("\n");

  const keys = new Set(report.results.map((r) => normalizeTestName(r.name)));
  const trendRows = buildSeries(allReports)
    .filter((s) => keys.has(s.key) && s.points.length + s.excluded.length >= 2)
    .map((s) => {
      const vals = s.points.map((p) => `${e(formatDate(p.date))}: ${p.value}`).join("; ");
      return `<tr><td>${e(s.name)}</td><td>${e(s.unit)}</td><td>${vals}</td><td>${e(describeDirection(s))} ${s.unitConflict ? "" : e(describeMovement(s.movement))}</td></tr>`;
    })
    .join("\n");

  const questions = generateQuestions(report, allReports);
  const groups = (Object.keys(GROUP_TITLES) as QuestionGroup[])
    .map((g) => {
      const items = questions.filter((q) => q.group === g);
      if (items.length === 0) return "";
      return `<h3>${e(GROUP_TITLES[g])}</h3><ul>${items.map((q) => `<li>${e(q.text)}<br><span class="meta">${e(q.evidence)}</span></li>`).join("")}</ul>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>LabLens report: ${e(report.label)}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${REPORT_CSS}</style></head>
<body><main>
<h1>LabLens report</h1>
<p class="meta">${e(report.label)} &middot; ${e(formatDate(report.date))} &middot; source: ${e(report.sourceName || "pasted text")}</p>
<div class="notice">${e(DISCLAIMER_SHORT)} ${e(DISCLAIMER_LONG)}</div>
<p><strong>${counts.high + counts.low}</strong> outside the printed range (${counts.high} high, ${counts.low} low), <strong>${counts.normal}</strong> in range, <strong>${counts.unknown}</strong> with range unknown, <strong>${counts.conflict}</strong> conflicting with the lab flag.</p>
${unread.length ? `<div class="notice">${unread.length} line${unread.length === 1 ? " was" : "s were"} not read as results, and may include qualitative results such as Positive, Reactive or Detected. Check the source report: ${unread.map((u) => `line ${u.lineNumber}: ${e(u.text)}`).join("; ")}</div>` : ""}
<h2>Results</h2>
<table><thead><tr><th>Test</th><th>Result</th><th>Status</th><th>Reference range</th><th>Range provenance</th><th>Source line</th></tr></thead><tbody>
${rows}
</tbody></table>
<h2>Changes across saved reports</h2>
${trendRows ? `<table><thead><tr><th>Test</th><th>Unit</th><th>Values by date</th><th>Summary</th></tr></thead><tbody>${trendRows}</tbody></table>` : "<p>No test in this report appears in more than one dated report.</p>"}
<h2>Questions to ask your doctor</h2>
${groups}
<div class="notice">${e(DISCLAIMER_SHORT)} Ask your doctor what these results mean for you.</div>
</main></body></html>`;
}

/** Triggers a browser download of text content. */
export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
