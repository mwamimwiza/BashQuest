import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getCurrentUser } from "@/lib/auth";
import { BACKUP_DIR } from "@/lib/db";

/** Download one backup file (admin only). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  const file = req.nextUrl.searchParams.get("file") || "";
  if (!/^[a-zA-Z0-9._-]+\.db$/.test(file)) {
    return NextResponse.json({ error: "Invalid file name." }, { status: 400 });
  }
  const full = path.join(BACKUP_DIR, file);
  if (!fs.existsSync(full)) {
    return NextResponse.json({ error: "Backup not found." }, { status: 404 });
  }
  const data = fs.readFileSync(full);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${file}"`,
    },
  });
}
