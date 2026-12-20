import { useCallback, useEffect, useMemo, useState } from "react";
import { loadReports, saveReports } from "../lib/storage";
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
  const [reports, setReports] = useState<Report[]>(() => loadReports());
  const [activeId, setActiveId] = useState<string>("");
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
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

  return { reports, sorted, active, setActiveId, addReport, updateReport, deleteReport, loadSamples, clearAll, saveFailed };
}

export type ReportsApi = ReturnType<typeof useReports>;
