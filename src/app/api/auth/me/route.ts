import { NextResponse } from "next/server";
import { getCurrentUser, getStudentClass } from "@/lib/auth";
import { getProgress } from "@/lib/progress";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, progress: null, classroom: null });
  }
  return NextResponse.json({
    user,
    progress: getProgress(user.id),
    classroom: getStudentClass(user),
  });
}
