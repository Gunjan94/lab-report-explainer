import type { ReactNode } from "react";
import { DISCLAIMER_LONG, DISCLAIMER_SHORT, PRIVACY_NOTE } from "../lib/disclaimer";
import { STATUS_LABEL } from "../lib/export";
import { rangePosition } from "../lib/ranges";
import type { LabResult, ParsedRange, Report, Status } from "../lib/types";
import { formatDate } from "../lib/dates";
import { classify } from "../lib/ranges";

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#0f766e" />
      <circle cx="17.5" cy="17.5" r="9" fill="none" stroke="#fff" strokeWidth="3" />
      <path d="M9.5 17.5h4l2.5-4 3 8 2.5-4h4" fill="none" stroke="#ff8a78" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24.5 24.5 32 32" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}

export function DisclaimerBar() {
  return (
    <div className="disclaimer-bar" role="note" data-testid="disclaimer">
      <strong>{DISCLAIMER_SHORT}</strong>
      <span> LabLens does not diagnose, treat or recommend anything. Ask your doctor what your results mean.</span>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <p>{DISCLAIMER_LONG}</p>
      <p>{PRIVACY_NOTE}</p>
    </footer>
  );
}

const ICON: Record<Status, string> = { high: "▲", low: "▼", normal: "✓", unknown: "?" };

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`badge badge-${status}`} data-status={status}>
      <span aria-hidden="true">{ICON[status]}</span> {STATUS_LABEL[status]}
    </span>
  );
}

/** Where a value sits relative to a two-sided range. Open or missing ranges show a dashed "unknown" bar. */
export function RangeBar({ value, range, status }: { value: number | null; range: ParsedRange | null; status: Status }) {
  const pos = rangePosition(value, range);
  if (pos === null) {
    return <div className="rangebar rangebar-empty" aria-hidden="true" />;
  }
  return (
    <div className={`rangebar rangebar-${status}`} aria-hidden="true">
      <span className="rangebar-zone" />
      <span className="rangebar-dot" style={{ left: `${pos * 100}%` }} />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <svg viewBox="0 0 120 60" width="120" height="60" aria-hidden="true">
        <path d="M2 40h26l10-26 14 40 12-30 8 16h46" fill="none" stroke="#14b8a6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="52" cy="54" r="0" />
      </svg>
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function countStatuses(results: LabResult[]) {
  const c = { out: 0, high: 0, low: 0, normal: 0, unknown: 0 };
  for (const r of results) {
    const s = classify(r.value, r.range);
    c[s]++;
  }
  c.out = c.high + c.low;
  return c;
}

export function StackBar({ results }: { results: LabResult[] }) {
  const c = countStatuses(results);
  const total = Math.max(1, results.length);
  return (
    <div className="stackbar" role="img" aria-label={`${c.out} outside range, ${c.normal} in range, ${c.unknown} range unknown`}>
      <span className="seg seg-out" style={{ width: `${(c.out / total) * 100}%` }} />
      <span className="seg seg-normal" style={{ width: `${(c.normal / total) * 100}%` }} />
      <span className="seg seg-unknown" style={{ width: `${(c.unknown / total) * 100}%` }} />
    </div>
  );
}

export function reportOptionLabel(r: Report): string {
  return `${r.label} · ${formatDate(r.date)}`;
}

export function ReportSelect({ reports, value, onChange, id }: { reports: Report[]; value: string; onChange: (id: string) => void; id: string }) {
  return (
    <label className="field" htmlFor={id}>
      <span>Report</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {reports.map((r) => (
          <option key={r.id} value={r.id}>
            {reportOptionLabel(r)}
          </option>
        ))}
      </select>
    </label>
  );
}
