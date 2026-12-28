import { useEffect, useMemo, useState } from "react";
import { EmptyState, RangeBar, ReportSelect, StatusBadge, UnreadBanner, countStatuses } from "../components/common";
import type { ReportsApi } from "../hooks/useReports";
import { conflictNote, provenanceText, resultStatusLabel } from "../lib/export";
import { applyEdit, blankResult, parseReportText, type ResultEdit } from "../lib/parser";
import { resultStatus } from "../lib/ranges";
import type { LabResult, Report, Status } from "../lib/types";

type Filter = "all" | "out" | "normal" | "unknown" | "conflict";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "out", label: "Outside range" },
  { id: "normal", label: "In range" },
  { id: "unknown", label: "Range unknown" },
  { id: "conflict", label: "Conflicts" },
];

function matches(filter: Filter, s: Status): boolean {
  if (filter === "all") return true;
  if (filter === "out") return s === "high" || s === "low";
  return filter === s;
}

export function ReviewView({ api, goReports }: { api: ReportsApi; goReports: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [focusLine, setFocusLine] = useState(0);
  const report = api.active;

  const parsed = useMemo(() => (report ? parseReportText(report.rawText) : null), [report]);
  const skipped = parsed?.skippedLines ?? [];
  const unread = parsed?.unread ?? [];

  useEffect(() => {
    if (focusLine > 0) document.getElementById(`src-line-${focusLine}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusLine]);

  if (!report) {
    return (
      <div className="view">
        <EmptyState title="No report to review yet">
          <p>Add a report or load the samples first.</p>
          <button className="btn btn-primary" onClick={goReports}>
            Go to Reports
          </button>
        </EmptyState>
      </div>
    );
  }

  const counts = countStatuses(report.results);
  const edit = (id: string, e: ResultEdit) => api.updateReport(report.id, (r) => ({ ...r, results: r.results.map((x) => (x.id === id ? applyEdit(x, e) : x)) }));
  const remove = (id: string) => api.updateReport(report.id, (r) => ({ ...r, results: r.results.filter((x) => x.id !== id) }));
  const addRow = () => api.updateReport(report.id, (r) => ({ ...r, results: [...r.results, blankResult()] }));
  const patch = (p: Partial<Report>) => api.updateReport(report.id, (r) => ({ ...r, ...p }));

  const rows = report.results.filter((r) => matches(filter, resultStatus(r)));
  const usedLines = new Set(report.results.map((r) => r.lineNumber).filter((n) => n > 0));
  const lines = report.rawText.split("\n");

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Review extracted results</h1>
          <p className="muted">Every value below can be edited. Check it against the source line before relying on it.</p>
        </div>
        <ReportSelect id="review-report" reports={api.sorted} value={report.id} onChange={api.setActiveId} />
      </div>

      <div className="row meta-row">
        <label className="field grow" htmlFor="rv-label">
          <span>Label</span>
          <input id="rv-label" value={report.label} onChange={(e) => patch({ label: e.target.value })} />
        </label>
        <label className="field" htmlFor="rv-date">
          <span>Collection date</span>
          <input id="rv-date" type="date" value={report.date} onChange={(e) => patch({ date: e.target.value })} />
        </label>
      </div>
      {!report.date && <p className="note note-warn">This report has no date, so it is left out of trends.</p>}

      <UnreadBanner lines={unread} tooLong={parsed?.tooLong} />

      <div className="tiles" aria-label="Summary">
        <div className="tile tile-out" data-testid="tile-out">
          <span className="tile-num">{counts.out}</span>
          <span>Outside printed range</span>
          <small>
            {counts.high} high · {counts.low} low
          </small>
        </div>
        <div className="tile tile-normal" data-testid="tile-normal">
          <span className="tile-num">{counts.normal}</span>
          <span>In range</span>
        </div>
        <div className="tile tile-unknown" data-testid="tile-unknown">
          <span className="tile-num">{counts.unknown}</span>
          <span>Range unknown</span>
          <small>No usable range, so no judgement</small>
        </div>
        <div className="tile tile-conflict" data-testid="tile-conflict">
          <span className="tile-num">{counts.conflict}</span>
          <span>Conflicts with lab flag</span>
          <small>Printed flag and range disagree</small>
        </div>
        <div className="tile tile-unread" data-testid="tile-unread">
          <span className="tile-num">{unread.length}</span>
          <span>Lines not read</span>
          <small>Not counted above, check the source</small>
        </div>
      </div>

      <div className="chips" role="group" aria-label="Filter results">
        {FILTERS.map((f) => (
          <button key={f.id} className={`chip ${filter === f.id ? "is-on" : ""}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table className="results stack" data-testid="results-table">
          <thead>
            <tr>
              <th>Test</th>
              <th>Result</th>
              <th>Unit</th>
              <th>Reference range</th>
              <th>Status</th>
              <th>Source line</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <ResultRow key={r.id} r={r} edit={edit} remove={remove} onFocusLine={setFocusLine} active={focusLine === r.lineNumber && r.lineNumber > 0} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted center">
                  No results match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row">
        <button className="btn btn-secondary" onClick={addRow}>
          Add a result by hand
        </button>
      </div>

      <details className="source-panel" open>
        <summary>Source text ({lines.length} lines)</summary>
        <p className="muted small">
          Teal lines became results. Grey lines were not recognised ({skipped.length}). Nothing is hidden: if a result is missing, add it above.
        </p>
        <ul className="source-lines">
          {lines.map((line, i) => {
            const n = i + 1;
            const cls = n === focusLine ? "is-focus" : usedLines.has(n) ? "is-used" : "";
            return (
              <li key={n} id={`src-line-${n}`} className={cls}>
                <span className="ln" aria-label={`Line ${n}`}>{n}</span>
                <code>{line || "\u00a0"}</code>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

function ResultRow({
  r,
  edit,
  remove,
  onFocusLine,
  active,
}: {
  r: LabResult;
  edit: (id: string, e: ResultEdit) => void;
  remove: (id: string) => void;
  onFocusLine: (n: number) => void;
  active: boolean;
}) {
  const status = resultStatus(r);
  const label = r.name || "new row";
  return (
    <tr className={`row-${status} ${active ? "is-active" : ""}`} data-testid="result-row" data-status={status}>
      <td data-label="Test">
        <input aria-label={`Test name, ${label}`} value={r.name} onChange={(e) => edit(r.id, { name: e.target.value })} placeholder="Test name" />
      </td>
      <td data-label="Result">
        <input
          aria-label={`Value, ${label}`}
          className="num"
          value={r.valueText}
          onChange={(e) => edit(r.id, { valueText: e.target.value })}
          inputMode="decimal"
        />
        {r.valueText && r.value === null && <div className="hint">Not a plain number</div>}
      </td>
      <td data-label="Unit">
        <input aria-label={`Unit, ${label}`} className="unit" value={r.unit} onChange={(e) => edit(r.id, { unit: e.target.value })} />
      </td>
      <td data-label="Reference range">
        <input
          aria-label={`Reference range, ${label}`}
          value={r.rangeText}
          onChange={(e) => edit(r.id, { rangeText: e.target.value })}
          placeholder="Not printed"
        />
        <div className={`prov prov-${r.rangeSource}`} data-testid="provenance">
          {provenanceText(r)}
        </div>
      </td>
      <td data-label="Status">
        <StatusBadge status={status} label={resultStatusLabel(r)} />
        <RangeBar value={r.value} range={r.range} status={status} />
        {status === "conflict" ? (
          <div className="hint hint-conflict" role="alert">
            {conflictNote(r)}
          </div>
        ) : (
          r.printedFlag && <div className="hint">Lab printed “{r.printedFlag}”</div>
        )}
        {status === "unknown" && r.rangeIssue && <div className="hint">Enter the range that applies to you in the Reference range box.</div>}
      </td>
      <td className="src" data-label="Source line">
        {r.sourceLine ? (
          <button className="linkish" onClick={() => onFocusLine(r.lineNumber)} aria-label={`Show line ${r.lineNumber} in source text`}>
            <span className="lineno">L{r.lineNumber}</span>
            <code>{r.sourceLine}</code>
          </button>
        ) : (
          <span className="muted small">Entered by you</span>
        )}
      </td>
      <td>
        <button className="btn btn-ghost btn-sm" onClick={() => remove(r.id)} aria-label={`Remove ${label}`}>
          Remove
        </button>
      </td>
    </tr>
  );
}
