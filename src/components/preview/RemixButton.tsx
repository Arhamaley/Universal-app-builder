"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GitFork } from "lucide-react";

export function RemixButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleRemix() {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/remix`, {
        method: "POST",
      });
      const data = (await res.json()) as { project?: { id: string } };
      if (res.ok && data.project) {
        router.push(`/studio?project=${data.project.id}`);
        return;
      }
      router.push("/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleRemix}
      className="inline-flex items-center gap-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1 rounded-md transition disabled:opacity-50 cursor-pointer"
    >
      <GitFork className="w-3.5 h-3.5" />
      {busy ? "Remixing..." : "Remix in Studio"}
    </button>
  );
}
