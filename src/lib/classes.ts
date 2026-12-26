import { getDb } from "./db";

export interface ClassRow {
  id: number;
  name: string;
  code: string;
  teacher_id: number;
  chapters: string;
  created_at: number;
  teacherName: string;
  teacherEmail: string;
}

export function loadClassRow(id: number): ClassRow | undefined {
  return getDb()
    .prepare(
      `SELECT c.id, c.name, c.code, c.teacher_id, c.chapters, c.created_at,
              t.name AS teacherName, t.email AS teacherEmail
       FROM classes c JOIN users t ON t.id = c.teacher_id WHERE c.id = ?`,
    )
    .get(id) as ClassRow | undefined;
}

export function parseChapters(json: string): number[] {
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) return parsed.filter((n) => typeof n === "number");
  } catch {
    /* ignore */
  }
  return [];
}

export function classMembers(classId: number): { id: number; name: string }[] {
  return getDb()
    .prepare(
      `SELECT u.id, u.name FROM class_members m JOIN users u ON u.id = m.user_id
       WHERE m.class_id = ? ORDER BY u.name`,
    )
    .all(classId) as { id: number; name: string }[];
}

export function isClassMember(userId: number, classId: number): boolean {
  return !!getDb()
    .prepare("SELECT 1 FROM class_members WHERE user_id = ? AND class_id = ?")
    .get(userId, classId);
}

export function listCoTeachers(classId: number): { id: number; name: string; email: string }[] {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.email FROM class_teachers ct JOIN users u ON u.id = ct.user_id
       WHERE ct.class_id = ? ORDER BY u.name`,
    )
    .all(classId) as { id: number; name: string; email: string }[];
}

/** True when the teacher (or admin) may see or manage a student in one of their classes. */
export function canAccessStudent(
  user: { id: number; role: string },
  studentId: number,
): boolean {
  if (user.role === "admin") return true;
  if (user.role !== "teacher") return false;
  const row = getDb()
    .prepare(
      `SELECT 1 FROM class_members m JOIN classes c ON c.id = m.class_id
       WHERE m.user_id = ?
         AND (c.teacher_id = ? OR EXISTS (
           SELECT 1 FROM class_teachers ct WHERE ct.class_id = c.id AND ct.user_id = ?))
       LIMIT 1`,
    )
    .get(studentId, user.id, user.id);
  return !!row;
}

/** The class a teacher shares with a student (used for sheets and feedback). */
export function sharedClass(
  teacherId: number,
  studentId: number,
  isAdmin = false,
): { id: number; name: string; chapters: number[] } | null {
  const db = getDb();
  const row = isAdmin
    ? (db
        .prepare(
          `SELECT c.id, c.name, c.chapters FROM class_members m JOIN classes c ON c.id = m.class_id
           WHERE m.user_id = ? ORDER BY c.id LIMIT 1`,
        )
        .get(studentId) as { id: number; name: string; chapters: string } | undefined)
    : (db
        .prepare(
          `SELECT c.id, c.name, c.chapters FROM class_members m JOIN classes c ON c.id = m.class_id
           WHERE m.user_id = ?
             AND (c.teacher_id = ? OR EXISTS (
               SELECT 1 FROM class_teachers ct WHERE ct.class_id = c.id AND ct.user_id = ?))
           ORDER BY c.id LIMIT 1`,
        )
        .get(studentId, teacherId, teacherId) as
        | { id: number; name: string; chapters: string }
        | undefined);
  return row ? { id: row.id, name: row.name, chapters: parseChapters(row.chapters) } : null;
}
