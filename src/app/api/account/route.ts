import { NextRequest, NextResponse } from "next/server";
import {
  clearSession,
  getCurrentUser,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

/** Update name and/or password for the signed-in user. */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: { name?: unknown; currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const db = getDb();
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
    | { password_hash: string }
    | undefined;
  if (!row) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 40);
    if (name.length < 2) {
      return NextResponse.json({ error: "Name must have at least 2 letters." }, { status: 400 });
    }
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, user.id);
  }

  if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
    const newPassword = body.newPassword;
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 },
      );
    }
    if (row.password_hash) {
      const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
      if (!verifyPassword(current, row.password_hash)) {
        return NextResponse.json({ error: "Current password is wrong." }, { status: 401 });
      }
    }
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashPassword(newPassword),
      user.id,
    );
    db.prepare(
      "UPDATE reset_requests SET temp_password = NULL WHERE user_id = ? AND temp_password IS NOT NULL",
    ).run(user.id);
  }

  const fresh = db.prepare("SELECT id, email, name, role FROM users WHERE id = ?").get(user.id);
  return NextResponse.json({ user: fresh });
}

/** Delete the signed-in account. Admin accounts cannot delete themselves. */
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (user.role === "admin") {
    return NextResponse.json(
      { error: "Admin accounts cannot be deleted from here." },
      { status: 400 },
    );
  }
  let body: { password?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* optional body */
  }
  const db = getDb();
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
    | { password_hash: string }
    | undefined;
  if (row?.password_hash) {
    const password = typeof body.password === "string" ? body.password : "";
    if (!verifyPassword(password, row.password_hash)) {
      return NextResponse.json({ error: "Password is wrong." }, { status: 401 });
    }
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  await clearSession();
  return NextResponse.json({ ok: true });
}
