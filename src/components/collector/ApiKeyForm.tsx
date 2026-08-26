"use client";

import { useState } from "react";
import { Button, Badge } from "@/components/ui/primitives";

export interface ApiKeys {
  otxApiKey: string;
  abuseAuthKey: string;
}

interface KeyFieldProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  onTest?: () => void;
  testState?: "idle" | "testing" | "valid" | "invalid";
  testMessage?: string;
}

function KeyField({
  id,
  label,
  hint,
  value,
  onChange,
  onTest,
  testState = "idle",
  testMessage,
}: KeyFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-sm font-medium text-slate-200"
      >
        {label}
      </label>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          name={id}
          type={show ? "text" : "password"}
          value={value}
          autoComplete="new-password"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-[#24365c] bg-[#0a0f19] px-3 py-2 font-mono text-sm text-slate-200 placeholder:text-slate-600"
          placeholder="••••••••••••••••••••"
        />
        <Button
          variant="ghost"
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          aria-label={show ? "Hide key" : "Show key"}
          className="px-2 py-1 text-xs"
        >
          {show ? "Hide" : "Show"}
        </Button>
        {onTest && (
          <Button
            variant="secondary"
            type="button"
            onClick={onTest}
            disabled={value.trim().length === 0 || testState === "testing"}
            className="px-3 py-1.5 text-xs"
          >
            {testState === "testing" ? "Testing…" : `Test ${label.split(" ")[0]} Key`}
          </Button>
        )}
      </div>
      {testState === "valid" && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-400">
          <span aria-hidden>✓</span> {testMessage ?? "Valid credentials"}
        </p>
      )}
      {testState === "invalid" && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
          <span aria-hidden>✗</span> {testMessage ?? "Invalid credentials"}
        </p>
      )}
    </div>
  );
}

export function ApiKeyForm({
  keys,
  onChange,
}: {
  keys: ApiKeys;
  onChange: (keys: ApiKeys) => void;
}) {
  const [otxState, setOtxState] = useState<{
    state: "idle" | "testing" | "valid" | "invalid";
    message?: string;
  }>({ state: "idle" });
  const [abuseState, setAbuseState] = useState<{
    state: "idle" | "testing" | "valid" | "invalid";
    message?: string;
  }>({ state: "idle" });

  async function runTest(
    provider: "otx" | "abuse",
    key: string,
    setState: (s: { state: "idle" | "testing" | "valid" | "invalid"; message?: string }) => void
  ) {
    setState({ state: "testing" });
    try {
      const res = await fetch("/api/test-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, key }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        message?: string;
      };
      setState({
        state: data.valid ? "valid" : "invalid",
        message:
          data.message ?? (res.status === 429 ? "Rate limited — retry shortly" : undefined),
      });
    } catch {
      setState({ state: "invalid", message: "Could not reach validation endpoint" });
    }
  }

  return (
    <>
      <KeyField
        id="otx-api-key"
        label="AlienVault OTX API Key"
        hint="Free key from otx.alienvault.com → Settings → API Keys. Required for OTX sources."
        value={keys.otxApiKey}
        onChange={(v) => {
          setOtxState({ state: "idle" });
          onChange({ ...keys, otxApiKey: v });
        }}
        onTest={() => runTest("otx", keys.otxApiKey, setOtxState)}
        testState={otxState.state}
        testMessage={otxState.message}
      />
      <KeyField
        id="abuse-auth-key"
        label="Abuse.ch Auth Key"
        hint="Free key from auth.abuse.ch. Required for MalwareBazaar."
        value={keys.abuseAuthKey}
        onChange={(v) => {
          setAbuseState({ state: "idle" });
          onChange({ ...keys, abuseAuthKey: v });
        }}
        onTest={() => runTest("abuse", keys.abuseAuthKey, setAbuseState)}
        testState={abuseState.state}
        testMessage={abuseState.message}
      />
      <p className="rounded-lg border border-[#24365c]/60 bg-[#0d1526] px-3 py-2 text-xs leading-relaxed text-slate-500">
        Keys are held in this browser tab&apos;s memory only and are sent over HTTPS to
        the application server for each request. They are never stored, logged, or
        embedded in downloaded files.
        {keys.otxApiKey || keys.abuseAuthKey ? (
          <Badge tone="cyan">memory only</Badge>
        ) : null}
      </p>
    </>
  );
}
