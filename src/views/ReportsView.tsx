import { useRef, useState } from "react";
import { StackBar, UnreadBanner, countStatuses } from "../components/common";
import { detectReportDate, formatDate } from "../lib/dates";
import { makeId } from "../lib/ids";
import { parseReportText, type ParseOutcome } from "../lib/parser";
import { extractPdfText } from "../lib/pdf";
import type { ReportsApi } from "../hooks/useReports";
import type { Report } from "../lib/types";

interface Props {
  api: ReportsApi;
  openReview: () => void;
}

export function ReportsView({ api, openReview }: Props) {
  const [text, setText] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [message, setMessage] = useState<{ kind: "info" | "error" | "ok"; text: string } | null>(null);
  const [outcome, setOutcome] = useState<ParseOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const applyText = (t: string, name: string) => {
    setText(t);
    setSourceName(name);
    const parsed = parseReportText(t);
    setOutcome(parsed);
    if (parsed.tooLong) {
      setDate("");
      setMessage({ kind: "error", text: `This text has ${t.length.toLocaleString("en-US")} characters. Nothing was read, and it cannot be saved.` });
      return;
    }
    const detected = detectReportDate(t);
    setDate(detected);
    if (!label && name) setLabel(name.replace(/\.[^.]+$/, ""));
    const n = parsed.results.length;
    setMessage({
      kind: "info",
      text: `${n} result${n === 1 ? "" : "s"} found.${detected ? ` Collection date detected: ${formatDate(detected)}.` : " No clear collection date was found. Please set one."}`,
    });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMessage({ kind: "info", text: `Reading ${file.name} locally…` });
    try {
      if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        const { text: t, pages } = await extractPdfText(await file.arrayBuffer());
        applyText(t, file.name);
        setMessage((m) => (m ? { ...m, text: `${m.text} Read ${pages} PDF page${pages === 1 ? "" : "s"} in your browser.` } : m));
      } else {
        applyText(await file.text(), file.name);
      }
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "The file could not be read." });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = () => {
    const { results, tooLong } = parseReportText(text);
    if (tooLong) return;
    const report: Report = {
      id: makeId("rep"),
      label: label.trim() || `Report ${api.reports.length + 1}`,
      date,
      createdAt: new Date().toISOString(),
      sourceName: sourceName || "Pasted text",
      rawText: text,
      results,
    };
    api.addReport(report);
    setText("");
    setSourceName("");
    setLabel("");
    setDate("");
    setMessage(null);
    setOutcome(null);
    openReview();
  };

  return (
    <div className="view">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Educational lab report reader</p>
          <h1>See what your lab numbers say, and what to ask next.</h1>
          <p>
            Add a report, check every extracted number against the line it came from, and follow tests across dates. LabLens only uses the reference range
            printed on your own report. If none is printed, it says <em>unknown</em>.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={api.loadSamples}>
              Load sample reports
            </button>
            <span className="muted">Three fictional reports on different dates. Their ranges are illustrative, not clinical (as of December 2026).</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <svg viewBox="0 0 240 150">
            <rect x="10" y="10" width="220" height="130" rx="16" fill="#fff" opacity=".95" />
            <path d="M24 100 L62 86 L100 92 L138 62 L176 70 L214 40" fill="none" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="24" y="52" width="190" height="26" fill="#14b8a6" opacity=".15" />
            <circle cx="62" cy="86" r="6" fill="#0f766e" />
            <circle cx="100" cy="92" r="6" fill="#0f766e" />
            <circle cx="138" cy="62" r="6" fill="#0f766e" />
            <circle cx="176" cy="70" r="6" fill="#0f766e" />
            <circle cx="214" cy="40" r="7" fill="#f26b5b" />
          </svg>
        </div>
      </section>

      <div className="grid-2">
        <section className="card" aria-labelledby="add-title">
          <h2 id="add-title">Add a report</h2>
          <div className="drop">
            <label htmlFor="file-input" className="btn btn-secondary">
              Choose PDF or TXT
            </label>
            <input
              id="file-input"
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.text,application/pdf,text/plain"
              onChange={(e) => onFile(e.target.files?.[0])}
              disabled={busy}
            />
            <span className="muted">Parsed in your browser with PDF.js. Nothing is uploaded.</span>
          </div>
          <label className="field" htmlFor="paste">
            <span>Or paste the report text</span>
            <textarea
              id="paste"
              rows={9}
              placeholder={"Hemoglobin  13.4  g/dL  12.0 - 15.5\nGlucose, Fasting  104  H  mg/dL  70 - 99"}
              value={text}
              onChange={(e) => {
                const t = e.target.value;
                if (!t.trim()) {
                  setText(t);
                  setMessage(null);
                  setOutcome(null);
                  return;
                }
                applyText(t, sourceName);
              }}
              spellCheck={false}
            />
          </label>
          <div className="row">
            <label className="field grow" htmlFor="report-label">
              <span>Label</span>
              <input id="report-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Annual check" />
            </label>
            <label className="field" htmlFor="report-date">
              <span>Collection date</span>
              <input id="report-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          {text.trim() && !date && <p className="note note-warn">Without a date this report cannot appear in trends.</p>}
          {message && (
            <p className={`note note-${message.kind}`} role={message.kind === "error" ? "alert" : "status"} data-testid="import-message">
              {message.text}
            </p>
          )}
          {outcome && <UnreadBanner lines={outcome.unread} tooLong={outcome.tooLong} />}
          <div className="row">
            <button className="btn btn-primary" onClick={save} disabled={!text.trim() || busy || outcome?.tooLong === true}>
              Extract and save report
            </button>
          </div>
        </section>

        <section className="card" aria-labelledby="saved-title">
          <h2 id="saved-title">Saved reports ({api.reports.length})</h2>
          {api.sorted.length === 0 && <p className="muted">No reports yet. Load the samples or add your own. Reports are kept only in this browser.</p>}
          <ul className="report-list">
            {api.sorted.map((r) => {
              const c = countStatuses(r.results);
              return (
                <li key={r.id} className={`report-card ${api.active?.id === r.id ? "is-active" : ""}`} data-testid="report-card">
                  <div className="report-card-head">
                    <div>
                      <strong>{r.label}</strong>
                      {r.sample && <span className="tag">Sample</span>}
                      <div className="muted small">
                        {formatDate(r.date)} · {r.results.length} results · {r.sourceName}
                      </div>
                    </div>
                  </div>
                  <StackBar results={r.results} />
                  <div className="legend small">
                    <span className="lg lg-out">{c.out} outside range</span>
                    <span className="lg lg-normal">{c.normal} in range</span>
                    <span className="lg lg-unknown">{c.unknown} unknown</span>
                    {c.conflict > 0 && <span className="lg lg-conflict">{c.conflict} conflict</span>}
                  </div>
                  <div className="row">
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        api.setActiveId(r.id);
                        openReview();
                      }}
                    >
                      Review {r.label}
                    </button>
                    {confirmId === r.id ? (
                      <>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            api.deleteReport(r.id);
                            setConfirmId("");
                          }}
                        >
                          Confirm delete
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId("")}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId(r.id)} aria-label={`Delete ${r.label}`}>
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {api.saveFailed && <p className="note note-error" role="alert">The browser refused to save data (storage full or private mode). Export your reports before closing this tab.</p>}
        </section>
      </div>
    </div>
  );
}
