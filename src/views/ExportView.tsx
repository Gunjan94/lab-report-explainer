import { useState } from "react";
import { EmptyState, ReportSelect } from "../components/common";
import type { ReportsApi } from "../hooks/useReports";
import { DISCLAIMER_SHORT } from "../lib/disclaimer";
import { downloadText, toCSV, toHTMLReport, toJSON } from "../lib/export";

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report";
}

export function ExportView({ api, goReports }: { api: ReportsApi; goReports: () => void }) {
  const report = api.active;
  const [done, setDone] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  if (!report) {
    return (
      <div className="view">
        <EmptyState title="Nothing to export yet">
          <p>Save a report first.</p>
          <button className="btn btn-primary" onClick={goReports}>
            Go to Reports
          </button>
        </EmptyState>
      </div>
    );
  }

  const run = (name: string, content: string, mime: string) => {
    // A byte order mark helps spreadsheet apps read µ and ² in CSV files.
    downloadText(name, mime === "text/csv" ? `\uFEFF${content}` : content, mime);
    setDone(`Saved ${name}`);
  };

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Export</h1>
          <p className="muted">Files are created in your browser and downloaded directly. {DISCLAIMER_SHORT}</p>
        </div>
        <ReportSelect id="x-report" reports={api.sorted} value={report.id} onChange={api.setActiveId} />
      </div>

      <div className="export-grid">
        <section className="card">
          <h2>HTML report</h2>
          <p>
            One report with statuses, range provenance, source lines, changes across reports and questions for your doctor. Opens in any browser and prints cleanly.
          </p>
          <button className="btn btn-primary" onClick={() => run(`lablens-${slug(report.label)}.html`, toHTMLReport(report, api.reports), "text/html")}>
            Download HTML report
          </button>
        </section>
        <section className="card">
          <h2>CSV</h2>
          <p>Every result from all {api.reports.length} saved reports, one row each, with status, range source and the source line.</p>
          <button className="btn btn-secondary" onClick={() => run("lablens-results.csv", toCSV(api.sorted), "text/csv")}>
            Download CSV
          </button>
        </section>
        <section className="card">
          <h2>JSON</h2>
          <p>A full copy of your saved reports, including raw text and edits. Useful as a backup.</p>
          <button className="btn btn-secondary" onClick={() => run("lablens-reports.json", toJSON(api.sorted), "application/json")}>
            Download JSON
          </button>
        </section>
      </div>
      {done && (
        <p className="note note-ok" role="status" data-testid="export-status">
          {done}
        </p>
      )}

      <section className="card danger-zone">
        <h2>Delete all saved data</h2>
        <p>Removes every report from this browser. Export first if you want a copy.</p>
        {confirmClear ? (
          <div className="row">
            <button
              className="btn btn-danger"
              onClick={() => {
                api.clearAll();
                setConfirmClear(false);
                goReports();
              }}
            >
              Yes, delete everything
            </button>
            <button className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-danger-outline" onClick={() => setConfirmClear(true)}>
            Delete all data
          </button>
        )}
      </section>
    </div>
  );
}
