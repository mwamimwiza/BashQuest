import { CommandRecord, ShellState } from "../types";
import { HOME } from "../vfs";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface CmdPattern {
  re: string;
  flags: string;
}

export type Check =
  | { type: "cmd"; re: string; flags: string }
  | { type: "cmdAll"; tests: CmdPattern[] }
  | { type: "history"; re: string; flags: string }
  | { type: "cwd"; path: string }
  | { type: "dir"; path: string }
  | { type: "path"; path: string; absent: true }
  | {
      type: "file";
      path: string;
      includes?: string;
      notIncludes?: string;
      equals?: string;
      equalsTrim?: string;
      absent?: boolean;
    }
  | { type: "all"; checks: Check[] }
  | { type: "any"; checks: Check[] };

export interface Quest {
  id: string;
  chapter: number;
  title: string;
  brief: string;
  hint: string;
  xp: number;
  check: Check;
}

export interface Chapter {
  id: number;
  title: string;
  subtitle: string;
  /** Longer introduction shown on the dashboard and chapter page. */
  explanation: string;
  icon: string;
  badge: string;
  quests: Quest[];
}

/* ------------------------------------------------------------------ */
/* Check builders                                                      */
/* ------------------------------------------------------------------ */

export const cmd = (re: RegExp): Check => ({ type: "cmd", re: re.source, flags: re.flags });
export const cmdAll = (...res: RegExp[]): Check => ({
  type: "cmdAll",
  tests: res.map((r) => ({ re: r.source, flags: r.flags })),
});
export const any = (...checks: Check[]): Check => ({ type: "any", checks });
export const allChecks = (...checks: Check[]): Check => ({ type: "all", checks });
export const cwd = (path: string): Check => ({ type: "cwd", path });
export const dirCheck = (path: string): Check => ({ type: "dir", path });
export const absent = (path: string): Check => ({ type: "path", path, absent: true });
export const file = (
  path: string,
  opts: { includes?: string; notIncludes?: string; equals?: string; equalsTrim?: string; absent?: boolean } = {},
): Check => ({ type: "file", path, ...opts });
/** Matches a single-letter option such as -l, -la or -rl. */
export const flag = (ch: string): RegExp => new RegExp(`(?:^|\\s)-[a-z]*${ch}[a-z]*(?:\\s|$)`);
/** True when any command in the session history matches. */
export const history = (re: RegExp): Check => ({ type: "history", re: re.source, flags: re.flags });

/* ------------------------------------------------------------------ */
/* Chapter builder                                                     */
/* ------------------------------------------------------------------ */

export interface Seed {
  title: string;
  brief: string;
  hint: string;
  xp: number;
  check: Check;
}
export const s = (title: string, brief: string, hint: string, xp: number, check: Check): Seed => ({
  title,
  brief,
  hint,
  xp,
  check,
});

export function chapter(
  id: number,
  title: string,
  subtitle: string,
  icon: string,
  badge: string,
  seeds: Seed[],
): Chapter {
  return {
    id,
    title,
    subtitle,
    explanation: subtitle,
    icon,
    badge,
    quests: seeds.map((seed, i) => ({
      ...seed,
      id: `${id}-${i + 1}`,
      chapter: id,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Chapters and quests                                                 */
/* ------------------------------------------------------------------ */
