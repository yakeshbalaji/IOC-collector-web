"use client";

import type { SourceRunResult } from "@/types/ioc";
import { Badge, formatCount, formatDuration } from "@/components/ui/primitives";

export type LiveStatus = "pending" | "running" | "success" | "failed";

export interface LiveSource {
  id: string;
  status: LiveStatus;
  count?: number;
  durationMs?: number;
  error?: string;
}

function StatusIcon({ status }: { status: LiveStatus }) {
  if (status === "pending")
    return (
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-slate-600" />
    );
  if (status === "running")
    return (
      <span
        aria-hidden
        className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400"
      />
    );
  if (status === "success")
    return <span aria-hidden className="text-emerald-400">✓</span>;
  return <span aria-hidden className="text-rose-400">✗</span>;
}

export function CollectionProgress({
  sources,
  startedAt,
  finished,
}: {
  sources: LiveSource[];
  startedAt: number | null;
  finished: boolean;
}) {
  const doneCount = sources.filter(
    (s) => s.status === "success" || s.status === "failed"
  ).length;
  const pct =
    sources.length > 0 ? Math.round((doneCount / sources.length) * 100) : 0;

  const elapsedSec = startedAt ? (Date.now() - startedAt) / 1000 : 0;

  return (
    <div aria-live="polite">
      <div className="mb-1 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-slate-200">
          Collection status
        </h3>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {finished ? "complete" : `${elapsedSec.toFixed(0)}s elapsed`}
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-[#101a2c]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Overall progress ${pct}%`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-right font-mono text-xs tabular-nums text-slate-500">
        {doneCount}/{sources.length} sources · {pct}%
      </p>

      <ul className="mt-4 space-y-1.5">
        {sources.map((s) => (
          <li
            key={s.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#16223a] bg-[#0d1420] px-3 py-2"
          >
            <StatusIcon status={s.status} />
            <span className="font-mono text-sm text-slate-200">{s.id}</span>
            {s.status === "running" && <Badge tone="amber">running</Badge>}
            {s.status === "pending" && <Badge>pending</Badge>}
            {s.status === "success" && <Badge tone="green">complete</Badge>}
            {s.status === "failed" && <Badge tone="red">failed</Badge>}
            <span className="ml-auto font-mono text-sm tabular-nums text-emerald-300">
              {typeof s.count === "number" ? formatCount(s.count) : ""}
            </span>
            {typeof s.durationMs === "number" && (
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {formatDuration(s.durationMs)}
              </span>
            )}
            {s.error && (
              <span className="w-full truncate pl-5 text-xs text-rose-400/90">
                {s.error}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="sr-only">
        {doneCount} of {sources.length} sources finished.
      </p>
    </div>
  );
}

export function liveFromResults(
  ids: string[],
  results: Map<string, SourceRunResult>,
  runningIds: Set<string>
): LiveSource[] {
  return ids.map((id) => {
    const r = results.get(id);
    if (r) {
      return {
        id,
        status: r.status === "success" ? ("success" as const) : ("failed" as const),
        count: r.count,
        durationMs: r.durationMs,
        error: r.error,
      };
    }
    return {
      id,
      status: runningIds.has(id) ? ("running" as const) : ("pending" as const),
    };
  });
}
