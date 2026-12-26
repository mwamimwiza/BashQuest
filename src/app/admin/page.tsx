"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";

interface Teacher {
  id: number;
  name: string;
  email: string;
  createdAt: number;
  classCount: number;
}

interface Notification {
  id: number;
  kind: string;
  text: string;
  read: number;
  createdAt: number;
}

interface ResetRequest {
  id: number;
  status: string;
  note: string;
  tempPassword: string | null;
  createdAt: number;
  resolvedAt: number | null;
  userId: number;
  userName: string;
  userRole: string;
  className: string | null;
}

interface Backup {
  file: string;
  size: number;
  time: number;
}

interface AuditEntry {
  id: number;
  actorEmail: string;
  action: string;
  detail: string;
  ip: string;
  createdAt: number;
}

function fmtDate(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

function fmtSize(n: number): string {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024).toFixed(1)} KB`;
}

export default function AdminPage() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [requests, setRequests] = useState<ResetRequest[]>([]);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [tName, setTName] = useState("");
  const [tEmail, setTEmail] = useState("");
  const [tPassword, setTPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ title: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTeachers = useCallback(async () => {
    const res = await fetch("/api/admin/teachers", { cache: "no-store" });
    const data = (await res.json()) as { teachers?: Teacher[] };
    setTeachers(data.teachers ?? []);
  }, []);

  const loadRequests = useCallback(async () => {
    const res = await fetch("/api/reset-requests", { cache: "no-store" });
    const data = (await res.json()) as { requests?: ResetRequest[] };
    setRequests(data.requests ?? []);
  }, []);

  const loadNotifications = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    const data = (await res.json()) as { notifications?: Notification[] };
    setNotifications(data.notifications ?? []);
  }, []);

  const loadBackups = useCallback(async () => {
    const res = await fetch("/api/admin/backups", { cache: "no-store" });
    const data = (await res.json()) as { backups?: Backup[] };
    setBackups(data.backups ?? []);
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/audit", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { entries?: AuditEntry[] };
      setAudit(data.entries ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as { user: { name: string; role: string } | null };
        if (cancelled) return;
        if (!data.user || data.user.role !== "admin") {
          router.replace("/login");
          return;
        }
        setRole(data.user.role);
        setUserName(data.user.name);
        await Promise.all([
          loadTeachers(),
          loadRequests(),
          loadNotifications(),
          loadBackups(),
          loadAudit(),
        ]);
      } catch {
        if (!cancelled) router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, loadTeachers, loadRequests, loadNotifications, loadBackups, loadAudit]);

  const createTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tName, email: tEmail, password: tPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create the teacher account.");
      } else {
        setNotice(`Teacher account created for ${data.teacher.email}. Share the password safely.`);
        setTName("");
        setTEmail("");
        setTPassword("");
        await loadTeachers();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const teacherAction = async (t: Teacher, action: "reset" | "delete") => {
    setError(null);
    setNotice(null);
    setBanner(null);
    if (
      action === "delete" &&
      !window.confirm(`Delete teacher ${t.name} (${t.email}) and their classes? This cannot be undone.`)
    ) {
      return;
    }
    const res = await fetch("/api/admin/teachers/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, action }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Action failed.");
      return;
    }
    if (action === "reset" && data.password) {
      setBanner({ title: `New password for ${data.name}`, password: data.password });
    } else if (action === "delete") {
      setNotice(`Teacher ${t.name} was deleted.`);
    }
    await loadTeachers();
  };

  const actOnRequest = async (req: ResetRequest, action: "approve" | "reject") => {
    setError(null);
    setNotice(null);
    setBanner(null);
    const res = await fetch("/api/reset-requests/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: req.id, action }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not update the request.");
      return;
    }
    if (action === "approve" && data.password) {
      setBanner({ title: `New password for ${data.name}`, password: data.password });
    }
    await Promise.all([loadRequests(), loadNotifications()]);
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read" }),
    });
    await loadNotifications();
  };

  const createBackup = async () => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Backup failed.");
    } else {
      setNotice(`Backup created: ${data.file}`);
      setBackups(data.backups ?? []);
    }
  };

  const restore = async (file: string) => {
    setError(null);
    setNotice(null);
    if (
      !window.confirm(
        `Restore backup ${file}? Current data will be replaced. You may need to sign in again.`,
      )
    ) {
      return;
    }
    const res = await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore", file }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Restore failed.");
    } else {
      setNotice(data.message || "Backup restored.");
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.assign("/");
  };

  const pending = useMemo(() => requests.filter((r) => r.status === "pending"), [requests]);
  const handled = useMemo(
    () => requests.filter((r) => r.status !== "pending").slice(0, 10),
    [requests],
  );
  const unread = notifications.filter((n) => !n.read).length;

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-mint-400/60";

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <AppNav
        role={role}
        active="admin"
        right={
          <button
            type="button"
            onClick={logout}
            className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
          >
            Sign out
          </button>
        }
      />

      <main id="main-content" className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Admin page</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Signed in as {userName}. Create teacher accounts, handle reset requests and manage
            server backups.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              {banner.title}
            </div>
            <div className="mt-1 font-mono text-xl font-bold tracking-wider text-amber-100">
              {banner.password}
            </div>
            <p className="mt-1 text-xs text-amber-200/80">
              Give this password to the teacher. It is shown until you reload the page. They can
              change it in Settings.
            </p>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="mt-2 text-xs text-amber-300 underline-offset-2 hover:underline"
            >
              Hide
            </button>
          </div>
        )}
        {error && (
          <p className="rounded-md border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
            {notice}
          </p>
        )}

        {/* Teacher reset requests */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">
            Teacher password reset requests{" "}
            {pending.length > 0 && (
              <span className="ml-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs text-amber-300">
                {pending.length} pending
              </span>
            )}
          </h2>
          {pending.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No pending requests from teachers.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {pending.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/20 bg-ink-850 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100">{r.userName}</div>
                    <div className="text-xs text-slate-500">
                      Asked {fmtDate(r.createdAt)}
                      {r.note ? ` · “${r.note}”` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => actOnRequest(r, "approve")}
                      className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300"
                    >
                      Approve & generate password
                    </button>
                    <button
                      type="button"
                      onClick={() => actOnRequest(r, "reject")}
                      className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {handled.length > 0 && (
            <details className="mt-3 text-xs text-slate-400">
              <summary className="cursor-pointer hover:text-mint-300">Recent handled requests</summary>
              <ul className="mt-2 space-y-1">
                {handled.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-300">{r.userName}</span>
                    <span className={r.status === "resolved" ? "text-emerald-300" : "text-slate-500"}>
                      {r.status}
                    </span>
                    {r.tempPassword && (
                      <span className="font-mono text-amber-300">{r.tempPassword}</span>
                    )}
                    <span className="text-slate-600">{fmtDate(r.resolvedAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        {/* Notifications */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-100">
              Notifications{" "}
              {unread > 0 && (
                <span className="ml-1 rounded-full bg-mint-400/20 px-2 py-0.5 text-xs text-mint-300">
                  {unread} new
                </span>
              )}
            </h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs text-slate-400 hover:text-mint-300"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="thin-scroll mt-3 max-h-48 space-y-1 overflow-y-auto text-xs">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-md px-2.5 py-1.5 ${
                    n.read ? "text-slate-500" : "bg-ink-850 text-slate-300"
                  }`}
                >
                  {n.text} <span className="text-slate-600">· {fmtDate(n.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Teachers */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">Teachers</h2>
          <form onSubmit={createTeacher} className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              placeholder="Teacher name"
              maxLength={40}
              className={inputClass}
            />
            <input
              type="email"
              value={tEmail}
              onChange={(e) => setTEmail(e.target.value)}
              placeholder="teacher@school.org"
              required
              className={inputClass}
            />
            <input
              type="password"
              value={tPassword}
              onChange={(e) => setTPassword(e.target.value)}
              placeholder="Starting password (6+ characters)"
              required
              minLength={6}
              className={inputClass}
            />
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-mint-400 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
              >
                Create teacher account
              </button>
            </div>
          </form>

          {teachers.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No teacher accounts yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-lg border border-edge">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-edge bg-ink-850 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Classes</th>
                    <th className="px-3 py-2">Created</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge/60">
                  {teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-ink-850/60">
                      <td className="px-3 py-2 font-medium text-slate-200">{t.name}</td>
                      <td className="px-3 py-2 text-slate-400">{t.email}</td>
                      <td className="px-3 py-2 tabular-nums text-slate-300">{t.classCount}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                        {fmtDate(t.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => teacherAction(t, "reset")}
                            className="rounded border border-edge px-2 py-1 text-[11px] text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                          >
                            New password
                          </button>
                          <button
                            type="button"
                            onClick={() => teacherAction(t, "delete")}
                            className="rounded border border-red-400/30 px-2 py-1 text-[11px] text-red-300 hover:bg-red-400/10"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Backups */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Server backups</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-400">
                The server makes one automatic backup each day and keeps the last 10 copies in the
                data folder. Download a copy or restore one below.
              </p>
            </div>
            <button
              type="button"
              onClick={createBackup}
              className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300"
            >
              Create backup now
            </button>
          </div>
          {backups.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No backup files yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-edge">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-edge bg-ink-850 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">File</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge/60">
                  {backups.map((b) => (
                    <tr key={b.file} className="hover:bg-ink-850/60">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-300">{b.file}</td>
                      <td className="px-3 py-2 tabular-nums text-slate-400">{fmtSize(b.size)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                        {fmtDate(b.time)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <a
                            href={`/api/admin/backups/download?file=${encodeURIComponent(b.file)}`}
                            className="rounded border border-edge px-2 py-1 text-[11px] text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                          >
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => restore(b.file)}
                            className="rounded border border-amber-400/30 px-2 py-1 text-[11px] text-amber-300 hover:bg-amber-400/10"
                          >
                            Restore
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Audit log */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Audit log</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Recent sign-ins, class changes, resets and admin actions (latest 100).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAudit()}
              className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
            >
              Refresh
            </button>
          </div>
          {audit.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            <div className="thin-scroll mt-3 max-h-72 overflow-y-auto rounded-lg border border-edge">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-edge bg-ink-850 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Who</th>
                    <th className="px-3 py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge/60">
                  {audit.map((e) => (
                    <tr key={e.id} className="hover:bg-ink-850/60">
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-500">
                        {fmtDate(e.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-mint-300">
                        {e.action}
                      </td>
                      <td className="px-3 py-1.5 text-slate-400">{e.actorEmail || "—"}</td>
                      <td className="px-3 py-1.5 text-slate-400">
                        {e.detail}
                        {e.ip ? <span className="text-slate-600"> · {e.ip}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
