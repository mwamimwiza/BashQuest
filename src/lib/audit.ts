import { getDb } from "./db";

export interface AuditActor {
  id: number;
  email: string;
}

/** Write one audit log row. Never throws. */
export function logAudit(
  action: string,
  detail: string,
  actor?: AuditActor | null,
  req?: Request,
): void {
  try {
    let ip = "";
    if (req) {
      ip =
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        req.headers.get("x-real-ip") ||
        "";
    }
    getDb()
      .prepare(
        "INSERT INTO audit_log (actor_id, actor_email, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        actor?.id ?? null,
        actor?.email ?? "",
        action.slice(0, 60),
        detail.slice(0, 500),
        ip.slice(0, 60),
        Date.now(),
      );
  } catch {
    /* audit must never stop an action */
  }
}
