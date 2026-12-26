import type { Check } from "@/engine";

const CHECK_TYPES = new Set(["cmd", "cmdAll", "history", "cwd", "dir", "path", "file", "all", "any"]);

function validRegex(re: unknown, flags: unknown): string | null {
  if (typeof re !== "string" || re.length === 0 || re.length > 200) return null;
  const f = typeof flags === "string" ? flags.replace(/[^imsu]/g, "") : "";
  try {
    new RegExp(re, f);
  } catch {
    return null;
  }
  return re;
}

function cleanCheck(input: unknown, depth: number): Check | null {
  if (depth > 4 || !input || typeof input !== "object") return null;
  const c = input as Record<string, unknown>;
  if (typeof c.type !== "string" || !CHECK_TYPES.has(c.type)) return null;
  const text = (v: unknown, max = 200) =>
    typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
  const path = (v: unknown) => {
    const p = text(v, 120);
    return p && p.startsWith("/") ? p : null;
  };
  switch (c.type) {
    case "cmd":
    case "history": {
      const re = validRegex(c.re, c.flags);
      if (re === null) return null;
      return { type: c.type, re, flags: typeof c.flags === "string" ? c.flags.replace(/[^imsu]/g, "") : "" };
    }
    case "cmdAll": {
      if (!Array.isArray(c.tests) || c.tests.length === 0 || c.tests.length > 6) return null;
      const tests: { re: string; flags: string }[] = [];
      for (const t of c.tests) {
        if (!t || typeof t !== "object") return null;
        const tt = t as Record<string, unknown>;
        const re = validRegex(tt.re, tt.flags);
        if (re === null) return null;
        tests.push({ re, flags: typeof tt.flags === "string" ? tt.flags.replace(/[^imsu]/g, "") : "" });
      }
      return { type: "cmdAll", tests };
    }
    case "cwd":
    case "dir": {
      const p = path(c.path);
      return p ? { type: c.type, path: p } : null;
    }
    case "path": {
      const p = path(c.path);
      return p ? { type: "path", path: p, absent: true } : null;
    }
    case "file": {
      const p = path(c.path);
      if (!p) return null;
      const out: Extract<Check, { type: "file" }> = { type: "file", path: p };
      if (typeof c.includes === "string" && c.includes.length <= 200) out.includes = c.includes;
      if (typeof c.notIncludes === "string" && c.notIncludes.length <= 200) out.notIncludes = c.notIncludes;
      if (typeof c.equals === "string" && c.equals.length <= 500) out.equals = c.equals;
      if (typeof c.equalsTrim === "string" && c.equalsTrim.length <= 500) out.equalsTrim = c.equalsTrim;
      if (c.absent === true) out.absent = true;
      return out;
    }
    case "all":
    case "any": {
      if (!Array.isArray(c.checks) || c.checks.length === 0 || c.checks.length > 6) return null;
      const checks: Check[] = [];
      for (const child of c.checks) {
        const cleaned = cleanCheck(child, depth + 1);
        if (!cleaned) return null;
        checks.push(cleaned);
      }
      return { type: c.type, checks };
    }
    default:
      return null;
  }
}

/** Validate a teacher-made check and return a clean copy, or null when invalid. */
export function validateCustomCheck(input: unknown): Check | null {
  return cleanCheck(input, 0);
}
