"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Certificate {
  student: { id: number; name: string };
  className: string | null;
  teacherName: string | null;
  xp: number;
  level: number;
  into: number;
  needed: number;
  completedCount: number;
  customCompleted: { id: string; title: string; xp: number }[];
  totalQuests: number;
  challenges: number;
  totalChallenges: number;
  challengeNames: string[];
  badges: { icon: string; badge: string; chapter: number; title: string }[];
  badgesTotal: number;
  streak: number;
  bestStreak: number;
  lastActive: number;
  issuedAt: number;
}

function fmtDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Printable progress sheet / certificate for the signed-in student or (for teachers) one student. */
export default function CertificatePage() {
  const [data, setData] = useState<Certificate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const studentId =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("studentId")
          : null;
      try {
        const res = await fetch(
          `/api/certificate${studentId ? `?studentId=${encodeURIComponent(studentId)}` : ""}`,
          { cache: "no-store" },
        );
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setError(body.error || "Could not load the certificate.");
        else setData(body as Certificate);
      } catch {
        if (!cancelled) setError("Cannot reach the server.");
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const backHref =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("studentId")
      ? "/teacher"
      : "/dashboard";

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200 print:bg-white">
      <div className="no-print mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 pt-6">
        <Link href={backHref} className="text-xs text-slate-500 hover:text-mint-300">
          ← Back
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!data}
          className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
        >
          🖨 Print / Save as PDF
        </button>
      </div>

      <main id="main-content" className="mx-auto max-w-3xl px-4 py-6">
        {loading && <p className="text-sm text-slate-400">Loading certificate…</p>}
        {error && (
          <p role="alert" className="rounded-md border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        {data && (
          <article
            className="certificate rounded-2xl border-4 border-double p-6 shadow-xl sm:p-10 print:border-0 print:p-0 print:shadow-none"
            style={{ backgroundColor: "#ffffff", color: "#0f172a", borderColor: "#047857" }}
          >
            <header className="text-center">
              <div
                className="text-xs font-semibold uppercase tracking-[0.25em]"
                style={{ color: "#047857" }}
              >
                BashQuest · Learn Linux in the terminal
              </div>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Certificate of Progress
              </h1>
              <p className="mt-1 text-sm" style={{ color: "#475569" }}>
                This sheet shows what the student finished and earned.
              </p>
            </header>

            <div className="mt-6 text-center">
              <div className="text-xs uppercase tracking-wider" style={{ color: "#64748b" }}>
                Awarded to
              </div>
              <div className="mt-1 text-2xl font-semibold">{data.student.name}</div>
              {data.className && (
                <div className="mt-1 text-sm" style={{ color: "#475569" }}>
                  Class {data.className}
                  {data.teacherName ? ` · Teacher ${data.teacherName}` : ""}
                </div>
              )}
            </div>

            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total XP", value: data.xp },
                { label: "Level", value: data.level },
                { label: "Quests done", value: `${data.completedCount}/${data.totalQuests}` },
                { label: "Challenges", value: `${data.challenges}/${data.totalChallenges}` },
              ].map((box) => (
                <div
                  key={box.label}
                  className="rounded-lg border px-3 py-2.5 text-center"
                  style={{ borderColor: "#cbd5e1", backgroundColor: "#f8fafc" }}
                >
                  <div className="text-[11px] uppercase tracking-wider" style={{ color: "#64748b" }}>
                    {box.label}
                  </div>
                  <div className="mt-0.5 text-xl font-bold tabular-nums" style={{ color: "#0f172a" }}>
                    {box.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <section>
                <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "#047857" }}>
                  Badges earned ({data.badges.length}/{data.badgesTotal})
                </h2>
                {data.badges.length === 0 ? (
                  <p className="mt-1.5 text-sm" style={{ color: "#475569" }}>
                    No chapter badges yet. Finish all quests of a chapter to earn its badge.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {data.badges.map((b) => (
                      <li key={b.chapter}>
                        <span aria-hidden>{b.icon}</span> {b.badge}
                        <span style={{ color: "#64748b" }}> · Chapter {b.chapter}: {b.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "#047857" }}>
                  Streak & activity
                </h2>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>Current streak: {data.streak} day{data.streak === 1 ? "" : "s"}</li>
                  <li>Best streak: {data.bestStreak} day{data.bestStreak === 1 ? "" : "s"}</li>
                  <li>
                    Last active: {data.lastActive ? fmtDay(data.lastActive) : "—"}
                  </li>
                  {data.challengeNames.length > 0 && (
                    <li>
                      Open challenges: {data.challengeNames.join(", ")}
                    </li>
                  )}
                </ul>
              </section>
            </div>

            {data.customCompleted.length > 0 && (
              <section className="mt-5">
                <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "#047857" }}>
                  Class quests completed
                </h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                  {data.customCompleted.map((q) => (
                    <li
                      key={q.id}
                      className="rounded-full border px-3 py-1"
                      style={{ borderColor: "#cbd5e1", backgroundColor: "#f8fafc" }}
                    >
                      {q.title} <span style={{ color: "#64748b" }}>+{q.xp} XP</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <footer className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t pt-4 text-xs" style={{ borderColor: "#cbd5e1", color: "#475569" }}>
              <div>
                <div>Issued on {fmtDay(data.issuedAt)}</div>
                <div>Progress sheet from BashQuest</div>
              </div>
              <div className="text-right">
                <div className="h-8" />
                <div className="border-t px-6 pt-1" style={{ borderColor: "#475569" }}>
                  Teacher / Admin signature
                </div>
              </div>
            </footer>
          </article>
        )}
      </main>

      <style>{`
        @media print {
          .no-print { display: none !important; }
          html, body { background: #ffffff !important; }
          .certificate { border: 4px double #047857 !important; box-shadow: none !important; }
          main { max-width: none !important; padding: 0 !important; }
        }
        @page { margin: 14mm; }
      `}</style>
    </div>
  );
}
