import { useMemo, useState } from "react";
import { EmptyState, StatusBadge } from "../components/common";
import { Sparkline, TrendChart } from "../components/TrendChart";
import type { ReportsApi } from "../hooks/useReports";
import { formatDate } from "../lib/dates";
import { buildSeries, describeDirection, describeMovement, seriesWithHistory } from "../lib/trends";
import { DISCLAIMER_SHORT } from "../lib/disclaimer";

export function TrendsView({ api, goReports }: { api: ReportsApi; goReports: () => void }) {
  const all = useMemo(() => buildSeries(api.reports), [api.reports]);
  const series = useMemo(() => seriesWithHistory(all), [all]);
  const [selectedKey, setSelectedKey] = useState("");
  const undated = api.reports.filter((r) => !r.date).length;

  if (series.length === 0) {
    return (
      <div className="view">
        <EmptyState title="Trends need at least two dated reports">
          <p>Save two or more reports with collection dates that share a test, or load the three sample reports.</p>
          <div className="row center-row">
            <button className="btn btn-primary" onClick={api.loadSamples}>
              Load sample reports
            </button>
            <button className="btn btn-secondary" onClick={goReports}>
              Add a report
            </button>
          </div>
          {undated > 0 && <p className="note note-warn">{undated} saved report(s) have no date and are left out.</p>}
        </EmptyState>
      </div>
    );
  }

  const selected = series.find((s) => s.key === selectedKey) ?? series[0];
  const outNow = (s: (typeof series)[number]) => {
    const last = s.points[s.points.length - 1];
    return last && (last.status === "high" || last.status === "low");
  };

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Trends across reports</h1>
          <p className="muted">Follow one test over time. {DISCLAIMER_SHORT} A change is a prompt for a question, not a conclusion.</p>
        </div>
        <label className="field" htmlFor="trend-test">
          <span>Test</span>
          <select id="trend-test" value={selected.key} onChange={(e) => setSelectedKey(e.target.value)}>
            {series.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name} ({s.points.length + s.excluded.length} dates)
              </option>
            ))}
          </select>
        </label>
      </div>
      {undated > 0 && <p className="note note-warn">{undated} saved report(s) have no date and are left out.</p>}

      <div className="trend-layout">
        <div>
          <div className="trend-title">
            <h2 data-testid="trend-name">{selected.name}</h2>
            <span className="muted">{selected.unit || "no unit printed"}</span>
          </div>
          <TrendChart series={selected} />
          <div className="insights">
            <p>
              <strong>Direction:</strong> {describeDirection(selected)}
              {selected.changePct !== null && selected.direction !== "stable" && selected.direction !== "incomparable" && (
                <> ({selected.changePct > 0 ? "+" : ""}
                {selected.changePct.toFixed(1)}% since the previous result)</>
              )}
            </p>
            {!selected.unitConflict && (
              <p>
                <strong>Against the printed range:</strong> {describeMovement(selected.movement)}
              </p>
            )}
          </div>
          {selected.unitConflict && (
            <p className="note note-warn" role="alert">
              This test was reported in different units on different dates. LabLens does not convert units, so only results in {selected.unit || "the latest unit"} are
              plotted. Excluded: {selected.excluded.map((p) => `${p.value} ${p.unit} (${formatDate(p.date)})`).join(", ")}.
            </p>
          )}
          <table className="results compact" data-testid="trend-table">
            <caption className="sr-only">Values of {selected.name} by date</caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Report</th>
                <th>Result</th>
                <th>Printed range</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {[...selected.points, ...selected.excluded]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((p) => (
                  <tr key={p.reportId}>
                    <td>{formatDate(p.date)}</td>
                    <td>{p.reportLabel}</td>
                    <td>
                      {p.value} {p.unit}
                    </td>
                    <td>{p.rangeText || <span className="muted">Unknown</span>}</td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <aside aria-label="All tests with history">
          <h3>All tests</h3>
          <ul className="spark-list">
            {series.map((s) => (
              <li key={s.key}>
                <button className={`spark-card ${s.key === selected.key ? "is-on" : ""}`} onClick={() => setSelectedKey(s.key)} aria-label={`Show ${s.name}`}>
                  <span className="spark-name">{s.name}</span>
                  <Sparkline series={s} />
                  <span className={`spark-flag ${outNow(s) ? "out" : ""}`}>{s.unitConflict ? "units differ" : outNow(s) ? "latest outside range" : s.points[s.points.length - 1].status === "unknown" ? "range unknown" : "latest in range"}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
