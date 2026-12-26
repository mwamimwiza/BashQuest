import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const MAX_SNAPSHOT = 300_000;

function validSnapshot(text: string): boolean {
  try {
    const data = JSON.parse(text) as { v?: unknown; root?: { type?: unknown }; cwd?: unknown };
    return (
      data.v === 1 &&
      !!data.root &&
      data.root.type === "dir" &&
      typeof data.cwd === "string" &&
      data.cwd.startsWith("/")
    );
  } catch {
    return false;
  }
}

/** Load the saved sandbox of the signed-in user. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const row = getDb()
    .prepare("SELECT snapshot, updated_at AS updatedAt FROM sandboxes WHERE user_id = ?")
    .get(user.id) as { snapshot: string; updatedAt: number } | undefined;
  return NextResponse.json({
    snapshot: row?.snapshot ?? null,
    updatedAt: row?.updatedAt ?? 0,
  });
}

/** Save the sandbox of the signed-in user between sessions. */
export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  let body: { snapshot?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const snapshot = typeof body.snapshot === "string" ? body.snapshot : "";
  if (!snapshot || snapshot.length > MAX_SNAPSHOT || !validSnapshot(snapshot)) {
    return NextResponse.json({ error: "Invalid sandbox snapshot." }, { status: 400 });
  }
  getDb()
    .prepare(
      `INSERT INTO sandboxes (user_id, snapshot, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET snapshot = excluded.snapshot, updated_at = excluded.updated_at`,
    )
    .run(user.id, snapshot, Date.now());
  return NextResponse.json({ ok: true });
}

/** Forget the saved sandbox (next visit starts from the fresh fixture). */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  getDb().prepare("DELETE FROM sandboxes WHERE user_id = ?").run(user.id);
  return NextResponse.json({ ok: true });
}
