"use client";

import { ALL_SOURCE_IDS, SOURCE_META } from "@/lib/source-meta";
import { Badge } from "@/components/ui/primitives";
import type { SourceId } from "@/types/ioc";

const sizeTone: Record<string, "slate" | "amber" | "red"> = {
  Small: "slate",
  Medium: "slate",
  Large: "amber",
};

export function SourceSelector({
  selected,
  onToggle,
  hasOtxKey,
  hasAbuseKey,
  disabled,
}: {
  selected: Set<SourceId>;
  onToggle: (id: SourceId) => void;
  hasOtxKey: boolean;
  hasAbuseKey: boolean;
  disabled?: boolean;
}) {
  function keyAvailable(id: SourceId): boolean {
    const meta = SOURCE_META[id];
    if (!meta.requiresKey) return true;
    return meta.keyProvider === "otx" ? hasOtxKey : hasAbuseKey;
  }

  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="sr-only">Threat intelligence sources</legend>
      <div className="grid gap-3 md:grid-cols-2">
        {ALL_SOURCE_IDS.map((id) => {
          const meta = SOURCE_META[id];
          const checked = selected.has(id);
          const available = keyAvailable(id);
          return (
            <label
              key={id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                checked
                  ? "border-cyan-500/50 bg-cyan-500/5"
                  : "border-[#1c2940] bg-[#0d1420] hover:border-[#2b3f66]"
              } ${!available || disabled ? "cursor-not-allowed opacity-55" : ""}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={!available || disabled}
                onChange={() => onToggle(id)}
                aria-describedby={`src-desc-${id}`}
                className="mt-1 h-4 w-4 shrink-0 accent-cyan-400"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    {meta.label}
                  </span>
                  <SizeBadge size={meta.feedSize} />
                  {meta.requiresKey &&
                    (available ? (
                      <Badge tone="green">key ready</Badge>
                    ) : (
                      <Badge tone="red">needs {meta.keyLabel}</Badge>
                    ))}
                  {!meta.requiresKey && <Badge tone="cyan">no key</Badge>}
                </span>
                <span
                  id={`src-desc-${id}`}
                  className="mt-1 block text-xs text-slate-400"
                >
                  {meta.description}
                </span>
                <span className="mt-1.5 block font-mono text-[11px] text-cyan-300/70">
                  {meta.iocTypes}
                </span>
                {meta.warning && (
                  <span className="mt-1.5 block text-[11px] leading-snug text-amber-400/90">
                    ⚠ {meta.warning}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SizeBadge({ size }: { size: "Small" | "Medium" | "Large" }) {
  return (
    <Badge tone={sizeTone[size]}>
      {size === "Large" ? "large feed · slower" : `${size.toLowerCase()} feed`}
    </Badge>
  );
}
