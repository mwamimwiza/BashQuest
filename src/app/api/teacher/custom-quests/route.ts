import { NextRequest, NextResponse } from "next/server";
import { canManageClass, getCurrentUser } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { classMembers, loadClassRow } from "@/lib/classes";
import { validateCustomCheck } from "@/lib/customQuests";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const classId = Number(req.nextUrl.searchParams.get("classId"));
  const cls = loadClassRow(classId);
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!canManageClass(user, cls)) {
    return NextResponse.json({ error: "Not your class." }, { status: 403 });
  }
  const rows = getDb()
    .prepare(
      `SELECT id, title, brief, hint, xp, check_json, created_at AS createdAt
       FROM custom_quests WHERE class_id = ? ORDER BY id`,
    )
    .all(cls.id) as {
    id: number;
    title: string;
    brief: string;
    hint: string;
    xp: number;
    check_json: string;
    createdAt: number;
  }[];
  return NextResponse.json({
    quests: rows.flatMap((r) => {
      try {
        return [{ id: `cq:${r.id}`, dbId: r.id, title: r.title, brief: r.brief, hint: r.hint, xp: r.xp, check: JSON.parse(r.check_json), createdAt: r.createdAt }];
      } catch {
        return [];
      }
    }),
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: {
    classId?: unknown;
    title?: unknown;
    brief?: unknown;
    hint?: unknown;
    xp?: unknown;
    check?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const cls = loadClassRow(Number(body.classId));
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!canManageClass(user, cls)) {
    return NextResponse.json({ error: "Not your class." }, { status: 403 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
  const brief = typeof body.brief === "string" ? body.brief.trim().slice(0, 300) : "";
  const hint = typeof body.hint === "string" ? body.hint.trim().slice(0, 300) : "";
  const xp = Number(body.xp);
  if (title.length < 2) {
    return NextResponse.json({ error: "Enter a quest title (at least 2 letters)." }, { status: 400 });
  }
  if (brief.length < 2) {
    return NextResponse.json({ error: "Enter the task text for students." }, { status: 400 });
  }
  if (!Number.isInteger(xp) || xp < 5 || xp > 500) {
    return NextResponse.json({ error: "XP must be a whole number from 5 to 500." }, { status: 400 });
  }
  const check = validateCustomCheck(body.check);
  if (!check) {
    return NextResponse.json(
      { error: "The check is not valid. Check the type, path or pattern." },
      { status: 400 },
    );
  }
  const db = getDb();
  const info = db
    .prepare(
      "INSERT INTO custom_quests (class_id, teacher_id, title, brief, hint, xp, check_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(cls.id, user.id, title, brief, hint, xp, JSON.stringify(check), Date.now());
  const dbId = Number(info.lastInsertRowid);
  for (const m of classMembers(cls.id)) {
    addNotification(m.id, "quest", `New class quest in "${cls.name}": "${title}" (+${xp} XP).`);
  }
  logAudit("custom-quest.create", `class=${cls.name} quest=${title} xp=${xp}`, user, req);
  return NextResponse.json(
    {
      quest: {
        id: `cq:${dbId}`,
        dbId,
        title,
        brief,
        hint,
        xp,
        check,
        createdAt: Date.now(),
      },
    },
    { status: 201 },
  );
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Missing quest id." }, { status: 400 });
  }
  const db = getDb();
  const row = db
    .prepare("SELECT id, class_id, title FROM custom_quests WHERE id = ?")
    .get(id) as { id: number; class_id: number; title: string } | undefined;
  if (!row) return NextResponse.json({ error: "Quest not found." }, { status: 404 });
  const cls = loadClassRow(row.class_id);
  if (!cls || !canManageClass(user, cls)) {
    return NextResponse.json({ error: "Not your class." }, { status: 403 });
  }
  db.prepare("DELETE FROM custom_quests WHERE id = ?").run(id);
  logAudit("custom-quest.delete", `class=${cls.name} quest=${row.title}`, user, req);
  return NextResponse.json({ ok: true });
}
