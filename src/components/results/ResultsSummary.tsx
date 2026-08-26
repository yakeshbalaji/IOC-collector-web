"use client";

import { useState } from "react";
import type { StatsBundle, CollectionSummary } from "@/types/ioc";
import {
  Badge,
  Button,
  StatCard,
  formatCount,
  formatDuration,
} from "@/components/ui/primitives";

export function ResultsSummary({
  summary,
  stats,
  elapsedMs,
  onReset,
  downloadSlot,
}: {
  summary: CollectionSummary;
  stats: StatsBundle;
  elapsedMs: number;
  onReset?: () => void;
  downloadSlot?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  function copySummary() {
    const lines = [
      "IOC Collector — Collection Summary",
      `Raw IOCs: ${formatCount(summary.raw)}`,
      `Unique IOCs: ${formatCount(summary.unique)}`,
      `Duplicates removed: ${formatCount(summary.duplicates)}`,
      `Skipped: ${formatCount(summary.skipped)}`,
      "",
      "By category:",
      ...stats.categories.map(
        (c) =>
          `  ${c.category}: ${formatCount(c.total)} (${c.pct.toFixed(1)}%)`
      ),
      "",
      "By source:",
      ...stats.bySource.map(
        (s) => `  ${s.source}: ${s.status === "success" ? formatCount(s.count) : "FAILED"}`
      ),
    ];
    void navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  const maxCat = Math.max(1, ...stats.categories.map((c) => c.total));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Raw IOCs" value={formatCount(summary.raw)} />
        <StatCard label="Unique IOCs" value={formatCount(summary.unique)} tone="good" />
        <StatCard
          label="Duplicates"
          value={formatCount(summary.duplicates)}
          tone="warn"
        />
        <StatCard label="Skipped" value={formatCount(summary.skipped)} />
        <StatCard label="Duration" value={formatDuration(elapsedMs)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          aria-labelledby="cat-heading"
          className="rounded-xl border border-[#1c2940] bg-[#0b111c]/90 p-4"
        >
          <h3
            id="cat-heading"
            className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300/90"
          >
            IOC type breakdown
          </h3>
          <ul className="space-y-2.5">
            {stats.categories.map((c) => (
              <li key={c.category}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    {c.category}
                    <span className="ml-2 font-mono text-xs tabular-nums text-emerald-300">
                      {formatCount(c.total)}
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {c.pct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#101a2c]">
                  <div
                    className="h-full rounded-full bg-cyan-400/80"
                    style={{ width: `${(c.total / maxCat) * 100}%` }}
                  />
                </div>
                {c.subTypes.length > 0 && (
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {c.subTypes
                      .map((st) => `${st.label} ${formatCount(st.count)}`)
                      .join(" · ")}
                  </p>
                )}
              </li>
            ))}
            {stats.categories.length === 0 && (
              <li className="text-sm text-slate-500">No indicators collected.</li>
            )}
          </ul>
        </section>

        <section
          aria-labelledby="src-heading"
          className="rounded-xl border border-[#1c2940] bg-[#0b111c]/90 p-4"
        >
          <h3
            id="src-heading"
            className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300/90"
          >
            Source breakdown
          </h3>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-slate-500">
                <th scope="col" className="pb-2">Source</th>
                <th scope="col" className="pb-2">Status</th>
                <th scope="col" className="pb-2 text-right">IOCs</th>
                <th scope="col" className="pb-2 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {stats.bySource.map((s) => (
                <tr key={s.source} className="border-t border-[#16223a]">
                  <td className="py-2 pr-2 font-mono text-slate-200">{s.source}</td>
                  <td className="py-2 pr-2">
                    {s.status === "success" ? (
                      <Badge tone="green">ok</Badge>
                    ) : (
                      <Badge tone="red">failed</Badge>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-right text-emerald-300">
                    {s.status === "success" ? formatCount(s.count) : "—"}
                  </td>
                  <td className="py-2 text-right text-slate-500">
                    {formatDuration(s.durationMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex flex-wrap gap-2">
            {downloadSlot}
            <Button variant="secondary" onClick={copySummary}>
              {copied ? "Copied ✓" : "Copy summary"}
            </Button>
            {onReset && (
              <Button variant="ghost" onClick={onReset}>
                New collection
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
