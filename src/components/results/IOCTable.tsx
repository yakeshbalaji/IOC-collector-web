"use client";

import { Fragment, useMemo, useState } from "react";
import type { IOC } from "@/types/ioc";
import { Badge, formatCount } from "@/components/ui/primitives";

type SortKey = "indicator" | "type" | "source" | "confidence" | "validFrom";

const PAGE_SIZES = [25, 50, 100];

function ConfidenceCell({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="h-1.5 w-10 overflow-hidden rounded-full bg-[#101a2c]"
      >
        <span
          className="block h-full rounded-full bg-emerald-400/80"
          style={{ width: `${value}%` }}
        />
      </span>
      <span className="tabular-nums text-slate-300">{value}</span>
    </span>
  );
}

export function IOCTable({ iocs }: { iocs: IOC[] }) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [threatFilter, setThreatFilter] = useState("all");
  const [minConfidence, setMinConfidence] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey>("indicator");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const types = useMemo(
    () => Array.from(new Set(iocs.map((i) => i.type))).sort(),
    [iocs]
  );
  const threats = useMemo(
    () => Array.from(new Set(iocs.map((i) => i.threatType))).sort(),
    [iocs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = iocs;
    if (q) {
      rows = rows.filter(
        (r) =>
          r.indicator.toLowerCase().includes(q) ||
          r.source.toLowerCase().includes(q) ||
          r.actors.toLowerCase().includes(q)
      );
    }
    if (typeFilter !== "all") rows = rows.filter((r) => r.type === typeFilter);
    if (threatFilter !== "all")
      rows = rows.filter((r) => r.threatType === threatFilter);
    if (minConfidence > 0)
      rows = rows.filter((r) => r.confidence >= minConfidence);

    const dir = sortDir === "asc" ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "confidence") {
        cmp = a.confidence - b.confidence;
      } else if (sortKey === "validFrom") {
        cmp = Date.parse(a.validFrom) - Date.parse(b.validFrom);
      } else {
        const av = String(a[sortKey]).toLowerCase();
        const bv = String(b[sortKey]).toLowerCase();
        cmp = av < bv ? -1 : av > bv ? 1 : 0;
      }
      return cmp * dir;
    });
    return rows;
  }, [iocs, search, typeFilter, threatFilter, minConfidence, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize
  );

  function header(label: string, key?: SortKey) {
    const active = key && sortKey === key;
    return (
      <th scope="col" className="whitespace-nowrap px-3 py-2">
        {key ? (
          <button
            type="button"
            onClick={() => {
              if (active && sortDir === "asc") setSortDir("desc");
              else {
                setSortKey(key);
                setSortDir("asc");
              }
            }}
            className={`inline-flex items-center gap-1 uppercase tracking-wider ${
              active ? "text-cyan-300" : "hover:text-slate-300"
            }`}
          >
            {label}
            <span aria-hidden>{active ? (sortDir === "asc" ? "▲" : "▼") : ""}</span>
          </button>
        ) : (
          label
        )}
      </th>
    );
  }

  async function copyIndicator(value: string, idx: number) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1200);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <section
      aria-labelledby="table-heading"
      className="rounded-xl border border-[#1c2940] bg-[#0b111c]/90"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1c2940] px-4 py-3">
        <h3
          id="table-heading"
          className="mr-auto text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300/90"
        >
          Indicators ({formatCount(filtered.length)})
        </h3>
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          placeholder="Search indicator / source / actor…"
          aria-label="Search indicators"
          className="w-56 rounded-lg border border-[#24365c] bg-[#0a0f19] px-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-600"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Filter by type"
          className="rounded-lg border border-[#24365c] bg-[#0a0f19] px-2 py-1.5 text-xs text-slate-200"
        >
          <option value="all">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={threatFilter}
          onChange={(e) => {
            setThreatFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Filter by threat type"
          className="rounded-lg border border-[#24365c] bg-[#0a0f19] px-2 py-1.5 text-xs text-slate-200"
        >
          <option value="all">All threats</option>
          {threats.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={minConfidence}
          onChange={(e) => {
            setMinConfidence(Number(e.target.value));
            setPage(0);
          }}
          aria-label="Minimum confidence"
          className="rounded-lg border border-[#24365c] bg-[#0a0f19] px-2 py-1.5 text-xs text-slate-200"
        >
          <option value={0}>Any confidence</option>
          <option value={50}>≥ 50</option>
          <option value={70}>≥ 70</option>
          <option value={85}>≥ 85</option>
          <option value={95}>≥ 95</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-[#16223a] text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              {header("#")}
              {header("Indicator", "indicator")}
              {header("Type", "type")}
              {header("Source", "source")}
              {header("Valid From", "validFrom")}
              {header("Conf.", "confidence")}
              {header("Threat")}
              {header("")}
            </tr>
          </thead>
          <tbody className="font-mono text-xs">
            {pageRows.map((ioc, idx) => {
              const rowKey = `${safePage}-${idx}`;
              const isOpen = expanded === rowKey;
              return (
                <Fragment key={rowKey}>
                  <tr
                    className={`border-b border-[#101a2c] hover:bg-white/[0.02] ${
                      isOpen ? "bg-white/[0.03]" : ""
                    }`}
                  >
                    <td className="px-3 py-2 tabular-nums text-slate-600">
                      {safePage * pageSize + idx + 1}
                    </td>
                    <td className="max-w-[280px] truncate px-3 py-2 text-slate-100">
                      {ioc.indicator}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-violet-300/90">
                      {ioc.type}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-cyan-300/80">
                      {ioc.source}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-400">
                      {ioc.validFrom}
                    </td>
                    <td className="px-3 py-2">
                      <ConfidenceCell value={ioc.confidence} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <Badge tone="slate">{ioc.threatType}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => copyIndicator(ioc.indicator, idx)}
                        className="mr-2 rounded-md border border-[#24365c] px-2 py-0.5 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                      >
                        {copiedIdx === idx ? "copied ✓" : "copy"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpanded(isOpen ? null : rowKey)}
                        aria-expanded={isOpen}
                        className="rounded-md border border-[#24365c] px-2 py-0.5 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                      >
                        {isOpen ? "hide" : "details"}
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-[#101a2c] bg-[#0d1526]">
                      <td />
                      <td colSpan={7} className="px-3 py-2.5">
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                          <Detail label="Valid Until" value={ioc.validUntil || "—"} />
                          <Detail label="Actors" value={ioc.actors || "—"} />
                          <Detail label="Kill chain" value={ioc.killChain || "—"} />
                          <Detail label="Threat type" value={ioc.threatType} />
                          <Detail label="Source(s)" value={ioc.source} />
                          <Detail label="Full indicator" value={ioc.indicator} wide />
                        </dl>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  No indicators match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs text-slate-400">
        <label className="flex items-center gap-1.5">
          Rows:
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(0);
            }}
            aria-label="Rows per page"
            className="rounded-md border border-[#24365c] bg-[#0a0f19] px-1.5 py-1 text-xs text-slate-200"
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <span className="tabular-nums">
          {filtered.length === 0
            ? "No rows"
            : `${formatCount(safePage * pageSize + 1)}–${formatCount(
                Math.min((safePage + 1) * pageSize, filtered.length)
              )} of ${formatCount(filtered.length)}`}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <TableNavBtn
            label="Previous page"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            ‹ Prev
          </TableNavBtn>
          <span className="tabular-nums">
            Page {safePage + 1}/{pageCount}
          </span>
          <TableNavBtn
            label="Next page"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          >
            Next ›
          </TableNavBtn>
        </div>
      </div>
    </section>
  );
}

function TableNavBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="rounded-md border border-[#24365c] px-2.5 py-1 text-xs text-slate-300 enabled:hover:border-cyan-500/50 enabled:hover:text-cyan-200 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Detail({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : ""}>
      <dt className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="break-all font-mono text-slate-200">{value}</dd>
    </div>
  );
}
