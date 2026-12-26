import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const rows = getDb()
    .prepare(
      "SELECT id, kind, text, read, created_at AS createdAt FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50",
    )
    .all(user.id);
  const unread = (rows as { read: number }[]).filter((r) => !r.read).length;
  return NextResponse.json({ notifications: rows, unread });
}

/** Mark all notifications as read. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  let body: { action?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* optional */
  }
  if (body.action === "read") {
    getDb().prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(user.id);
  }
  return NextResponse.json({ ok: true });
}
