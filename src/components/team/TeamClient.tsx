"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Trash2, UserPlus } from "lucide-react";
import type { WorkspaceRole } from "@/lib/validation/project";

interface MemberItem {
  id: string;
  email: string;
  name: string;
  role: WorkspaceRole;
}

export function TeamClient() {
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [activeRole, setActiveRole] = useState<WorkspaceRole>("owner");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>("editor");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const refreshTeam = useCallback(async () => {
    const res = await fetch("/api/team");
    if (res.ok) {
      const json = (await res.json()) as { members: MemberItem[]; session: { role: WorkspaceRole } };
      setMembers(json.members);
      setActiveRole(json.session.role);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/team")
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ members: MemberItem[]; session: { role: WorkspaceRole } }>)
          : null,
      )
      .then((json) => {
        if (active && json) {
          setMembers(json.members);
          setActiveRole(json.session.role);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role: inviteRole }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Invite failed." });
        return;
      }
      setName("");
      setEmail("");
      await refreshTeam();
      setFeedback({ type: "ok", text: "Member added." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(memberId: string, nextRole: WorkspaceRole) {
    setFeedback(null);
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, role: nextRole }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error ?? "Update denied." });
      return;
    }
    await refreshTeam();
    setFeedback({ type: "ok", text: `Updated role to ${nextRole}.` });
  }

  async function handleRemove(memberId: string) {
    setFeedback(null);
    const res = await fetch("/api/team", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error ?? "Remove denied." });
      return;
    }
    await refreshTeam();
    setFeedback({ type: "ok", text: "Member removed." });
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
          <span className="font-medium">Team</span>
        </div>
        <span className="text-xs text-zinc-400">Role: {activeRole}</span>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        <form
          onSubmit={handleInvite}
          className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs sm:w-36"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="flex-1 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs"
          >
            <option value="admin">admin</option>
            <option value="editor">editor</option>
            <option value="viewer">viewer</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invite
          </button>
        </form>

        {feedback && (
          <p
            className={
              feedback.type === "ok"
                ? "text-xs rounded-lg px-3 py-2 border bg-emerald-950/40 border-emerald-800 text-emerald-300"
                : "text-xs rounded-lg px-3 py-2 border bg-rose-950/40 border-rose-800 text-rose-300"
            }
          >
            {feedback.text}
          </p>
        )}

        <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 divide-y divide-zinc-900">
          {members.map((member) => (
            <div
              key={member.id}
              className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-zinc-100 truncate">{member.name}</div>
                <div className="text-zinc-500 truncate">{member.email}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label={`Role for ${member.email}`}
                  value={member.role}
                  onChange={(e) => handleRoleChange(member.id, e.target.value as WorkspaceRole)}
                  className="rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1 text-xs"
                >
                  <option value="owner">owner</option>
                  <option value="admin">admin</option>
                  <option value="editor">editor</option>
                  <option value="viewer">viewer</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleRemove(member.id)}
                  className="p-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
