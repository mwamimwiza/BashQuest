import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  const rows = getDb()
    .prepare(
      `SELECT u.id, u.name, u.email, u.created_at AS createdAt,
              (SELECT COUNT(*) FROM classes c WHERE c.teacher_id = u.id) AS classCount
       FROM users u WHERE u.role = 'teacher' ORDER BY u.id DESC`,
    )
    .all();
  return NextResponse.json({ teachers: rows });
}

/** Admin creates a teacher account. No public teacher sign-up exists. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const name = (typeof body.name === "string" ? body.name.trim() : "").slice(0, 40) || email.split("@")[0];
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }
  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }
  const info = db
    .prepare("INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'teacher', ?)")
    .run(email, name || "Teacher", hashPassword(password), Date.now());
  const id = Number(info.lastInsertRowid);
  addNotification(id, "info", "Welcome to BashQuest. Create your first class from the Teacher page.");
  return NextResponse.json({ teacher: { id, name, email, role: "teacher", classCount: 0 } }, { status: 201 });
}
