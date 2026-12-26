import { DirNode, FileNode, ShellError, VfsNode } from "./types";

export const HOME = "/home/quest";
export const USER = "quest";
export const HOST = "bashquest";

function dir(children: Record<string, VfsNode> = {}): DirNode {
  return { type: "dir", children };
}

function file(content: string): FileNode {
  return { type: "file", content };
}

export interface VfsEntry {
  name: string;
  path: string;
  type: "file" | "dir";
  size: number;
}

/** An in-memory POSIX-like filesystem. Each instance is one sandbox. */
export class VFS {
  root: DirNode;
  cwd: string;

  constructor(root: DirNode, cwd: string = HOME) {
    this.root = root;
    this.cwd = cwd;
  }

  /** Turn any user path (relative, ~, ., ..) into a clean absolute path. */
  normalize(input: string): string {
    let p = input.trim();
    if (p === "") p = ".";
    if (p === "~") p = HOME;
    else if (p.startsWith("~/")) p = HOME + p.slice(1);
    else if (p.startsWith("~")) p = "/home/" + p.slice(1);
    if (!p.startsWith("/")) p = this.cwd + "/" + p;

    const stack: string[] = [];
    for (const part of p.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === "..") stack.pop();
      else stack.push(part);
    }
    return "/" + stack.join("/");
  }

  getNode(absPath: string): VfsNode | null {
    if (absPath === "/") return this.root;
    const parts = absPath.split("/").filter(Boolean);
    let node: VfsNode = this.root;
    for (const part of parts) {
      if (node.type !== "dir") return null;
      const next: VfsNode | undefined = node.children[part];
      if (!next) return null;
      node = next;
    }
    return node;
  }

  exists(absPath: string): boolean {
    return this.getNode(absPath) !== null;
  }

  isDir(absPath: string): boolean {
    return this.getNode(absPath)?.type === "dir";
  }

  isFile(absPath: string): boolean {
    return this.getNode(absPath)?.type === "file";
  }

  /** Return the parent directory node and base name for a path. */
  private splitParent(absPath: string): { parent: DirNode; base: string } {
    if (absPath === "/") throw new ShellError("cannot modify the root directory");
    const idx = absPath.lastIndexOf("/");
    const parentPath = idx === 0 ? "/" : absPath.slice(0, idx);
    const base = absPath.slice(idx + 1);
    const parent = this.getNode(parentPath);
    if (!parent) {
      throw new ShellError(`cannot access '${parentPath}': No such file or directory`);
    }
    if (parent.type !== "dir") {
      throw new ShellError(`'${parentPath}' is not a directory`);
    }
    return { parent, base };
  }

  getDir(absPath: string, label?: string): DirNode {
    const node = this.getNode(absPath);
    if (!node) {
      throw new ShellError(`cannot access '${label ?? absPath}': No such file or directory`);
    }
    if (node.type !== "dir") {
      throw new ShellError(`'${label ?? absPath}': Not a directory`);
    }
    return node;
  }

  readFile(absPath: string, label?: string): string {
    const node = this.getNode(absPath);
    if (!node) {
      throw new ShellError(`'${label ?? absPath}': No such file or directory`);
    }
    if (node.type === "dir") {
      throw new ShellError(`'${label ?? absPath}': Is a directory`);
    }
    return node.content;
  }

  writeFile(absPath: string, content: string, append = false): void {
    const existing = this.getNode(absPath);
    if (existing) {
      if (existing.type === "dir") {
        throw new ShellError(`'${absPath}': Is a directory`);
      }
      existing.content = append ? existing.content + content : content;
      return;
    }
    const { parent, base } = this.splitParent(absPath);
    if (parent.children[base]?.type === "dir") {
      throw new ShellError(`'${absPath}': Is a directory`);
    }
    parent.children[base] = file(content);
  }

  mkdir(absPath: string, recursive = false, label?: string): void {
    if (this.exists(absPath)) {
      if (this.isDir(absPath) && recursive) return;
      throw new ShellError(`cannot create directory '${label ?? absPath}': File exists`);
    }
    if (recursive) {
      const parts = absPath.split("/").filter(Boolean);
      let node: DirNode = this.root;
      let walked = "";
      for (const part of parts) {
        walked += "/" + part;
        const next = node.children[part];
        if (!next) {
          const created = dir();
          node.children[part] = created;
          node = created;
        } else if (next.type === "dir") {
          node = next;
        } else {
          throw new ShellError(`cannot create directory '${label ?? absPath}': Not a directory`);
        }
      }
      return;
    }
    const { parent, base } = this.splitParent(absPath);
    parent.children[base] = dir();
  }

  touch(absPath: string): void {
    const existing = this.getNode(absPath);
    if (existing) {
      if (existing.type === "dir") {
        throw new ShellError(`cannot touch '${absPath}': Is a directory`);
      }
      return;
    }
    this.writeFile(absPath, "");
  }

  rm(absPath: string, recursive = false): void {
    if (absPath === "/" || absPath === HOME) {
      throw new ShellError(`rm: refusing to remove '${absPath}'`);
    }
    const node = this.getNode(absPath);
    if (!node) {
      throw new ShellError(`rm: cannot remove '${absPath}': No such file or directory`);
    }
    if (node.type === "dir" && !recursive) {
      throw new ShellError(`rm: cannot remove '${absPath}': Is a directory`);
    }
    const { parent, base } = this.splitParent(absPath);
    delete parent.children[base];
  }

  private cloneNode(node: VfsNode): VfsNode {
    if (node.type === "file") return file(node.content);
    const copy: DirNode = dir();
    for (const [name, child] of Object.entries(node.children)) {
      copy.children[name] = this.cloneNode(child);
    }
    return copy;
  }

  cp(src: string, dest: string, recursive = false): void {
    const srcNode = this.getNode(src);
    if (!srcNode) {
      throw new ShellError(`cp: cannot stat '${src}': No such file or directory`);
    }
    if (srcNode.type === "dir" && !recursive) {
      throw new ShellError(`cp: -r not specified; omitting directory '${src}'`);
    }
    if (src === dest) {
      throw new ShellError(`cp: '${src}' and '${dest}' are the same file`);
    }
    let target = dest;
    const destNode = this.getNode(dest);
    if (destNode?.type === "dir") {
      target = dest === "/" ? "/" + src.split("/").filter(Boolean).pop()! : dest + "/" + src.split("/").filter(Boolean).pop()!;
    }
    const { parent, base } = this.splitParent(target);
    parent.children[base] = this.cloneNode(srcNode);
  }

  mv(src: string, dest: string): void {
    const srcNode = this.getNode(src);
    if (!srcNode) {
      throw new ShellError(`mv: cannot stat '${src}': No such file or directory`);
    }
    if (src === dest) return;
    if (src === "/" || src === HOME) {
      throw new ShellError(`mv: cannot move '${src}'`);
    }
    if (dest === src + "/" + src.split("/").filter(Boolean).pop()) {
      throw new ShellError(`mv: cannot move '${src}' to a subdirectory of itself`);
    }
    let target = dest;
    if (this.isDir(dest)) {
      const baseName = src.split("/").filter(Boolean).pop()!;
      target = dest === "/" ? "/" + baseName : dest + "/" + baseName;
    }
    const { parent: srcParent, base: srcBase } = this.splitParent(src);
    const { parent: dstParent, base: dstBase } = this.splitParent(target);
    dstParent.children[dstBase] = srcNode;
    delete srcParent.children[srcBase];
  }

  list(absPath: string, showHidden = false): VfsEntry[] {
    const node = this.getDir(absPath);
    const entries: VfsEntry[] = [];
    for (const [name, child] of Object.entries(node.children)) {
      if (!showHidden && name.startsWith(".")) continue;
      entries.push({
        name,
        path: absPath === "/" ? "/" + name : absPath + "/" + name,
        type: child.type,
        size: child.type === "file" ? new TextEncoder().encode(child.content).length : 4096,
      });
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    return entries;
  }

  /** Recursively list all descendants (dirs and files), hidden files included. */
  walk(absPath: string): VfsEntry[] {
    const result: VfsEntry[] = [];
    const visit = (p: string) => {
      const node = this.getNode(p);
      if (!node) return;
      for (const entry of this.list(p, true)) {
        result.push(entry);
        if (entry.type === "dir") visit(entry.path);
      }
    };
    visit(absPath);
    return result;
  }
}

/** Shorten the home directory to ~ for prompts. */
export function prettyPath(absPath: string): string {
  if (absPath === HOME) return "~";
  if (absPath.startsWith(HOME + "/")) return "~" + absPath.slice(HOME.length);
  return absPath;
}

export { dir, file };
