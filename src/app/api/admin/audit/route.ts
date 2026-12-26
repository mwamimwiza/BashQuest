import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

/** Latest audit log rows (admin only). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  const rows = getDb()
    .prepare(
      `SELECT id, actor_email AS actorEmail, action, detail, ip, created_at AS createdAt
       FROM audit_log ORDER BY id DESC LIMIT 100`,
    )
    .all();
  return NextResponse.json({ entries: rows });
}
