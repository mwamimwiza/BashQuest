import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createBackupNow, listBackups, restoreBackup } from "@/lib/db";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  return NextResponse.json({ backups: listBackups() });
}

/** Create a backup now, or restore one backup file. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  let body: { action?: unknown; file?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (body.action === "create") {
    const file = createBackupNow();
    if (!file) return NextResponse.json({ error: "Backup failed." }, { status: 500 });
    logAudit("backup.create", file, user, req);
    return NextResponse.json({ ok: true, file, backups: listBackups() });
  }
  if (body.action === "restore") {
    if (typeof body.file !== "string") {
      return NextResponse.json({ error: "Choose a backup file." }, { status: 400 });
    }
    const ok = restoreBackup(body.file);
    if (!ok) return NextResponse.json({ error: "Restore failed." }, { status: 500 });
    logAudit("backup.restore", body.file, user, req);
    return NextResponse.json({
      ok: true,
      message: "Backup restored. Sign in again if your session ended.",
    });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
