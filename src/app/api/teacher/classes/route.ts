import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function makeCode(db: ReturnType<typeof getDb>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const exists = db.prepare("SELECT 1 FROM classes WHERE code = ?").get(code);
    if (!exists) return code;
  }
  return `C${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.code, c.chapters, c.created_at AS createdAt,
              t.name AS teacherName,
              (SELECT COUNT(*) FROM class_members m WHERE m.class_id = c.id) AS studentCount
       FROM classes c JOIN users t ON t.id = c.teacher_id
       ${user.role === "teacher" ? "WHERE c.teacher_id = ?" : ""}
       ORDER BY c.id DESC`,
    )
    .all(...(user.role === "teacher" ? [user.id] : [])) as {
    id: number;
    name: string;
    code: string;
    chapters: string;
    createdAt: number;
    teacherName: string;
    studentCount: number;
  }[];
  return NextResponse.json({
    classes: rows.map((r) => ({
      ...r,
      chapters: JSON.parse(r.chapters || "[]") as number[],
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: { name?: unknown; chapters?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (name.length < 2) {
    return NextResponse.json({ error: "Class name must have at least 2 letters." }, { status: 400 });
  }
  const chapters = Array.isArray(body.chapters)
    ? [...new Set(body.chapters.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 28))].sort(
        (a, b) => a - b,
      )
    : [];
  if (chapters.length === 0) {
    return NextResponse.json({ error: "Select at least one chapter." }, { status: 400 });
  }
  const db = getDb();
  const code = makeCode(db);
  const info = db
    .prepare("INSERT INTO classes (name, code, teacher_id, chapters, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(name, code, user.id, JSON.stringify(chapters), Date.now());
  return NextResponse.json(
    { class: { id: Number(info.lastInsertRowid), name, code, chapters, studentCount: 0 } },
    { status: 201 },
  );
}
