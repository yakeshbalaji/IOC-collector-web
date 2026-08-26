"use client";

import { useState } from "react";
import { Button, Spinner } from "@/components/ui/primitives";
import type { CollectRequest } from "@/lib/schemas";

function fallbackName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `iocs_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(
    d.getDate()
  )}_${p(d.getHours())}${p(d.getMinutes())}.csv`;
}

export function DownloadButton({
  request,
  disabled,
}: {
  request: CollectRequest;
  disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "working" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function download() {
    setState("working");
    setMessage(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });

      if (!res.ok) {
        let msg = "Export failed";
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) msg = data.error;
        } catch {
          /* keep default */
        }
        if (res.status === 429) msg = "Rate limited — wait a moment and retry.";
        setState("error");
        setMessage(msg);
        return;
      }

      const disposition =
        res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? fallbackName();

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("error");
      setMessage("Network error during export");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button onClick={download} disabled={disabled || state === "working"}>
        {state === "working" ? (
          <>
            <Spinner /> Preparing CSV…
          </>
        ) : (
          <>⬇ Download CSV</>
        )}
      </Button>
      <p className="text-[11px] leading-snug text-slate-500">
        SumoLogic-compatible, 10 columns, no header row. Filename like
        iocs_2026-08-26_1610.csv.
      </p>
      {state === "error" && message && (
        <p role="alert" className="text-xs text-rose-400">
          {message}
        </p>
      )}
    </div>
  );
}
