import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

/** List teacher accounts so an owner can pick a co-teacher or a new owner. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const rows = getDb()
    .prepare("SELECT id, name, email FROM users WHERE role = 'teacher' ORDER BY lower(name), email")
    .all();
  return NextResponse.json({ teachers: rows });
}
