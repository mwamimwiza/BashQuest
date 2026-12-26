import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getStudentClass } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getProgress } from "@/lib/progress";
import { canAccessStudent, sharedClass } from "@/lib/classes";
import {
  CHALLENGES,
  CHALLENGE_COUNT,
  CHAPTERS,
  getQuest,
  levelFromXp,
  type Check,
} from "@/engine";

interface CustomRow {
  id: number;
  title: string;
  xp: number;
  check_json: string;
}

/** Printable progress sheet / certificate data for a student. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const requested = req.nextUrl.searchParams.get("studentId");
  let studentId: number;
  let cls: { id: number; name: string; chapters: number[] } | null = null;

  if (requested) {
    studentId = Number(requested);
    if (!Number.isInteger(studentId)) {
      return NextResponse.json({ error: "Invalid student id." }, { status: 400 });
    }
    if (studentId !== user.id) {
      if (user.role !== "teacher" && user.role !== "admin") {
        return NextResponse.json({ error: "Not allowed." }, { status: 403 });
      }
      if (!canAccessStudent(user, studentId)) {
        return NextResponse.json({ error: "Not your student." }, { status: 403 });
      }
    }
    cls = sharedClass(user.id, studentId, user.role === "admin" || user.id === studentId);
  } else {
    if (user.role !== "student") {
      return NextResponse.json(
        { error: "Choose a student from a class on the teacher page." },
        { status: 400 },
      );
    }
    studentId = user.id;
    const c = getStudentClass(user);
    cls = c ? { id: c.id, name: c.name, chapters: c.chapters } : null;
  }

  const db = getDb();
  const student = db
    .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'student'")
    .get(studentId) as { id: number; name: string } | undefined;
  if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });

  let teacherName: string | null = null;
  if (cls) {
    const row = db
      .prepare(
        `SELECT t.name AS teacherName FROM classes c JOIN users t ON t.id = c.teacher_id WHERE c.id = ?`,
      )
      .get(cls.id) as { teacherName: string } | undefined;
    teacherName = row?.teacherName ?? null;
  }

  const allowed = cls && cls.chapters.length > 0 ? new Set(cls.chapters) : null;
  const allowedChapters = CHAPTERS.filter((c) => !allowed || allowed.has(c.id));
  const progress = getProgress(studentId);
  const done = new Set(progress.completed);
  const xp = progress.xp + progress.challengeXp;
  const lvl = levelFromXp(xp);

  const customRows =
    cls !== null
      ? (db
          .prepare("SELECT id, title, xp, check_json FROM custom_quests WHERE class_id = ? ORDER BY id")
          .all(cls.id) as CustomRow[])
      : [];
  const customDone = customRows
    .filter((r) => done.has(`cq:${r.id}`))
    .map((r) => {
      let check: Check | null = null;
      try {
        check = JSON.parse(r.check_json) as Check;
      } catch {
        check = null;
      }
      return { id: `cq:${r.id}`, title: r.title, xp: r.xp, check };
    });

  const totalQuests = allowedChapters.reduce((sum, c) => sum + c.quests.length, 0);
  const builtinDone = progress.completed.filter((id) => getQuest(id)).length;
  const badges = allowedChapters
    .filter((c) => c.quests.every((q) => done.has(q.id)))
    .map((c) => ({ icon: c.icon, badge: c.badge, chapter: c.id, title: c.title }));

  return NextResponse.json({
    student: { id: student.id, name: student.name },
    className: cls?.name ?? null,
    classChapters: cls?.chapters ?? [],
    teacherName,
    xp,
    level: lvl.level,
    into: lvl.into,
    needed: lvl.needed,
    completedCount: builtinDone,
    customCompleted: customDone,
    totalQuests,
    challenges: progress.challenges.length,
    totalChallenges: CHALLENGE_COUNT,
    challengeNames: CHALLENGES.filter((c) => progress.challenges.includes(c.id)).map((c) => c.title),
    badges,
    badgesTotal: allowedChapters.length,
    streak: progress.streak,
    bestStreak: progress.bestStreak,
    lastActive: progress.lastActive,
    issuedAt: Date.now(),
  });
}
