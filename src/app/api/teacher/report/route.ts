import { NextRequest, NextResponse } from "next/server";
import { CHAPTERS } from "@/engine";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getProgress } from "@/lib/progress";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV report for one class: one row per student. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const id = Number(req.nextUrl.searchParams.get("classId"));
  const db = getDb();
  const cls = db
    .prepare(
      `SELECT c.id, c.name, c.code, c.chapters, c.teacher_id
       FROM classes c WHERE c.id = ?`,
    )
    .get(id) as
    | { id: number; name: string; code: string; chapters: string; teacher_id: number }
    | undefined;
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (user.role === "teacher" && cls.teacher_id !== user.id) {
    return NextResponse.json({ error: "Not your class." }, { status: 403 });
  }

  const allowedChapters = new Set<number>(JSON.parse(cls.chapters || "[]") as number[]);
  const members = db
    .prepare(
      `SELECT u.id, u.name FROM class_members m JOIN users u ON u.id = m.user_id
       WHERE m.class_id = ? ORDER BY u.name`,
    )
    .all(cls.id) as { id: number; name: string }[];

  const lines: string[] = [
    `Class,${csvCell(cls.name)},Code,${csvCell(cls.code)}`,
    "",
    "Student,XP,Quests done,Challenges done,Badges,Streak,Best streak,Last active",
  ];

  for (const m of members) {
    const p = getProgress(m.id);
    const done = new Set(p.completed);
    const badges = CHAPTERS.filter(
      (c) => allowedChapters.has(c.id) && c.quests.every((q) => done.has(q.id)),
    ).length;
    lines.push(
      [
        csvCell(m.name),
        p.xp + p.challengeXp,
        p.completed.length,
        p.challenges.length,
        badges,
        p.streak,
        p.bestStreak,
        p.lastActive ? new Date(p.lastActive).toISOString().slice(0, 16).replace("T", " ") : "",
      ].join(","),
    );
  }

  const safeName = cls.name.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase() || "class";
  return new NextResponse(lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bashquest-report-${safeName}.csv"`,
    },
  });
}
