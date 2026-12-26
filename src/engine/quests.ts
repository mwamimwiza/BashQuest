import type { Chapter, Check, CmdPattern, Quest } from "./quests/helpers";
import { CHAPTERS_1 } from "./quests/chapters-1";
import { CHAPTERS_2 } from "./quests/chapters-2";
import { CHAPTERS_3 } from "./quests/chapters-3";
import { CHAPTERS_4 } from "./quests/chapters-4";
import { HOME } from "./vfs";
import { CommandRecord, ShellState } from "./types";

export type { Chapter, Check, CmdPattern, Quest } from "./quests/helpers";

/* ------------------------------------------------------------------ */
/* Chapters and quests                                                 */
/* ------------------------------------------------------------------ */

const RAW_CHAPTERS: Chapter[] = [
  ...CHAPTERS_1,
  ...CHAPTERS_2,
  ...CHAPTERS_3,
  ...CHAPTERS_4,
];

const CHAPTER_NOTES: Record<number, string> = {
  1: "Every journey starts with orientation. These quests show you where you are with `pwd`, how to look around with `ls`, how to print text with `echo`, and how to ask the shell for help.",
  2: "Now that you know where you are, how do you look around and move to a different room in this digital library? In Linux, you use `cd` to change folders, `..` to step up, `~` to go home, and absolute paths to jump anywhere.",
  3: "Files and folders are the building blocks of Linux. Learn to create them with `touch` and `mkdir`, copy with `cp`, move or rename with `mv`, and remove with `rm`.",
  4: "Reading files is a daily task. Use `cat` to print a whole file, `head` and `tail` for the start and end, and `wc` to count lines, words and bytes.",
  5: "Search text without opening files. `grep` finds lines that match a pattern, counts matches, ignores case, and can search whole folders.",
  6: "When you cannot remember where a file is, let the shell find it. `find` searches by name, type, depth and path pattern.",
  7: "Pipes connect commands. The output of the command on the left becomes the input of the command on the right, so you can build small tools into powerful pipelines.",
  8: "Redirection saves output. Use `>` to overwrite a file, `>>` to append, `2>` to capture errors, and `<` to read input from a file.",
  9: "Order and clean your data. `sort` puts lines in order and `uniq` removes or counts repeated lines, especially after sorting.",
  10: "Text rarely arrives in the shape you need. `cut` selects columns and `tr` translates or deletes characters.",
  11: "Precision matters. `wc` counts lines, words and bytes, while `head` and `tail` pick exact ranges of lines.",
  12: "Logs tell the story of a system. Combine `grep`, `wc`, `sort`, `uniq` and `tail` to answer real questions about log files.",
  13: "Wildcards let one pattern match many files. `*`, `?` and character sets like `[abc]` expand before a command runs.",
  14: "Files that start with a dot are hidden. Use `ls -a` to see them and learn why config files like `.bashrc` are hidden.",
  15: "Paths and quoting control how the shell reads your input. Learn about spaces in names, single and double quotes, variables and relative paths.",
  16: "Every system has a story. Inspect it with `uname`, `whoami`, `date`, `history`, `which` and files under `/etc`.",
  17: "Put everything together. These larger challenges mix `grep`, `sort`, pipes, redirection, `find` and file operations.",
  18: "A normal user cannot change system files or install software. `sudo` runs one command as the `root` administrator, and `apt` installs, updates and removes packages.",
  19: "Disks fill up and memory runs out. Use `df` for disk space, `du` for folder sizes, `free` for memory and `lsblk` for disks and partitions.",
  20: "Every running program is a process with a PID. `ps` and `top` show processes, and `kill` or `pkill` stop them.",
  21: "When the network misbehaves, test it step by step. Check reachability with `ping`, addresses with `ip addr`, routes with `ip route`, DNS with `dig`, and web pages with `curl`.",
  22: "You do not always need a big editor. Use `sed` to replace or delete text and pick lines, and `nano` to add lines to a file in the terminal.",
  23: "Scripts turn a list of commands into a reusable tool. Store values in variables, write a file with a shebang, make it executable with `chmod +x`, and run it with arguments or loops.",
  24: "`awk` treats text as columns. It can print fields, filter rows by a condition, sum values and run code at the end. `tee` saves output while it still shows on screen.",
  25: "The shell reads settings from variables. `env` and `printenv` show them, `export` sets them, `alias` creates shortcuts, and `~/.bashrc` keeps your settings for every new shell.",
  26: "Backups need three things: an archive, compression and proof that the copy is intact. Create and extract archives with `tar`, compress files with `gzip`, and check integrity with `sha256sum`.",
  27: "Servers are often far away and shared by many people. Connect with `ssh`, copy files with `scp`, secure files with `chmod`, create users with `useradd` and `usermod`, and generate keys with `ssh-keygen`.",
  28: "Modern Linux runs code from Git and ships apps in containers. Use `git` to track changes in a repository, and `docker` to pull images and run, list and inspect containers.",
};

export const CHAPTERS: Chapter[] = RAW_CHAPTERS.map((c) => ({
  ...c,
  explanation: CHAPTER_NOTES[c.id] ?? c.subtitle,
}));

/* ------------------------------------------------------------------ */
/* Quest checking                                                      */
/* ------------------------------------------------------------------ */

export interface QuestContext {
  shell: ShellState;
  record: CommandRecord | null;
}

function resolveHome(p: string): string {
  if (p === "~") return HOME;
  if (p.startsWith("~/")) return HOME + p.slice(1);
  return p;
}

function testLine(tests: CmdPattern[], line: string): boolean {
  return tests.every((t) => new RegExp(t.re, t.flags).test(line));
}

export function evaluateCheck(check: Check, ctx: QuestContext): boolean {
  const vfs = ctx.shell.vfs;
  switch (check.type) {
    case "cmd": {
      if (!ctx.record) return false;
      return new RegExp(check.re, check.flags).test(ctx.record.line);
    }
    case "cmdAll": {
      if (!ctx.record) return false;
      return testLine(check.tests, ctx.record.line);
    }
    case "history": {
      const re = new RegExp(check.re, check.flags);
      return ctx.shell.history.some((h) => re.test(h));
    }
    case "cwd":
      return vfs.cwd === resolveHome(check.path);
    case "dir":
      return vfs.isDir(resolveHome(check.path));
    case "path":
      return !vfs.exists(resolveHome(check.path));
    case "file": {
      const abs = resolveHome(check.path);
      const node = vfs.getNode(abs);
      if (check.absent) return node === null;
      if (!node || node.type !== "file") return false;
      const content = node.content;
      if (check.includes !== undefined && !content.includes(check.includes)) return false;
      if (check.notIncludes !== undefined && content.includes(check.notIncludes)) return false;
      if (check.equals !== undefined && content !== check.equals) return false;
      if (check.equalsTrim !== undefined && content.trim() !== check.equalsTrim) return false;
      return true;
    }
    case "all":
      return check.checks.every((c) => evaluateCheck(c, ctx));
    case "any":
      return check.checks.some((c) => evaluateCheck(c, ctx));
  }
}

export function checkQuest(quest: Quest, ctx: QuestContext): boolean {
  try {
    return evaluateCheck(quest.check, ctx);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Derived data                                                        */
/* ------------------------------------------------------------------ */

export const ALL_QUESTS: Quest[] = CHAPTERS.flatMap((c) => c.quests);
export const TOTAL_XP: number = ALL_QUESTS.reduce((sum, q) => sum + q.xp, 0);
export const QUEST_COUNT: number = ALL_QUESTS.length;
export const CHAPTER_COUNT: number = CHAPTERS.length;
export const XP_PER_LEVEL = 250;

export function getQuest(id: string): Quest | undefined {
  return ALL_QUESTS.find((q) => q.id === id);
}

export function getChapter(id: number): Chapter | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp % XP_PER_LEVEL;
  return { level, into, needed: XP_PER_LEVEL };
}

/** Chapters whose quests are all done earn their badge. */
export function badgesFromCompleted(completed: string[]): Chapter[] {
  const done = new Set(completed);
  return CHAPTERS.filter((c) => c.quests.every((q) => done.has(q.id)));
}
