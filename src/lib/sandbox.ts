import type { DirNode, ShellState, VfsNode } from "@/engine";

function isNode(value: unknown, depth: number): value is VfsNode {
  if (!value || typeof value !== "object" || depth > 40) return false;
  const node = value as { type?: unknown; content?: unknown; children?: unknown };
  if (node.type === "file") return typeof node.content === "string";
  if (node.type === "dir") {
    if (!node.children || typeof node.children !== "object") return false;
    return Object.values(node.children as Record<string, unknown>).every((child) =>
      isNode(child, depth + 1),
    );
  }
  return false;
}

/** Save the visible filesystem and current directory of a shell session as JSON. */
export function snapshotSandbox(shell: ShellState): string {
  return JSON.stringify({ v: 1, root: shell.vfs.root, cwd: shell.vfs.cwd });
}

/** Restore a snapshot into a shell. Returns false when the snapshot is not valid. */
export function restoreSandbox(shell: ShellState, snapshot: string): boolean {
  try {
    const data = JSON.parse(snapshot) as { root?: unknown; cwd?: unknown };
    if (!isNode(data.root, 0) || data.root.type !== "dir") return false;
    if (typeof data.cwd !== "string" || !data.cwd.startsWith("/")) return false;
    shell.vfs.root = data.root as DirNode;
    shell.vfs.cwd = shell.vfs.normalize(data.cwd);
    shell.env.PWD = shell.vfs.cwd;
    return true;
  } catch {
    return false;
  }
}
