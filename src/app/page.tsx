"use client";

import { useCallback, useRef, useState } from "react";
import type {
  CollectionSummary,
  SourceId,
  SourceRunResult,
  StatsBundle,
} from "@/types/ioc";
import type { CollectRequest } from "@/lib/schemas";
import { ALL_SOURCE_IDS, SOURCE_META } from "@/lib/source-meta";
import { Card } from "@/components/ui/primitives";
import { ApiKeyForm, type ApiKeys } from "@/components/collector/ApiKeyForm";
import { SourceSelector } from "@/components/collector/SourceSelector";
import { DateRangeSelector, type RangeMode } from "@/components/collector/DateRangeSelector";
import {
  CollectionProgress,
  liveFromResults,
} from "@/components/collector/CollectionProgress";
import { DownloadButton } from "@/components/collector/DownloadButton";
import { ResultsSummary } from "@/components/results/ResultsSummary";
import { IOCTable } from "@/components/results/IOCTable";

type Phase = "setup" | "running" | "done";

interface DoneState {
  summary: CollectionSummary;
  stats: StatsBundle;
  iocs: import("@/types/ioc").IOC[];
  elapsedMs: number;
}

export default function Page() {
  const [keys, setKeys] = useState<ApiKeys>({ otxApiKey: "", abuseAuthKey: "" });
  const [selectedSources, setSelectedSources] = useState<Set<SourceId>>(
    new Set(ALL_SOURCE_IDS.filter((id) => !SOURCE_META[id].requiresKey))
  );
  const [rangeMode, setRangeMode] = useState<RangeMode>("days");
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("setup");
  const [sourceResults, setSourceResults] = useState<Map<string, SourceRunResult>>(
    new Map()
  );
  const [runningIds, setRunningIds] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<DoneState | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  const toggleSource = (id: SourceId) => {
    setSelectedSources((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildRequest = useCallback((): CollectRequest | null => {
    if (selectedSources.size === 0) return null;
    if (rangeMode === "custom" && (!startDate || !endDate)) return null;
    return {
      sources: ALL_SOURCE_IDS.filter((id) => selectedSources.has(id)),
      dateRange:
        rangeMode === "all"
          ? { mode: "all" }
          : rangeMode === "custom"
            ? { mode: "custom", startDate, endDate }
            : { mode: "days", days },
      credentials: {
        ...(keys.otxApiKey.trim() ? { otxApiKey: keys.otxApiKey.trim() } : {}),
        ...(keys.abuseAuthKey.trim() ? { abuseAuthKey: keys.abuseAuthKey.trim() } : {}),
      },
    };
  }, [selectedSources, rangeMode, days, startDate, endDate, keys]);

  function validateForm(): string | null {
    if (selectedSources.size === 0) return "Select at least one source.";
    if (rangeMode === "custom") {
      if (!startDate || !endDate)
        return "Custom range requires both start and end dates.";
      if (startDate > endDate) return "Start date must be on or before end date.";
    }
    return null;
  }

  const startCollection = async () => {
    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const request = buildRequest();
    if (!request) {
      setFormError("Select at least one source.");
      return;
    }

    setPhase("running");
    setDone(null);
    setSourceResults(new Map());
    setRunningIds(new Set());
    startedAtRef.current = Date.now();
    setStartedAt(Date.now());

    try {
      const res = await fetch("/api/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });

      if (!res.ok || !res.body) {
        let msg = `Collection request failed (HTTP ${res.status})`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) msg = data.error;
        } catch {
          /* not json */
        }
        setFormError(msg);
        setPhase("setup");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const handleLine = (line: string) => {
        if (!line.trim()) return;
        let event: {
          type?: string;
          result?: SourceRunResult;
          source?: string;
          summary?: CollectionSummary;
          stats?: StatsBundle;
          iocs?: import("@/types/ioc").IOC[];
          error?: string;
        };
        try {
          event = JSON.parse(line);
        } catch {
          return;
        }

        if (event.type === "source" && event.result) {
          const r = event.result;
          setSourceResults((prev) => {
            const next = new Map(prev);
            next.set(r.source, r);
            return next;
          });
          setRunningIds((prev) => {
            const next = new Set(prev);
            next.delete(r.source);
            return next;
          });
        } else if (event.type === "source_start" && event.source) {
          setRunningIds((prev) => new Set(prev).add(event.source!));
        } else if (event.type === "done" && event.summary && event.stats) {
          setDone({
            summary: event.summary,
            stats: event.stats,
            iocs: event.iocs ?? [],
            elapsedMs: startedAtRef.current
              ? Date.now() - startedAtRef.current
              : 0,
          });
          setPhase("done");
        } else if (event.type === "fatal") {
          setFormError(event.error ?? "Collection failed unexpectedly");
          setPhase("setup");
        }
      };

      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          handleLine(line);
        }
      }
      if (buffer.trim()) handleLine(buffer);

      setPhase((p) => (p === "running" ? "done" : p));
    } catch {
      setFormError("Network error while collecting. Please retry.");
      setPhase("setup");
    }
  };

  const reset = () => {
    setPhase("setup");
    setDone(null);
    setSourceResults(new Map());
    setRunningIds(new Set());
    setStartedAt(null);
  };

  const activeRequest = buildRequest();

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8 flex items-center justify-between gap-4 border-b border-[#1c2940] pb-6">
        <div className="flex items-center gap-3">
          <span aria-hidden className="text-3xl leading-none">🛡️</span>
          <div>
            <h1 className="flex items-baseline gap-2 text-xl font-bold tracking-tight text-slate-50">
              IOC COLLECTOR
              <span className="rounded-md border border-[#24365c] px-1.5 py-0.5 align-middle font-mono text-[10px] font-normal text-cyan-300/80">
                v1.0
              </span>
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Threat intelligence collection &amp; SumoLogic CSV generator
            </p>
          </div>
        </div>
        <nav aria-label="Status">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
              phase === "running"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : phase === "done"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-slate-600/40 bg-slate-700/20 text-slate-300"
            }`}
          >
            <span
              aria-hidden
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                phase === "running"
                  ? "animate-pulse bg-amber-400"
                  : phase === "done"
                    ? "bg-emerald-400"
                    : "bg-slate-400"
              }`}
            />
            {phase === "setup" ? "Ready" : phase === "running" ? "Collecting…" : "Complete"}
          </span>
        </nav>
      </header>

      {(phase === "setup" || phase === "running") && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="API Credentials">
            <ApiKeyForm keys={keys} onChange={setKeys} />
          </Card>

          <Card title="Collection Range">
            <DateRangeSelector
              mode={rangeMode}
              days={days}
              startDate={startDate}
              endDate={endDate}
              onChangeMode={setRangeMode}
              onDaysChange={setDays}
              onStartChange={setStartDate}
              onEndChange={setEndDate}
              disabled={phase === "running"}
              error={
                formError ??
                (rangeMode === "custom" &&
                startDate &&
                endDate &&
                startDate > endDate
                  ? "Start date must be on or before end date."
                  : null)
              }
            />
          </Card>
          <Card
            title="Sources"
            subtitle="Each source runs independently; a failure in one does not affect others."
            className="lg:col-span-2"
          >
            <SourceSelector
              selected={selectedSources}
              onToggle={toggleSource}
              hasOtxKey={keys.otxApiKey.trim().length > 0}
              hasAbuseKey={keys.abuseAuthKey.trim().length > 0}
              disabled={phase === "running"}
            />
          </Card>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={startCollection}
              disabled={phase === "running"}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-6 py-3.5 text-sm font-bold uppercase tracking-widest text-slate-950 shadow-lg shadow-cyan-900/30 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {phase === "running" ? "Collection running…" : "▶ Start Collection"}
            </button>
          </div>

          {phase === "running" && (
            <div className="lg:col-span-2">
              <Card title="Live Dashboard">
                <CollectionProgress
                  sources={liveFromResults(
                    [...selectedSources],
                    sourceResults,
                    runningIds
                  )}
                  startedAt={startedAt}
                  finished={false}
                />
              </Card>
            </div>
          )}
        </div>
      )}

      {phase === "done" && done && (
        <div className="space-y-5">
          <CollectionProgress
            sources={liveFromResults(
              ALL_SOURCE_IDS.filter((id) => selectedSources.has(id)),
              sourceResults,
              new Set()
            )}
            startedAt={startedAt}
            finished
          />
          <ResultsSummary
            summary={done.summary}
            stats={done.stats}
            elapsedMs={done.elapsedMs}
            onReset={reset}
            downloadSlot={
              activeRequest ? (
                <DownloadButton request={activeRequest} />
              ) : undefined
            }
          />
          {done.iocs.length > 0 && <IOCTable iocs={done.iocs} />}
          {done.stats.total > done.iocs.length && (
            <p className="rounded-lg border border-[#24365c]/60 bg-[#0d1526] px-3 py-2 text-xs text-slate-500">
              Showing the first {done.iocs.length.toLocaleString()} indicators of{" "}
              {done.stats.total.toLocaleString()} unique results to keep the browser
              responsive. The full dataset is included in the downloaded CSV.
            </p>
          )}
        </div>
      )}

      <footer className="mt-12 border-t border-[#1c2940] pt-5 text-[11px] leading-relaxed text-slate-600">
        Output format: SumoLogic-compatible CSV — id, indicator, type, source,
        validFrom, validUntil, confidence, threatType, actors, killChain — no header
        row. Indicators originate from public threat feeds and may contain
        attacker-controlled strings; they are rendered as inert text and never
        executed by this application.
      </footer>
    </main>
  );
}
