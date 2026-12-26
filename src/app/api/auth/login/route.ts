import { NextRequest, NextResponse } from "next/server";
import { createSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const row = getDb()
    .prepare("SELECT id, email, name, password_hash FROM users WHERE email = ?")
    .get(email) as { id: number; email: string; name: string; password_hash: string } | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
  }

  const { token, expiresAt } = createSession(row.id);
  const secure =
    req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
  await setSessionCookie(token, expiresAt, secure);

  return NextResponse.json({ user: { id: row.id, email: row.email, name: row.name } });
}
