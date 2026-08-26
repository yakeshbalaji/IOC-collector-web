"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Card({
  title,
  subtitle,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-[#1c2940] bg-[#0b111c]/90 shadow-lg shadow-black/30 ${className}`}
    >
      {(title || subtitle) && (
        <header className="border-b border-[#1c2940] px-5 py-3.5">
          {title && (
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300/90">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
          )}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:bg-cyan-500/40 disabled:text-slate-950/60 font-semibold",
  secondary:
    "bg-[#16223a] text-slate-200 hover:bg-[#1d2d4d] border border-[#24365c] disabled:opacity-50",
  ghost:
    "bg-transparent text-slate-300 hover:bg-white/5 border border-transparent disabled:opacity-40",
  danger:
    "bg-rose-600/90 text-white hover:bg-rose-500 disabled:opacity-50",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${buttonStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  tone = "slate",
  children,
}: {
  tone?: "slate" | "green" | "red" | "amber" | "cyan" | "violet";
  children: ReactNode;
}) {
  const tones: Record<string, string> = {
    slate: "bg-slate-700/40 text-slate-300 border-slate-600/50",
    green: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    red: "bg-rose-500/10 text-rose-300 border-rose-500/30",
    amber: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    cyan: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
    violet: "bg-violet-500/10 text-violet-300 border-violet-500/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent align-[-2px] ${className}`}
    />
  );
}

export function StatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "good" | "bad" | "warn";
}) {
  const tones: Record<string, string> = {
    default: "text-slate-100",
    good: "text-emerald-300",
    bad: "text-rose-300",
    warn: "text-amber-300",
  };
  return (
    <div className="rounded-xl border border-[#1c2940] bg-[#0b111c]/90 px-4 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${tones[tone]}`}
      >
        {value}
      </div>
    </div>
  );
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const mins = Math.floor(secs / 60);
  const rem = Math.round(secs % 60);
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}
