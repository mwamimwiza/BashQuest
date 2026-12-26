import { NextResponse } from "next/server";
import { getCurrentUser, getStudentClass, getStudentClasses } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getProgress } from "@/lib/progress";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({
      user: null,
      progress: null,
      classroom: null,
      classrooms: [],
      customQuests: [],
    });
  }
  const classroom = getStudentClass(user);
  const classrooms = user.role === "student" ? getStudentClasses(user.id) : [];
  let customQuests: {
    id: string;
    title: string;
    brief: string;
    hint: string;
    xp: number;
    check: unknown;
  }[] = [];
  if (classroom) {
    const rows = getDb()
      .prepare(
        `SELECT id, title, brief, hint, xp, check_json FROM custom_quests
         WHERE class_id = ? ORDER BY id`,
      )
      .all(classroom.id) as {
      id: number;
      title: string;
      brief: string;
      hint: string;
      xp: number;
      check_json: string;
    }[];
    customQuests = rows.flatMap((r) => {
      try {
        return [
          {
            id: `cq:${r.id}`,
            title: r.title,
            brief: r.brief,
            hint: r.hint,
            xp: r.xp,
            check: JSON.parse(r.check_json),
          },
        ];
      } catch {
        return [];
      }
    });
  }
  return NextResponse.json({
    user,
    progress: getProgress(user.id),
    classroom,
    classrooms,
    customQuests,
  });
}
