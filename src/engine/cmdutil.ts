import { CommandContext } from "./types";
import { VFS } from "./vfs";
import { globToRegExp } from "./parser";

export interface CommandDef {
  desc: string;
  usage: string;
  run: (ctx: CommandContext) => number;
}

export function toLines(content: string): string[] {
  if (content === "") return [];
  const lines = content.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

export function emitLines(io: CommandContext["io"], lines: string[]): void {
  if (lines.length === 0) return;
  io.out(lines.join("\n") + "\n");
}

/** Read from files, or fall back to stdin when no files were given. */
export function inputs(
  ctx: CommandContext,
  files: string[],
): { name: string; content: string }[] {
  if (files.length === 0) return [{ name: "", content: ctx.io.stdin }];
  const vfs = ctx.shell.vfs;
  const labels = files.flatMap((label) => expandGlobs(vfs, label));
  return labels.map((label) => {
    const p = vfs.normalize(label);
    return { name: label, content: vfs.readFile(p, label) };
  });
}

export function isFlag(arg: string): boolean {
  return arg.length > 1 && arg.startsWith("-") && arg !== "-";
}

/**
 * Expand a shell glob such as "Documents/*.txt" against the VFS.
 * Returns the original label when nothing matches, so callers report a normal
 * "No such file or directory" error.
 */
export function expandGlobs(vfs: VFS, label: string): string[] {
  if (!/[*?[]/.test(label)) return [label];
  const abs = vfs.normalize(label);
  const idx = abs.lastIndexOf("/");
  const dirPath = idx <= 0 ? "/" : abs.slice(0, idx);
  const base = abs.slice(idx + 1);
  const node = vfs.getNode(dirPath);
  if (!node || node.type !== "dir") return [label];
  const re = globToRegExp(base);
  const names = Object.keys(node.children)
    .filter((n) => !n.startsWith(".") && re.test(n))
    .sort();
  if (names.length === 0) return [label];
  const slash = label.lastIndexOf("/");
  const dirLabel = slash === -1 ? "" : label.slice(0, slash + 1);
  return names.map((n) => dirLabel + n);
}

/** Convert a byte count to a short human-readable string such as "12K". */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  const units = ["K", "M", "G", "T"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)}${units[unit]}`;
}
