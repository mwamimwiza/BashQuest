"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Mode = "login" | "register";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login" ? { email, password } : { name, email, password },
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Something went wrong.");
        setBusy(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Cannot reach the server. Try again.");
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-950 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-lg border border-mint-400/30 bg-mint-400/10 font-mono text-sm font-bold text-mint-400">
            $_
          </span>
          <div className="leading-tight">
            <div className="text-lg font-semibold tracking-tight text-slate-100">BashQuest</div>
            <div className="text-xs text-slate-500">Learn Linux in the terminal</div>
          </div>
        </div>

        <div className="rounded-xl border border-edge bg-ink-900 p-6 shadow-2xl">
          <div className="mb-5 grid grid-cols-2 rounded-lg border border-edge bg-ink-950 p-1 text-sm">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`rounded-md py-1.5 font-medium transition-colors ${
                mode === "login"
                  ? "bg-mint-400 text-ink-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode("register")}
              className={`rounded-md py-1.5 font-medium transition-colors ${
                mode === "register"
                  ? "bg-mint-400 text-ink-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "register" && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={40}
                  placeholder="Ada"
                  className="w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60"
                />
              </label>
            )}

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-400">Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                placeholder="you@example.com"
                className="w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-400">Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={6}
                placeholder={mode === "register" ? "At least 6 characters" : "Your password"}
                className="w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-mint-400 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in and continue"
                  : "Create account"}
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
            {mode === "login"
              ? "Your XP, badges and completed quests are saved to your account."
              : "Progress is saved after every completed quest."}
          </p>
        </div>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="text-xs text-slate-500 transition-colors hover:text-mint-300"
          >
            ← Continue as guest (progress stays in this browser)
          </Link>
        </div>
      </div>
    </div>
  );
}
