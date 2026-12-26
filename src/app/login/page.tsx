"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GUEST_KEY } from "@/lib/player";

type Mode = "signin" | "student" | "join" | "forgot-student" | "forgot-teacher";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [classCode, setClassCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasGuest, setHasGuest] = useState(false);
  const [mergeGuest, setMergeGuest] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(GUEST_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { completed?: unknown; challenges?: unknown };
      const n =
        (Array.isArray(saved.completed) ? saved.completed.length : 0) +
        (Array.isArray(saved.challenges) ? saved.challenges.length : 0);
      if (n > 0) setHasGuest(true);
    } catch {
      /* ignore corrupt guest data */
    }
  }, []);

  /** One-click move of the guest progress in this browser into the signed-in account. */
  const mergeGuestProgress = async () => {
    if (!mergeGuest) return;
    try {
      const raw = localStorage.getItem(GUEST_KEY);
      if (!raw) return;
      const guest = JSON.parse(raw) as { completed?: unknown; challenges?: unknown };
      const gc = Array.isArray(guest.completed)
        ? guest.completed.filter((x): x is string => typeof x === "string")
        : [];
      const gh = Array.isArray(guest.challenges)
        ? guest.challenges.filter((x): x is string => typeof x === "string")
        : [];
      if (gc.length === 0 && gh.length === 0) {
        localStorage.removeItem(GUEST_KEY);
        return;
      }
      const curRes = await fetch("/api/progress", { cache: "no-store" });
      const cur = curRes.ok
        ? ((await curRes.json()) as {
            progress?: {
              completed?: string[];
              challenges?: string[];
              activeQuest?: string | null;
              activeChallenge?: string | null;
            };
          }).progress
        : undefined;
      const completed = Array.from(new Set([...(cur?.completed ?? []), ...gc]));
      const challenges = Array.from(new Set([...(cur?.challenges ?? []), ...gh]));
      const res = await fetch("/api/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          completed,
          activeQuest: cur?.activeQuest ?? gc.find((id) => !/^cq:/.test(id)) ?? null,
          challenges,
          activeChallenge: cur?.activeChallenge ?? gh[0] ?? null,
        }),
      });
      if (res.ok) localStorage.removeItem(GUEST_KEY);
    } catch {
      /* keep the guest data for another try */
    }
  };

  const clear = () => {
    setError(null);
    setOk(null);
  };

  const switchMode = (next: Mode) => {
    clear();
    setMode(next);
  };

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    clear();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { res, data } = await post("/api/auth/login", { email, password });
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : "Something went wrong.");
          setBusy(false);
          return;
        }
        router.replace("/");
        router.refresh();
        return;
      }
      if (mode === "student") {
        const { res, data } = await post("/api/auth/login", { classCode, name, password });
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : "Something went wrong.");
          setBusy(false);
          return;
        }
        await mergeGuestProgress();
        router.replace("/");
        router.refresh();
        return;
      }
      if (mode === "join") {
        const { res, data } = await post("/api/teacher/join", { code: classCode, name });
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : "Something went wrong.");
          setBusy(false);
          return;
        }
        await mergeGuestProgress();
        router.replace("/");
        router.refresh();
        return;
      }
      if (mode === "forgot-student") {
        const { res, data } = await post("/api/reset-requests", {
          classCode,
          name,
          note,
        });
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : "Something went wrong.");
          setBusy(false);
          return;
        }
        setOk(
          typeof data.message === "string"
            ? data.message
            : "Request sent to your teacher.",
        );
        setBusy(false);
        return;
      }
      const { res, data } = await post("/api/reset-requests", { email, note });
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Something went wrong.");
        setBusy(false);
        return;
      }
      setOk(
        typeof data.message === "string" ? data.message : "Request sent to the admin.",
      );
      setBusy(false);
    } catch {
      setError("Cannot reach the server. Try again.");
      setBusy(false);
    }
  };

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors focus:border-mint-400/60";

  const title =
    mode === "signin"
      ? "Sign in"
      : mode === "student"
        ? "Student sign in"
        : mode === "join"
          ? "Join a class"
          : mode.startsWith("forgot")
            ? "Forgot password"
            : "";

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
          <div className="mb-5 grid grid-cols-3 rounded-lg border border-edge bg-ink-950 p-1 text-xs">
            {(
              [
                ["signin", "Teacher / Admin"],
                ["student", "Student"],
                ["join", "Join class"],
              ] as [Mode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-md py-1.5 font-medium transition-colors ${
                  mode === m
                    ? "bg-mint-400 text-ink-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <h1 className="mb-4 text-center text-sm font-semibold text-slate-200">{title}</h1>

          <form onSubmit={submit} className="space-y-4">
            {mode === "signin" && (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="Your password"
                    className={inputClass}
                  />
                </label>
              </>
            )}

            {mode === "student" && (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Class code</span>
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                    required
                    placeholder="ABC234"
                    className={`${inputClass} font-mono uppercase tracking-wider`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Your name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={40}
                    placeholder="Ada"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="The password you set"
                    className={inputClass}
                  />
                </label>
              </>
            )}

            {mode === "join" && (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Class code</span>
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                    required
                    placeholder="ABC234"
                    className={`${inputClass} font-mono uppercase tracking-wider`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">
                    Your name in class
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={40}
                    placeholder="Ada Lovelace"
                    className={inputClass}
                  />
                </label>
              </>
            )}

            {mode === "forgot-student" && (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Class code</span>
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                    required
                    placeholder="ABC234"
                    className={`${inputClass} font-mono uppercase tracking-wider`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Your name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Ada"
                    className={inputClass}
                  />
                </label>
              </>
            )}

            {mode === "forgot-teacher" && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Your email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </label>
            )}

            {(mode === "forgot-student" || mode === "forgot-teacher") && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">
                  Note (optional)
                </span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                  placeholder="For example: I lost my password"
                  className={inputClass}
                />
              </label>
            )}

            {(mode === "student" || mode === "join") && hasGuest && (
              <label className="flex items-start gap-2 rounded-md border border-mint-400/20 bg-mint-400/5 px-3 py-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={mergeGuest}
                  onChange={(e) => setMergeGuest(e.target.checked)}
                  className="mt-0.5 accent-emerald-400"
                />
                <span>
                  Bring my guest progress from this browser into this account. One click, no
                  typing. Old quests, challenges and XP move with you.
                </span>
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300"
              >
                {error}
              </p>
            )}
            {ok && (
              <p
                role="status"
                className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300"
              >
                {ok}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-mint-400 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy
                ? "Please wait…"
                : mode === "signin" || mode === "student"
                  ? "Sign in and continue"
                  : mode === "join"
                    ? "Join class"
                    : "Send reset request"}
            </button>
          </form>

          <div className="mt-4 space-y-1.5 text-center text-[11px] text-slate-500">
            {mode === "signin" && (
              <button
                type="button"
                onClick={() => switchMode("forgot-teacher")}
                className="text-slate-400 underline-offset-2 hover:text-mint-300 hover:underline"
              >
                Forgot password? Ask the admin
              </button>
            )}
            {mode === "student" && (
              <button
                type="button"
                onClick={() => switchMode("forgot-student")}
                className="text-slate-400 underline-offset-2 hover:text-mint-300 hover:underline"
              >
                Forgot password? Ask your teacher
              </button>
            )}
            {(mode === "forgot-student" || mode === "forgot-teacher") && (
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="text-slate-400 underline-offset-2 hover:text-mint-300 hover:underline"
              >
                ← Back to sign in
              </button>
            )}
            {mode === "join" && (
              <p>
                A student joins with the class code and a name. Set a password later in Settings.
              </p>
            )}
            {mode === "signin" && (
              <p>Teacher accounts are created by an admin.</p>
            )}
          </div>
        </div>

        <div className="mt-5 text-center">
          <Link href="/" className="text-xs text-slate-500 transition-colors hover:text-mint-300">
            ← Continue as guest (progress stays in this browser)
          </Link>
        </div>
      </div>
    </div>
  );
}
