"use client";

export type RangeMode = "days" | "custom" | "all";

const PRESETS: Array<{ value: number; label: string }> = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
];

export function DateRangeSelector({
  mode,
  days,
  startDate,
  endDate,
  onChangeMode,
  onDaysChange,
  onStartChange,
  onEndChange,
  error,
  disabled,
}: {
  mode: RangeMode;
  days: number;
  startDate: string;
  endDate: string;
  onChangeMode: (m: RangeMode) => void;
  onDaysChange: (d: number) => void;
  onStartChange: (v: string) => void;
  onEndChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">Collection date range</legend>
      <div
        role="radiogroup"
        aria-label="Collection date range"
        className="flex flex-wrap gap-2"
      >
        {PRESETS.map((p) => (
          <RadioChip
            key={p.value}
            checked={mode === "days" && days === p.value}
            label={p.label}
            onSelect={() => {
              onDaysChange(p.value);
              onChangeMode("days");
            }}
          />
        ))}
        <RadioChip
          checked={mode === "custom"}
          label="Custom"
          onSelect={() => onChangeMode("custom")}
        />
        <RadioChip
          checked={mode === "all"}
          label="All available"
          onSelect={() => onChangeMode("all")}
        />
      </div>

      {mode === "days" && (
        <label className="mt-4 flex items-center gap-3 text-sm text-slate-300">
          Days:
          <input
            type="number"
            min={1}
            max={365}
            value={days}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (Number.isFinite(v)) onDaysChange(Math.min(365, Math.max(1, v)));
            }}
            className="w-24 rounded-lg border border-[#24365c] bg-[#0a0f19] px-3 py-1.5 font-mono text-sm text-slate-200"
          />
          <span className="text-xs text-slate-500">(1–365)</span>
        </label>
      )}

      {mode === "custom" && (
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="text-sm text-slate-300">
            Start date
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => onStartChange(e.target.value)}
              className="mt-1 block rounded-lg border border-[#24365c] bg-[#0a0f19] px-3 py-1.5 font-mono text-sm text-slate-200 [color-scheme:dark]"
            />
          </label>
          <label className="text-sm text-slate-300">
            End date (inclusive)
            <input
              type="date"
              required
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => onEndChange(e.target.value)}
              className="mt-1 block rounded-lg border border-[#24365c] bg-[#0a0f19] px-3 py-1.5 font-mono text-sm text-slate-200 [color-scheme:dark]"
            />
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs text-rose-400">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function RadioChip({
  checked,
  label,
  onSelect,
}: {
  checked: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={`rounded-lg border px-3.5 py-1.5 text-sm transition-colors ${
        checked
          ? "border-cyan-400/60 bg-cyan-500/10 text-cyan-200"
          : "border-[#24365c] bg-[#0d1420] text-slate-300 hover:border-[#2b3f66]"
      }`}
    >
      {label}
    </button>
  );
}
