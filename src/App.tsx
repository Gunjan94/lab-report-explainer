import { useState } from "react";
import { DisclaimerBar, Footer, Logo } from "./components/common";
import { useReports } from "./hooks/useReports";
import { ExportView } from "./views/ExportView";
import { QuestionsView } from "./views/QuestionsView";
import { ReportsView } from "./views/ReportsView";
import { ReviewView } from "./views/ReviewView";
import { TrendsView } from "./views/TrendsView";

type Tab = "reports" | "review" | "trends" | "questions" | "export";

const TABS: { id: Tab; label: string }[] = [
  { id: "reports", label: "Reports" },
  { id: "review", label: "Review" },
  { id: "trends", label: "Trends" },
  { id: "questions", label: "Questions" },
  { id: "export", label: "Export" },
];

export function App() {
  const api = useReports();
  const [tab, setTab] = useState<Tab>("reports");

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <div className="brand-name">LabLens</div>
            <div className="brand-tag">Lab report explainer</div>
          </div>
        </div>
        <nav aria-label="Main">
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? "is-on" : ""}`} aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <DisclaimerBar />
      {api.storageProblem && (
        <p className="note note-error storage-problem" role="alert" data-testid="storage-problem">
          {api.storageProblem}
        </p>
      )}
      <main>
        {tab === "reports" && <ReportsView api={api} openReview={() => setTab("review")} />}
        {tab === "review" && <ReviewView api={api} goReports={() => setTab("reports")} />}
        {tab === "trends" && <TrendsView api={api} goReports={() => setTab("reports")} />}
        {tab === "questions" && <QuestionsView api={api} goReports={() => setTab("reports")} />}
        {tab === "export" && <ExportView api={api} goReports={() => setTab("reports")} />}
      </main>
      <Footer />
    </div>
  );
}
