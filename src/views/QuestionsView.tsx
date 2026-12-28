import { useMemo, useState } from "react";
import { EmptyState, ReportSelect, UnreadBanner } from "../components/common";
import type { ReportsApi } from "../hooks/useReports";
import { DISCLAIMER_SHORT } from "../lib/disclaimer";
import { formatDate } from "../lib/dates";
import { parseReportText } from "../lib/parser";
import { GROUP_TITLES, generateQuestions, type QuestionGroup } from "../lib/questions";

export function QuestionsView({ api, goReports }: { api: ReportsApi; goReports: () => void }) {
  const report = api.active;
  const [copied, setCopied] = useState(false);
  const questions = useMemo(() => (report ? generateQuestions(report, api.reports) : []), [report, api.reports]);

  const unread = useMemo(() => (report ? parseReportText(report.rawText).unread : []), [report]);

  if (!report) {
    return (
      <div className="view">
        <EmptyState title="No report yet">
          <p>Questions are generated from a saved report.</p>
          <button className="btn btn-primary" onClick={goReports}>
            Go to Reports
          </button>
        </EmptyState>
      </div>
    );
  }

  const groups = (Object.keys(GROUP_TITLES) as QuestionGroup[]).filter((g) => questions.some((q) => q.group === g));
  const copy = async () => {
    const text = `Questions for my doctor, based on ${report.label} (${formatDate(report.date)})\n${DISCLAIMER_SHORT}\n\n` + questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Questions for your doctor</h1>
          <p className="muted">
            These are prompts to take to an appointment. They ask for explanation and next steps. They do not say what is wrong or what to do. {DISCLAIMER_SHORT}
          </p>
        </div>
        <ReportSelect id="q-report" reports={api.sorted} value={report.id} onChange={api.setActiveId} />
      </div>
      <UnreadBanner lines={unread} />
      <div className="row">
        <button className="btn btn-primary" onClick={copy}>
          {copied ? "Copied" : "Copy all questions"}
        </button>
        <button className="btn btn-secondary" onClick={() => window.print()}>
          Print
        </button>
      </div>
      {groups.map((g) => (
        <section key={g} className="card q-group" aria-labelledby={`qg-${g}`}>
          <h2 id={`qg-${g}`}>{GROUP_TITLES[g]}</h2>
          <ol className="questions">
            {questions
              .filter((q) => q.group === g)
              .map((q) => (
                <li key={q.id} data-testid="question">
                  <p>{q.text}</p>
                  <p className="evidence">Based on: {q.evidence}</p>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
