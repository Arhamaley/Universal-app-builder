"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Coins, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface LedgerItem {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
}

interface AuditItem {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface OverviewData {
  workspace: { id: string; name: string; planTier: string };
  creditBalance: number;
  creditLedger: LedgerItem[];
  auditLogs: AuditItem[];
  session: { role: string };
}

export function BillingClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const refreshOverview = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (res.ok) {
      setData((await res.json()) as OverviewData);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then((res) => (res.ok ? (res.json() as Promise<OverviewData>) : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleAction(action: "topup_100" | "upgrade_pro") {
    setBusy(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Action denied." });
        return;
      }
      await refreshOverview();
      setFeedback({
        type: "ok",
        text: action === "upgrade_pro" ? "Upgraded to Pro (+500 credits)." : "Added +100 credits.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="h-14 border-b border-zinc-900 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3 text-sm">
          <Link href="/" className="text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
          <span className="text-zinc-800">/</span>
          <span className="font-medium">Billing &amp; Credits</span>
        </div>
        <span className="text-xs text-zinc-400">Role: {data?.session.role ?? "..."}</span>
      </header>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-zinc-400">
              {data?.workspace.name ?? "Workspace"} • {data?.workspace.planTier ?? "free"} plan
            </div>
            <div className="text-2xl font-semibold text-amber-300 flex items-center gap-2 mt-1">
              <Coins className="w-5 h-5" />
              {data ? `${data.creditBalance} credits` : "..."}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("topup_100")}
              className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:bg-zinc-900 text-xs font-medium cursor-pointer"
            >
              +100 Credits
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("upgrade_pro")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Upgrade Pro (+500)
            </button>
          </div>
        </section>

        {feedback && (
          <p
            className={cn(
              "text-xs rounded-lg px-3 py-2 border",
              feedback.type === "ok"
                ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
                : "bg-rose-950/40 border-rose-800 text-rose-300",
            )}
          >
            {feedback.text}
          </p>
        )}

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Credit History
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.creditLedger ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-xs py-2 border-b border-zinc-900 last:border-0"
                >
                  <span className="font-mono text-zinc-300">{entry.reason}</span>
                  <span className={entry.delta >= 0 ? "text-emerald-400" : "text-rose-400"}>
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Activity Log
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.auditLogs ?? []).map((log) => (
                <div
                  key={log.id}
                  className="text-xs py-2 border-b border-zinc-900 last:border-0"
                >
                  <span className="font-mono text-indigo-300 block">{log.action}</span>
                  <span className="text-zinc-400">{log.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
