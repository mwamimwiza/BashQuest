"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";

interface Me {
  user: { id: number; email: string; name: string; role: string } | null;
  classroom: { name: string; code: string; teacherName: string } | null;
}

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as Me;
        if (cancelled) return;
        if (!data.user) {
          router.replace("/login");
          return;
        }
        setMe(data);
        setName(data.user.name);
      } catch {
        if (!cancelled) router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const saveName = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      setMessage(
        res.ok
          ? { kind: "ok", text: "Name saved." }
          : { kind: "error", text: data.error || "Could not save the name." },
      );
      if (res.ok && me) setMe({ ...me, user: { ...me.user!, name: data.user?.name ?? name } });
    } catch {
      setMessage({ kind: "error", text: "Cannot reach the server." });
    }
    setBusy(false);
  };

  const savePassword = async () => {
    setMessage(null);
    if (newPassword.length < 6) {
      setMessage({ kind: "error", text: "New password must be at least 6 characters." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ kind: "error", text: data.error || "Could not change the password." });
      } else {
        setMessage({ kind: "ok", text: "Password changed. Use it the next time you sign in." });
        setCurrentPassword("");
        setNewPassword("");
      }
    } catch {
      setMessage({ kind: "error", text: "Cannot reach the server." });
    }
    setBusy(false);
  };

  const deleteAccount = async () => {
    setMessage(null);
    if (!window.confirm("Delete your account and all its progress? This cannot be undone.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ kind: "error", text: data.error || "Could not delete the account." });
        setBusy(false);
        return;
      }
      router.replace("/");
    } catch {
      setMessage({ kind: "error", text: "Cannot reach the server." });
      setBusy(false);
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

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60";

  const user = me?.user;

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <AppNav
        role={user?.role ?? null}
        active="settings"
        right={
          user ? (
            <button
              type="button"
              onClick={logout}
              className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
            >
              Sign out
            </button>
          ) : null
        }
      />

      <main id="main-content" className="mx-auto max-w-xl space-y-5 px-4 py-6 sm:px-6 lg:py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Account settings</h1>

        {!user ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : (
          <>
            <section className="rounded-xl border border-edge bg-ink-900 p-5">
              <h2 className="text-sm font-semibold text-slate-100">Account</h2>
              <dl className="mt-2 space-y-1 text-xs text-slate-400">
                <div>
                  Role:{" "}
                  <span className="text-slate-200 capitalize">
                    {user.role === "student" ? "Student" : user.role}
                  </span>
                </div>
                {user.role !== "student" && (
                  <div>
                    Email: <span className="text-slate-200">{user.email}</span>
                  </div>
                )}
                {me?.classroom && (
                  <div>
                    Class: <span className="text-slate-200">{me.classroom.name}</span> · code{" "}
                    <span className="font-mono text-mint-300">{me.classroom.code}</span> · teacher{" "}
                    {me.classroom.teacherName}
                  </div>
                )}
              </dl>
              {user.role === "student" && (
                <p className="mt-2 text-xs text-slate-500">
                  Sign in on another device with your class code, your name and your password. Set
                  a password below if you do not have one yet.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-edge bg-ink-900 p-5">
              <h2 className="text-sm font-semibold text-slate-100">Name</h2>
              <label className="mt-3 block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Display name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  className={inputClass}
                />
              </label>
              <button
                type="button"
                onClick={saveName}
                disabled={busy}
                className="mt-3 rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
              >
                Save name
              </button>
            </section>

            <section className="rounded-xl border border-edge bg-ink-900 p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                {user.role === "student" ? "Set or change password" : "Change password"}
              </h2>
              <div className="mt-3 space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">
                    Current password (leave empty if you never set one)
                  </span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">
                    New password (at least 6 characters)
                  </span>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    className={inputClass}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={savePassword}
                disabled={busy || !newPassword}
                className="mt-3 rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
              >
                Change password
              </button>
            </section>

            {message && (
              <p
                role={message.kind === "error" ? "alert" : "status"}
                className={`rounded-md border px-3 py-2 text-xs ${
                  message.kind === "error"
                    ? "border-red-400/20 bg-red-400/10 text-red-300"
                    : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                }`}
              >
                {message.text}
              </p>
            )}

            {user.role !== "admin" && (
              <section className="rounded-xl border border-red-400/20 bg-ink-900 p-5">
                <h2 className="text-sm font-semibold text-red-300">Delete account</h2>
                <p className="mt-1 text-xs text-slate-400">
                  This removes your account and progress. It cannot be undone.
                </p>
                <label className="mt-3 block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">
                    Confirm with your password (leave empty if you never set one)
                  </span>
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <button
                  type="button"
                  onClick={deleteAccount}
                  disabled={busy}
                  className="mt-3 rounded-md border border-red-400/40 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-400/10 disabled:opacity-60"
                >
                  Delete my account
                </button>
              </section>
            )}
          </>
        )}

        <p className="text-center text-xs text-slate-500">
          <Link href="/dashboard" className="hover:text-mint-300">
            ← Back to dashboard
          </Link>
        </p>
      </main>
    </div>
  );
}
