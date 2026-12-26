"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CHAPTERS } from "@/engine";
import AppNav from "@/components/AppNav";
import ClassAssignments from "@/components/teacher/ClassAssignments";
import ClassSharing from "@/components/teacher/ClassSharing";
import ClassCustomQuests from "@/components/teacher/ClassCustomQuests";
import StudentFeedback from "@/components/teacher/StudentFeedback";

interface ClassItem {
  id: number;
  name: string;
  code: string;
  chapters: number[];
  studentCount: number;
  createdAt: number;
  teacherName: string;
  role?: string;
  isOwner?: boolean;
}

interface Student {
  id: number;
  name: string;
  joinedAt: number;
  xp: number;
  completed: string[];
  challenges: string[];
  streak: number;
  bestStreak: number;
  lastActive: number;
  assignmentsDone: number;
}

interface ClassDetail {
  class: {
    id: number;
    name: string;
    code: string;
    chapters: number[];
    teacherName: string;
    teacherEmail: string;
    teacherId: number;
    isOwner: boolean;
    createdAt: number;
  };
  coTeachers: { id: number; name: string; email: string }[];
  assignmentCount: number;
  students: Student[];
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

function fmtDate(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

export default function TeacherPage() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [requests, setRequests] = useState<ResetRequest[]>([]);
  const [newName, setNewName] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ title: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPicked, setEditPicked] = useState<Set<number>>(new Set());
  const [editBusy, setEditBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [feedbackStudent, setFeedbackStudent] = useState<{ id: number; name: string } | null>(null);

  const loadClasses = useCallback(async () => {
    const res = await fetch("/api/teacher/classes", { cache: "no-store" });
    const data = (await res.json()) as { classes?: ClassItem[] };
    setClasses(data.classes ?? []);
  }, []);

  const loadRequests = useCallback(async () => {
    const res = await fetch("/api/reset-requests", { cache: "no-store" });
    const data = (await res.json()) as { requests?: ResetRequest[] };
    setRequests(data.requests ?? []);
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    const res = await fetch(`/api/teacher/class?id=${id}`, { cache: "no-store" });
    if (!res.ok) {
      setDetail(null);
      return;
    }
    const data = (await res.json()) as ClassDetail;
    setDetail(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as {
          user: { name: string; role: string } | null;
        };
        if (cancelled) return;
        if (!data.user || (data.user.role !== "teacher" && data.user.role !== "admin")) {
          router.replace("/login");
          return;
        }
        setRole(data.user.role);
        setUserName(data.user.name);
        await Promise.all([loadClasses(), loadRequests()]);
      } catch {
        if (!cancelled) router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, loadClasses, loadRequests]);

  const selectClass = async (id: number) => {
    setSelectedId(id);
    setBanner(null);
    setSavedMsg(null);
    setEditOpen(false);
    setFeedbackStudent(null);
    await loadDetail(id);
  };

  const createClass = async () => {
    setError(null);
    if (newName.trim().length < 2) {
      setError("Enter a class name with at least 2 letters.");
      return;
    }
    if (picked.size === 0) {
      setError("Select at least one chapter for this class.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, chapters: [...picked] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create the class.");
      } else {
        setNewName("");
        setPicked(new Set());
        await loadClasses();
        await selectClass(data.class.id);
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const togglePick = (id: number) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openEdit = () => {
    if (!detail) return;
    setError(null);
    setSavedMsg(null);
    setEditName(detail.class.name);
    setEditPicked(new Set(detail.class.chapters));
    setEditOpen(true);
  };

  const toggleEditPick = (id: number) => {
    setEditPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const saveEdit = async () => {
    if (!detail) return;
    setError(null);
    setSavedMsg(null);
    if (editName.trim().length < 2) {
      setError("Enter a class name with at least 2 letters.");
      return;
    }
    if (editPicked.size === 0) {
      setError("Select at least one chapter for this class.");
      return;
    }
    setEditBusy(true);
    try {
      const res = await fetch("/api/teacher/class", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: detail.class.id,
          name: editName,
          chapters: [...editPicked],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update the class.");
      } else {
        setEditOpen(false);
        setSavedMsg(
          `Class updated. Students in "${data.name}" got a notification about the change.`,
        );
        await Promise.all([loadClasses(), loadDetail(detail.class.id)]);
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setEditBusy(false);
  };

  const resetStudentPassword = async (student: Student) => {
    setBanner(null);
    const res = await fetch("/api/teacher/reset-student", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: student.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.password) {
      setBanner({ title: `New password for ${data.name}`, password: data.password });
    } else {
      setError(data.error || "Could not generate a password.");
    }
  };

  const actOnRequest = async (req: ResetRequest, action: "approve" | "reject") => {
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
    await Promise.all([
      loadRequests(),
      selectedId ? loadDetail(selectedId) : Promise.resolve(),
    ]);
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
  const handled = useMemo(() => requests.filter((r) => r.status !== "pending").slice(0, 10), [requests]);

  const ranked = useMemo(() => {
    if (!detail) return [];
    const allowed = new Set(detail.class.chapters);
    return detail.students
      .map((s) => {
        const done = new Set(s.completed);
        const badges = CHAPTERS.filter(
          (c) => allowed.has(c.id) && c.quests.every((q) => done.has(q.id)),
        ).length;
        return { ...s, badges };
      })
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  }, [detail]);

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-mint-400/60";

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <AppNav
        role={role}
        active="teacher"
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
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Teacher page</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Signed in as {userName}. Create classes, share class codes and follow student
              progress.
            </p>
          </div>
          {selectedId && (
            <a
              href={`/api/teacher/report?classId=${selectedId}`}
              className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
            >
              ⬇ Download class report (CSV)
            </a>
          )}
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
              Give this password to the student. It is shown here until you reload the page. The
              student can change it in Settings.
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

        {/* Reset requests */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">
            Password reset requests{" "}
            {pending.length > 0 && (
              <span className="ml-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs text-amber-300">
                {pending.length} pending
              </span>
            )}
          </h2>
          {pending.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No pending requests from your students.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {pending.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/20 bg-ink-850 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100">
                      {r.userName}
                      {r.className ? ` · ${r.className}` : ""}
                    </div>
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
                    <span
                      className={
                        r.status === "resolved" ? "text-emerald-300" : "text-slate-500"
                      }
                    >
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

        {/* Classes */}
        <section className="rounded-xl border border-edge bg-ink-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">Your classes</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {classes.length === 0 && (
              <p className="text-sm text-slate-500">No classes yet. Create one below.</p>
            )}
            {classes.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectClass(c.id)}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  selectedId === c.id
                    ? "border-mint-400/50 bg-mint-400/10 text-mint-200"
                    : "border-edge bg-ink-850 text-slate-300 hover:border-slate-600"
                }`}
              >
                <span className="block font-semibold">{c.name}</span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Code <span className="font-mono text-mint-300">{c.code}</span> ·{" "}
                  {c.studentCount} student{c.studentCount === 1 ? "" : "s"} ·{" "}
                  {c.chapters.length} ch.
                  {c.role === "co-teacher" ? " · co-teacher" : ""}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 rounded-lg border border-edge/70 bg-ink-850 p-4 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="block text-xs font-medium text-slate-400" htmlFor="class-name">
                New class name
              </label>
              <input
                id="class-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Linux Basics — Group A"
                maxLength={60}
                className={`${inputClass} mt-1`}
              />
              <div className="mt-3 text-xs font-medium text-slate-400">
                Chapters for this class ({picked.size} selected)
              </div>
              <div className="thin-scroll mt-1.5 grid max-h-44 grid-cols-2 gap-1 overflow-y-auto pr-1 sm:grid-cols-3">
                {CHAPTERS.map((ch) => (
                  <label
                    key={ch.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-300 hover:bg-ink-800"
                  >
                    <input
                      type="checkbox"
                      checked={picked.has(ch.id)}
                      onChange={() => togglePick(ch.id)}
                      className="accent-emerald-400"
                    />
                    <span className="truncate">
                      {ch.id}. {ch.title}
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPicked(new Set(CHAPTERS.map((c) => c.id)))}
                  className="text-slate-400 hover:text-mint-300"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setPicked(new Set())}
                  className="text-slate-400 hover:text-mint-300"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="flex items-start sm:items-end">
              <button
                type="button"
                onClick={createClass}
                disabled={busy}
                className="rounded-md bg-mint-400 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
              >
                Create class
              </button>
            </div>
          </div>
        </section>

        {/* Selected class detail */}
        {detail && (
          <section className="rounded-xl border border-edge bg-ink-900 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">{detail.class.name}</h2>
                <p className="mt-0.5 text-sm text-slate-400">
                  Class code:{" "}
                  <span className="rounded bg-ink-800 px-2 py-0.5 font-mono text-base font-bold tracking-wider text-mint-300">
                    {detail.class.code}
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Chapters covered:{" "}
                  {detail.class.chapters
                    .map((id) => {
                      const ch = CHAPTERS.find((c) => c.id === id);
                      return ch ? `${ch.id}. ${ch.title}` : id;
                    })
                    .join(", ")}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Students join at <span className="font-mono">/login</span> → “Join class” with
                  this code and their name.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openEdit}
                  className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                >
                  ✎ Edit class
                </button>
                <a
                  href={`/api/teacher/report?classId=${detail.class.id}`}
                  className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300"
                >
                  ⬇ Export CSV report
                </a>
              </div>
            </div>

            {savedMsg && (
              <p className="mt-3 rounded-md border border-mint-400/30 bg-mint-400/10 px-3 py-2 text-xs text-mint-200">
                {savedMsg}
              </p>
            )}

            {editOpen && (
              <div className="mt-4 rounded-lg border border-mint-400/30 bg-ink-850 p-4">
                <h3 className="text-sm font-semibold text-slate-100">Edit class</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Change the class name or the chapters. Students in this class get a notification
                  after you save. Open challenges stay available to everyone.
                </p>
                <label
                  className="mt-3 block text-xs font-medium text-slate-400"
                  htmlFor="edit-class-name"
                >
                  Class name
                </label>
                <input
                  id="edit-class-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={60}
                  className={`${inputClass} mt-1`}
                />
                <div className="mt-3 text-xs font-medium text-slate-400">
                  Chapters for this class ({editPicked.size} selected)
                </div>
                <div className="thin-scroll mt-1.5 grid max-h-44 grid-cols-2 gap-1 overflow-y-auto pr-1 sm:grid-cols-3">
                  {CHAPTERS.map((ch) => (
                    <label
                      key={ch.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-300 hover:bg-ink-800"
                    >
                      <input
                        type="checkbox"
                        checked={editPicked.has(ch.id)}
                        onChange={() => toggleEditPick(ch.id)}
                        className="accent-emerald-400"
                      />
                      <span className="truncate">
                        {ch.id}. {ch.title}
                      </span>
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setEditPicked(new Set(CHAPTERS.map((c) => c.id)))}
                    className="text-slate-400 hover:text-mint-300"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPicked(new Set())}
                    className="text-slate-400 hover:text-mint-300"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={saveEdit}
                    disabled={editBusy}
                    className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
                  >
                    Save changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditOpen(false)}
                    className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <ClassSharing
              classId={detail.class.id}
              owner={{
                id: detail.class.teacherId,
                name: detail.class.teacherName,
                email: detail.class.teacherEmail,
              }}
              coTeachers={detail.coTeachers}
              isOwner={detail.class.isOwner}
              onChanged={() => {
                void loadClasses();
                void loadDetail(detail.class.id);
              }}
            />
            <ClassAssignments
              classId={detail.class.id}
              onChanged={() => {
                void loadDetail(detail.class.id);
              }}
            />
            <ClassCustomQuests classId={detail.class.id} />

            <h3 className="mt-5 text-sm font-semibold text-slate-100">
              Leaderboard & progress ({ranked.length})
            </h3>
            {ranked.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No students have joined yet. Share the class code {detail.class.code}.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-lg border border-edge">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-edge bg-ink-850 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">XP</th>
                      <th className="px-3 py-2">Quests</th>
                      <th className="px-3 py-2">Challenges</th>
                      <th className="px-3 py-2">To-do</th>
                      <th className="px-3 py-2">Badges</th>
                      <th className="px-3 py-2">Streak</th>
                      <th className="px-3 py-2">Last active</th>
                      <th className="px-3 py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-edge/60">
                    {ranked.map((s, i) => (
                      <tr key={s.id} className="hover:bg-ink-850/60">
                        <td className="px-3 py-2 tabular-nums text-slate-500">{i + 1}</td>
                        <td className="px-3 py-2 font-medium text-slate-200">{s.name}</td>
                        <td className="px-3 py-2 tabular-nums text-mint-300">{s.xp}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-300">
                          {s.completed.length}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-300">
                          {s.challenges.length}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-300">
                          {s.assignmentsDone}/{detail.assignmentCount}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-amber-300">🏅 {s.badges}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-300">
                          🔥 {s.streak} <span className="text-slate-600">/ {s.bestStreak}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                          {fmtDate(s.lastActive)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => resetStudentPassword(s)}
                              className="rounded border border-edge px-2 py-1 text-[11px] text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                            >
                              New password
                            </button>
                            <button
                              type="button"
                              onClick={() => setFeedbackStudent({ id: s.id, name: s.name })}
                              className="rounded border border-edge px-2 py-1 text-[11px] text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                            >
                              Notes
                            </button>
                            <a
                              href={`/certificate?studentId=${s.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded border border-edge px-2 py-1 text-[11px] text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                            >
                              Sheet
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {feedbackStudent && (
              <StudentFeedback
                classId={detail.class.id}
                student={feedbackStudent}
                chapters={detail.class.chapters}
                onClose={() => setFeedbackStudent(null)}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
}
