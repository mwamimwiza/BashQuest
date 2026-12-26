import { NextRequest, NextResponse } from "next/server";
import {
  canManageClass,
  getCurrentUser,
  isClassOwner,
} from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { CHAPTERS } from "@/engine";
import { getProgress } from "@/lib/progress";
import { logAudit } from "@/lib/audit";
import { listCoTeachers, loadClassRow, parseChapters } from "@/lib/classes";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Missing class id." }, { status: 400 });
  const cls = loadClassRow(id);
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!canManageClass(user, cls)) return NextResponse.json({ error: "Not your class." }, { status: 403 });

  const db = getDb();
  const members = db
    .prepare(
      `SELECT u.id, u.name, m.joined_at AS joinedAt
       FROM class_members m JOIN users u ON u.id = m.user_id
       WHERE m.class_id = ? ORDER BY u.name`,
    )
    .all(cls.id) as { id: number; name: string; joinedAt: number }[];
  const assignmentCount = (
    db.prepare("SELECT COUNT(*) AS n FROM assignments WHERE class_id = ?").get(cls.id) as {
      n: number;
    }
  ).n;

  const students = members.map((m) => {
    const p = getProgress(m.id);
    const done = (
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM assignment_done d JOIN assignments a ON a.id = d.assignment_id
           WHERE a.class_id = ? AND d.user_id = ?`,
        )
        .get(cls.id, m.id) as { n: number }
    ).n;
    return {
      id: m.id,
      name: m.name,
      joinedAt: m.joinedAt,
      xp: p.xp + p.challengeXp,
      completed: p.completed,
      challenges: p.challenges,
      streak: p.streak,
      bestStreak: p.bestStreak,
      lastActive: p.lastActive,
      assignmentsDone: done,
    };
  });

  return NextResponse.json({
    class: {
      id: cls.id,
      name: cls.name,
      code: cls.code,
      chapters: parseChapters(cls.chapters),
      teacherName: cls.teacherName,
      teacherEmail: cls.teacherEmail,
      teacherId: cls.teacher_id,
      isOwner: isClassOwner(user, cls),
      createdAt: cls.created_at,
    },
    coTeachers: listCoTeachers(cls.id),
    assignmentCount,
    students,
  });
}

export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: { id?: unknown; name?: unknown; chapters?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const cls = loadClassRow(Number(body.id));
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!canManageClass(user, cls)) return NextResponse.json({ error: "Not your class." }, { status: 403 });

  const name =
    typeof body.name === "string" && body.name.trim().length >= 2
      ? body.name.trim().slice(0, 60)
      : cls.name;
  const chapters = Array.isArray(body.chapters)
    ? [...new Set(body.chapters.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 28))].sort(
        (a, b) => a - b,
      )
    : parseChapters(cls.chapters);
  if (chapters.length === 0) {
    return NextResponse.json({ error: "Select at least one chapter." }, { status: 400 });
  }
  const db = getDb();
  db.prepare("UPDATE classes SET name = ?, chapters = ? WHERE id = ?").run(
    name,
    JSON.stringify(chapters),
    cls.id,
  );

  // Tell every student in the class what the teacher changed.
  const oldChapters = parseChapters(cls.chapters);
  const titleOf = (chapterId: number) => {
    const ch = CHAPTERS.find((c) => c.id === chapterId);
    return ch ? `${ch.id}. ${ch.title}` : String(chapterId);
  };
  const added = chapters.filter((chapterId) => !oldChapters.includes(chapterId));
  const removed = oldChapters.filter((chapterId) => !chapters.includes(chapterId));
  const parts: string[] = [];
  if (name !== cls.name) {
    parts.push(`The class name changed from "${cls.name}" to "${name}".`);
  }
  if (added.length > 0) {
    parts.push(`Chapters added: ${added.map(titleOf).join(", ")}.`);
  }
  if (removed.length > 0) {
    parts.push(`Chapters removed: ${removed.map(titleOf).join(", ")}.`);
  }
  if (parts.length > 0) {
    const members = db
      .prepare("SELECT user_id FROM class_members WHERE class_id = ?")
      .all(cls.id) as { user_id: number }[];
    const text = `Your teacher updated class "${name}". ${parts.join(" ")}`;
    for (const m of members) addNotification(m.user_id, "class", text);
    logAudit("class.update", `class=${name} (${cls.code}) by ${user.email}`, user, req);
  }

  return NextResponse.json({ ok: true, name, chapters });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const id = Number(req.nextUrl.searchParams.get("id"));
  const cls = loadClassRow(id);
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!isClassOwner(user, cls)) {
    return NextResponse.json(
      { error: "Only the class owner or an admin can delete a class." },
      { status: 403 },
    );
  }
  getDb().prepare("DELETE FROM classes WHERE id = ?").run(cls.id);
  logAudit("class.delete", `class=${cls.name} (${cls.code})`, user, req);
  return NextResponse.json({ ok: true });
}
