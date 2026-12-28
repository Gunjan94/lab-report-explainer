import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadStored, saveReports } from "../lib/storage";
import { createSampleReports } from "../lib/samples";
import type { Report } from "../lib/types";

/** Newest first. Reports with no date go last. */
export function sortNewestFirst(reports: Report[]): Report[] {
  return [...reports].sort((a, b) => {
    if (a.date === b.date) return b.createdAt.localeCompare(a.createdAt);
    if (!a.date) return 1;
    if (!b.date) return -1;
    return b.date.localeCompare(a.date);
  });
}

export function useReports() {
  // Read storage once. A copy of unreadable data is made inside loadStored.
  const [loaded] = useState(() => loadStored());
  const [reports, setReports] = useState<Report[]>(loaded.reports);
  const initial = useRef(reports);
  const [activeId, setActiveId] = useState<string>("");
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    // Do not write on first render: stored data that could not be read must not be replaced by an empty list.
    if (reports === initial.current) return;
    setSaveFailed(!saveReports(reports));
  }, [reports]);

  const sorted = useMemo(() => sortNewestFirst(reports), [reports]);
  const active = reports.find((r) => r.id === activeId) ?? sorted[0] ?? null;

  const addReport = useCallback((report: Report) => {
    setReports((prev) => [...prev, report]);
    setActiveId(report.id);
  }, []);

  const updateReport = useCallback((id: string, fn: (r: Report) => Report) => {
    setReports((prev) => prev.map((r) => (r.id === id ? fn(r) : r)));
  }, []);

  const deleteReport = useCallback((id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const loadSamples = useCallback(() => {
    const samples = createSampleReports();
    setReports((prev) => [...prev.filter((r) => !r.sample), ...samples]);
    setActiveId(samples[samples.length - 1].id);
  }, []);

  const clearAll = useCallback(() => {
    setReports([]);
    setActiveId("");
  }, []);

  return { reports, sorted, active, setActiveId, addReport, updateReport, deleteReport, loadSamples, clearAll, saveFailed, storageProblem: loaded.problem };
}

export type ReportsApi = ReturnType<typeof useReports>;
