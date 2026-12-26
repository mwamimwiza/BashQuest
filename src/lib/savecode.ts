import { getQuest } from "@/engine";
import { firstIncomplete, sanitizeCompleted, type SavedProgress } from "./player";

const PREFIX = "BASHQUEST1:";

/**
 * Turn progress into a save code that can be copied to another device.
 * Format: BASHQUEST1:<base64url JSON>
 */
export function encodeSaveCode(completed: string[], activeQuest: string | null): string {
  const clean = sanitizeCompleted(completed);
  const active =
    activeQuest && getQuest(activeQuest) ? activeQuest : firstIncomplete(clean);
  const payload = JSON.stringify({ v: 1, completed: clean, activeQuest: active });
  const base64 = btoa(payload).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return PREFIX + base64;
}

/**
 * Read a save code (or raw JSON) and return clean progress, or null when the
 * text is not a valid save code.
 */
export function decodeSaveCode(input: string): SavedProgress | null {
  const text = input.replace(/\s+/g, "");
  if (!text) return null;

  let json = "";
  try {
    if (text.startsWith("{")) {
      json = text;
    } else {
      let body = text;
      if (/^BASHQUEST\d*:/i.test(body)) {
        body = body.slice(body.indexOf(":") + 1);
      }
      const base64 = body.replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
      json = atob(padded);
    }
  } catch {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const data = parsed as { completed?: unknown; activeQuest?: unknown };
  if (!Array.isArray(data.completed)) return null;
  const completed = sanitizeCompleted(data.completed);
  // A code with only unknown quest ids is not a real save.
  if (data.completed.length > 0 && completed.length === 0) return null;
  const activeQuest =
    typeof data.activeQuest === "string" && getQuest(data.activeQuest)
      ? data.activeQuest
      : firstIncomplete(completed);
  return { completed, activeQuest };
}
