"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";
import { scanFilesForSecrets } from "@/lib/preview/bundler";

interface HealthPayload {
  storageMode: string;
  databaseConnected: boolean;
  aiMode: string;
  aiModel: string;
}

const CONTROLS = [
  "Sandboxed preview iframe (no same-origin access)",
  "Content-Security-Policy & X-Frame-Options: DENY",
  "CSRF same-origin enforcement on API mutations",
  "Scrypt password hashing & HMAC HTTP-only sessions",
  "SSRF + DNS rebinding protection on URL cloning",
  "RBAC permissions & sliding-window rate limiting",
];

export function SecurityClient() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [testUrl, setTestUrl] = useState("http://169.254.169.254/latest/meta-data");
  const [urlResult, setUrlResult] = useState<string | null>(null);
  const [sampleCode, setSampleCode] = useState('const key = "AIzaSyDemoLeakCheck1234567890123456";');

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthPayload) => setHealth(data))
      .catch(() => {});
  }, []);

  const secrets = scanFilesForSecrets([
    { path: "snippet.ts", language: "ts", content: sampleCode },
  ]);

  async function handleTestSsrf(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects/validate-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: testUrl }),
    });
    const data = (await res.json()) as { valid?: boolean; normalizedUrl?: string; error?: string };
    setUrlResult(res.ok && data.valid ? `Allowed: ${data.normalizedUrl}` : `Blocked: ${data.error}`);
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
          <span className="font-medium flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Security
          </span>
        </div>
        <span className="text-xs text-zinc-400">
          {health ? `${health.storageMode} • ${health.aiModel}` : "Checking..."}
        </span>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CONTROLS.map((item) => (
            <div key={item} className="text-xs text-zinc-300 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleTestSsrf}
            className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 space-y-2.5"
          >
            <div className="text-xs font-semibold text-zinc-200">SSRF URL Check</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={testUrl}
                onChange={(e) => setTestUrl(e.target.value)}
                className="flex-1 rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-indigo-600 text-xs font-medium text-white cursor-pointer"
              >
                Test
              </button>
            </div>
            {urlResult && <p className="text-xs text-amber-300">{urlResult}</p>}
          </form>

          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-zinc-200">Export Secret Scanner</div>
            <input
              type="text"
              value={sampleCode}
              onChange={(e) => setSampleCode(e.target.value)}
              className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs font-mono"
            />
            <p className={secrets.length > 0 ? "text-xs text-rose-300" : "text-xs text-emerald-300"}>
              {secrets.length > 0 ? `Blocked: ${secrets[0]?.secretType}` : "Clean"}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
