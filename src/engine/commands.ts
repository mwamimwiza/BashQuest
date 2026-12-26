import { ShellError } from "./types";
import { HOME, prettyPath } from "./vfs";
import { expandVars, globToRegExp } from "./parser";
import {
  CommandDef,
  emitLines,
  expandGlobs,
  inputs,
  isFlag,
  toLines,
} from "./cmdutil";
import { SYSTEM_COMMANDS } from "./cmds-system";
import { NET_COMMANDS } from "./cmds-net";
import { SHELL_COMMANDS } from "./cmds-shell";
import { TOOLS_COMMANDS } from "./cmds-tools";
import { MORE_COMMANDS } from "./cmds-more";

export type { CommandDef };
export { expandGlobs };

/* ------------------------------------------------------------------ */
/* Commands                                                            */
/* ------------------------------------------------------------------ */

const pwd: CommandDef = {
  desc: "print the current working directory",
  usage: "pwd",
  run: ({ shell, io }) => {
    io.out(shell.vfs.cwd + "\n");
    return 0;
  },
};

const ls: CommandDef = {
  desc: "list directory contents",
  usage: "ls [-l] [-a] [-1] [path...]",
  run: ({ shell, args, io }) => {
    let long = false;
    let all = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (isFlag(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "l") long = true;
          else if (ch === "a") all = true;
          else if (ch === "1" || ch === "h") continue;
          else throw new ShellError(`ls: invalid option -- '${ch}'`);
        }
      } else {
        operands.push(arg);
      }
    }
    const vfs = shell.vfs;
    const paths = operands.length ? operands.flatMap((m) => expandGlobs(vfs, m)) : ["."];
    const multiple = paths.length > 1;
    let headerCount = 0;

    paths.forEach((label) => {
      const abs = vfs.normalize(label);
      const node = vfs.getNode(abs);
      if (!node) {
        io.err(`ls: cannot access '${label}': No such file or directory\n`);
        return;
      }
      if (multiple && node.type === "dir") {
        if (headerCount > 0) io.out("\n");
        headerCount++;
        io.out(`${label}:\n`);
      }
      if (node.type === "file") {
        io.out(long ? longLine(label, "file", node.content.length) + "\n" : label + "\n");
        return;
      }
      const entries = vfs.list(abs, all);
      // One entry per line keeps the output easy to read and pipe friendly.
      const lines = entries.map((e) =>
        long ? longLine(e.name, e.type, e.size) : e.name,
      );
      emitLines(io, lines);
    });
    return 0;
  },
};

function longLine(name: string, type: "file" | "dir", size: number): string {
  const perm = type === "dir" ? "drwxr-xr-x" : "-rw-r--r--";
  return `${perm} 1 quest quest ${String(size).padStart(5)} Jan 10 09:00 ${name}`;
}

const cd: CommandDef = {
  desc: "change the working directory",
  usage: "cd [path]",
  run: ({ shell, args, io }) => {
    const vfs = shell.vfs;
    const target = args[0] ?? "~";
    let dest: string;
    if (target === "-") {
      dest = shell.prevCwd;
      io.out(prettyPath(dest) + "\n");
    } else {
      dest = vfs.normalize(target);
    }
    const node = vfs.getNode(dest);
    if (!node) {
      io.err(`cd: ${target}: No such file or directory\n`);
      return 1;
    }
    if (node.type !== "dir") {
      io.err(`cd: ${target}: Not a directory\n`);
      return 1;
    }
    shell.prevCwd = vfs.cwd;
    vfs.cwd = dest;
    return 0;
  },
};

const cat: CommandDef = {
  desc: "print file contents",
  usage: "cat [-n] [file...]",
  run: ({ shell, args, io }) => {
    let number = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "n") number = true;
          else throw new ShellError(`cat: invalid option -- '${ch}'`);
        }
      } else files.push(arg);
    }
    let code = 0;
    if (files.length === 0) {
      if (number) {
        emitLines(io, toLines(io.stdin).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`));
      } else {
        io.out(io.stdin);
      }
      return 0;
    }
    for (const name of files.flatMap((m) => expandGlobs(shell.vfs, m))) {
      const abs = shell.vfs.normalize(name);
      if (!shell.vfs.exists(abs)) {
        io.err(`cat: ${name}: No such file or directory\n`);
        code = 1;
        continue;
      }
      if (shell.vfs.isDir(abs)) {
        io.err(`cat: ${name}: Is a directory\n`);
        code = 1;
        continue;
      }
      const content = shell.vfs.readFile(abs, name);
      if (number) {
        emitLines(io, toLines(content).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`));
      } else {
        io.out(content);
      }
    }
    return code;
  },
};

const echo: CommandDef = {
  desc: "print text to the screen",
  usage: "echo [-n] [text...]",
  run: ({ shell, args, io }) => {
    let newline = true;
    let start = 0;
    while (start < args.length && /^-[neE]+$/.test(args[start])) {
      for (const ch of args[start].slice(1)) {
        if (ch === "n") newline = false;
        if (ch === "e") continue;
      }
      start++;
    }
    const text = expandVars(args.slice(start).join(" "), shell.env);
    io.out(text + (newline ? "\n" : ""));
    return 0;
  },
};

const grep: CommandDef = {
  desc: "search for lines that match a pattern",
  usage: "grep [-i] [-v] [-n] [-c] [-r] [-l] [-w] pattern [file...]",
  run: ({ shell, args, io }) => {
    let ignoreCase = false;
    let invert = false;
    let lineNumbers = false;
    let countOnly = false;
    let recursive = false;
    let filesOnly = false;
    let wholeWord = false;
    const operands: string[] = [];

    let parsingFlags = true;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (parsingFlags && isFlag(arg) && !/^-\d+$/.test(arg)) {
        if (arg === "--") {
          parsingFlags = false;
          continue;
        }
        let ok = true;
        for (const ch of arg.slice(1)) {
          if (ch === "i") ignoreCase = true;
          else if (ch === "v") invert = true;
          else if (ch === "n") lineNumbers = true;
          else if (ch === "c") countOnly = true;
          else if (ch === "r" || ch === "R") recursive = true;
          else if (ch === "l") filesOnly = true;
          else if (ch === "w") wholeWord = true;
          else if (ch === "E") continue;
          else ok = false;
        }
        if (!ok) throw new ShellError(`grep: invalid option -- '${arg.slice(1)}'`);
      } else {
        parsingFlags = false;
        operands.push(arg);
      }
    }

    const pattern = operands[0];
    const files = operands.slice(1);
    if (pattern === undefined) {
      io.err("usage: grep [OPTION]... PATTERN [FILE]...\n");
      return 2;
    }

    let source = pattern;
    if (wholeWord) source = `\\b(?:${source})\\b`;
    let regex: RegExp;
    try {
      regex = new RegExp(source, ignoreCase ? "i" : "");
    } catch {
      io.err(`grep: invalid pattern: ${pattern}\n`);
      return 2;
    }

    const vfs = shell.vfs;
    const targets: { label: string; content: string }[] = [];

    let code = 0;
    const addPath = (label: string) => {
      const abs = vfs.normalize(label);
      const node = vfs.getNode(abs);
      if (!node) {
        io.err(`grep: ${label}: No such file or directory\n`);
        code = 2;
        return;
      }
      if (node.type === "file") {
        targets.push({ label, content: node.content });
      } else if (recursive) {
        for (const entry of vfs.walk(abs)) {
          if (entry.type !== "file") continue;
          const rel = entry.path.slice(abs.length);
          targets.push({ label: label + rel, content: vfs.readFile(entry.path) });
        }
      } else {
        io.err(`grep: ${label}: Is a directory\n`);
        code = 2;
      }
    };

    if (files.length === 0) {
      if (recursive) addPath(".");
      else targets.push({ label: "", content: io.stdin });
    } else {
      for (const f of files.flatMap((m) => expandGlobs(shell.vfs, m))) addPath(f);
    }
    if (code !== 0) return code;

    const showName = targets.length > 1 || recursive;
    let matchedAny = false;

    for (const target of targets) {
      const lines = toLines(target.content);
      const outLines: string[] = [];
      let matchCount = 0;
      lines.forEach((line, idx) => {
        const hit = regex.test(line) !== invert;
        if (!hit) return;
        matchCount++;
        if (filesOnly || countOnly) return;
        let prefix = "";
        if (showName) prefix += `${target.label}:`;
        if (lineNumbers) prefix += `${idx + 1}:`;
        outLines.push(prefix + line);
      });
      if (matchCount > 0) matchedAny = true;
      if (filesOnly) {
        if (matchCount > 0) io.out(`${target.label || "(standard input)"}\n`);
      } else if (countOnly) {
        io.out(`${showName ? target.label + ":" : ""}${matchCount}\n`);
      } else {
        emitLines(io, outLines);
      }
    }
    return matchedAny || countOnly ? 0 : 1;
  },
};

const find: CommandDef = {
  desc: "search for files and directories",
  usage: "find [path...] [-name pattern] [-iname pattern] [-type f|d] [-maxdepth n] [-path pattern]",
  run: ({ shell, args, io }) => {
    const starts: string[] = [];
    const namePatterns: { re: RegExp }[] = [];
    const pathPatterns: { re: RegExp }[] = [];
    let typeFilter: "f" | "d" | null = null;
    let maxDepth = Infinity;
    let minDepth = 0;

    let i = 0;
    while (i < args.length) {
      const arg = args[i];
      if (arg === "-name" || arg === "-iname") {
        const p = args[++i];
        if (p === undefined) throw new ShellError(`find: missing argument to '${arg}'`);
        let re = globToRegExp(p);
        if (arg === "-iname") re = new RegExp(re.source, "i");
        namePatterns.push({ re });
      } else if (arg === "-path" || arg === "-ipath") {
        const p = args[++i];
        if (p === undefined) throw new ShellError(`find: missing argument to '${arg}'`);
        let re = globToRegExp(p);
        if (arg === "-ipath") re = new RegExp(re.source, "i");
        pathPatterns.push({ re });
      } else if (arg === "-type") {
        const t = args[++i];
        if (t !== "f" && t !== "d") throw new ShellError(`find: Arguments to -type should contain only one of f or d`);
        typeFilter = t;
      } else if (arg === "-maxdepth" || arg === "-mindepth") {
        const n = Number(args[++i]);
        if (!Number.isFinite(n) || n < 0) throw new ShellError(`find: invalid argument '${args[i]}' to '${arg}'`);
        if (arg === "-maxdepth") maxDepth = Math.floor(n);
        else minDepth = Math.floor(n);
      } else if (arg.startsWith("-") && arg !== "-") {
        throw new ShellError(`find: unknown predicate '${arg}'`);
      } else {
        starts.push(arg);
      }
      i++;
    }
    if (starts.length === 0) starts.push(".");

    const vfs = shell.vfs;
    let code = 0;

    const matches = (label: string, base: string, isDir: boolean, depth: number): boolean => {
      if (depth > maxDepth || depth < minDepth) return false;
      if (typeFilter === "f" && isDir) return false;
      if (typeFilter === "d" && !isDir) return false;
      for (const p of namePatterns) if (!p.re.test(base)) return false;
      for (const p of pathPatterns) if (!p.re.test(label)) return false;
      return true;
    };

    for (const start of starts) {
      const abs = vfs.normalize(start);
      const node = vfs.getNode(abs);
      if (!node) {
        io.err(`find: '${start}': No such file or directory\n`);
        code = 1;
        continue;
      }
      const baseOf = (label: string): string => {
        const trimmed = label.replace(/\/+$/, "");
        const idx = trimmed.lastIndexOf("/");
        return idx === -1 ? trimmed : trimmed.slice(idx + 1);
      };
      const walkPath = (label: string, absPath: string, depth: number) => {
        const n = vfs.getNode(absPath);
        if (!n) return;
        if (matches(label, baseOf(label), n.type === "dir", depth)) {
          io.out(label + "\n");
        }
        if (n.type === "dir" && depth < maxDepth) {
          const entries = vfs.list(absPath, true);
          const baseLabel = label === "/" ? "" : label.replace(/\/+$/, "");
          for (const entry of entries) {
            const childAbs = (absPath === "/" ? "" : absPath) + "/" + entry.name;
            walkPath(`${baseLabel}/${entry.name}`, childAbs, depth + 1);
          }
        }
      };
      walkPath(start, abs, 0);
    }
    return code;
  },
};

const wc: CommandDef = {
  desc: "count lines, words and bytes",
  usage: "wc [-l] [-w] [-c] [file...]",
  run: ({ shell, args, io }) => {
    let showLines = false;
    let showWords = false;
    let showBytes = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[lwc]+$/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "l") showLines = true;
          if (ch === "w") showWords = true;
          if (ch === "c") showBytes = true;
        }
      } else if (isFlag(arg)) {
        throw new ShellError(`wc: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    if (!showLines && !showWords && !showBytes) {
      showLines = showWords = showBytes = true;
    }
    const data = inputs({ shell, args, io }, files);
    for (const item of data) {
      const content = item.content;
      const cols: string[] = [];
      if (showLines) cols.push(String(toLines(content).length).padStart(6));
      if (showWords) cols.push(String(content.split(/\s+/).filter(Boolean).length).padStart(6));
      if (showBytes) cols.push(String(new TextEncoder().encode(content).length).padStart(6));
      const name = item.name ? ` ${item.name}` : "";
      io.out(cols.join(" ") + name + "\n");
    }
    return 0;
  },
};

const headTail = (mode: "head" | "tail"): CommandDef => ({
  desc: mode === "head" ? "show the first lines of a file" : "show the last lines of a file",
  usage: `${mode} [-n N] [file...]`,
  run: ({ shell, args, io }) => {
    let n = 10;
    const files: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-n") {
        const v = Number(args[++i]);
        if (!Number.isFinite(v)) throw new ShellError(`${mode}: invalid number of lines: '${args[i]}'`);
        n = Math.max(0, Math.floor(v));
      } else if (/^-n\d+$/.test(arg)) {
        n = parseInt(arg.slice(2), 10);
      } else if (/^-\d+$/.test(arg)) {
        n = parseInt(arg.slice(1), 10);
      } else if (isFlag(arg)) {
        throw new ShellError(`${mode}: invalid option -- '${arg.slice(1)}'`);
      } else {
        files.push(arg);
      }
    }
    const data = inputs({ shell, args, io }, files);
    data.forEach((item, idx) => {
      if (files.length > 1) {
        if (idx > 0) io.out("\n");
        io.out(`==> ${item.name} <==\n`);
      }
      const lines = toLines(item.content);
      const picked = mode === "head" ? lines.slice(0, n) : n === 0 ? [] : lines.slice(-n);
      emitLines(io, picked);
    });
    return 0;
  },
});

const sort: CommandDef = {
  desc: "sort lines of text",
  usage: "sort [-n] [-r] [-u] [-f] [file...]",
  run: ({ shell, args, io }) => {
    let numeric = false;
    let reverse = false;
    let unique = false;
    let fold = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[nruf]+$/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "n") numeric = true;
          if (ch === "r") reverse = true;
          if (ch === "u") unique = true;
          if (ch === "f") fold = true;
        }
      } else if (isFlag(arg)) {
        throw new ShellError(`sort: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    const data = inputs({ shell, args, io }, files);
    let lines = data.flatMap((d) => toLines(d.content));
    const key = (line: string) => (fold ? line.toLowerCase() : line);
    lines = lines
      .map((line, idx) => ({ line, idx }))
      .sort((a, b) => {
        let cmp: number;
        if (numeric) {
          const na = parseFloat(key(a.line));
          const nb = parseFloat(key(b.line));
          cmp = (Number.isNaN(na) ? 0 : na) - (Number.isNaN(nb) ? 0 : nb);
          if (cmp === 0) cmp = a.idx - b.idx;
        } else {
          cmp = key(a.line).localeCompare(key(b.line)) || a.idx - b.idx;
        }
        return reverse ? -cmp : cmp;
      })
      .map((x) => x.line);
    if (unique) {
      const seen = new Set<string>();
      lines = lines.filter((line) => {
        const k = key(line);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    emitLines(io, lines);
    return 0;
  },
};

const uniq: CommandDef = {
  desc: "filter out repeated adjacent lines",
  usage: "uniq [-c] [-d] [-u] [input]",
  run: ({ shell, args, io }) => {
    let counting = false;
    let onlyDup = false;
    let onlyUnique = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[cdu]+$/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "c") counting = true;
          if (ch === "d") onlyDup = true;
          if (ch === "u") onlyUnique = true;
        }
      } else if (isFlag(arg)) {
        throw new ShellError(`uniq: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    const data = inputs({ shell, args, io }, files.slice(0, 1));
    const lines = data.flatMap((d) => toLines(d.content));
    const out: string[] = [];
    let i = 0;
    while (i < lines.length) {
      let j = i + 1;
      while (j < lines.length && lines[j] === lines[i]) j++;
      const count = j - i;
      if (onlyDup && count < 2) {
        i = j;
        continue;
      }
      if (onlyUnique && count > 1) {
        i = j;
        continue;
      }
      out.push(counting ? `${String(count).padStart(4)} ${lines[i]}` : lines[i]);
      i = j;
    }
    emitLines(io, out);
    return 0;
  },
};

const cut: CommandDef = {
  desc: "select fields from each line",
  usage: "cut -d DELIM -f LIST [file...]",
  run: ({ shell, args, io }) => {
    let delim = "\t";
    let fieldSpec: string | null = null;
    const files: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-d" || arg === "--delimiter") {
        const v = args[++i];
        if (v === undefined) throw new ShellError("cut: option requires an argument -- 'd'");
        delim = v;
      } else if (arg.startsWith("-d") && arg.length > 2) {
        delim = arg.slice(2);
      } else if (arg === "-f" || arg === "--fields") {
        const v = args[++i];
        if (v === undefined) throw new ShellError("cut: option requires an argument -- 'f'");
        fieldSpec = v;
      } else if (arg.startsWith("-f") && arg.length > 2) {
        fieldSpec = arg.slice(2);
      } else if (arg === "-s") {
        continue;
      } else if (isFlag(arg)) {
        throw new ShellError(`cut: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    if (delim === "") throw new ShellError("cut: the delimiter must be a single character");
    delim = delim.replace(/\\t/g, "\t");
    if (!fieldSpec) throw new ShellError("cut: you must specify a list of fields");
    const data = inputs({ shell, args, io }, files);

    const ranges = fieldSpec.split(",").map((part) => {
      const m = part.trim().match(/^(\d+)(?:-(\d*))?$/);
      if (!m) throw new ShellError(`cut: invalid field specification '${fieldSpec}'`);
      const start = parseInt(m[1], 10);
      const end = m[2] === undefined ? start : m[2] === "" ? Infinity : parseInt(m[2], 10);
      return { start, end };
    });

    for (const item of data) {
      const out: string[] = [];
      for (const line of toLines(item.content)) {
        if (delim === " " && !line.includes(" ")) {
          out.push(line);
          continue;
        }
        if (!line.includes(delim)) {
          out.push(line);
          continue;
        }
        const fields = line.split(delim);
        const picked: string[] = [];
        const maxLen = fields.length;
        for (const r of ranges) {
          for (let idx = r.start; idx <= Math.min(r.end, maxLen); idx++) {
            if (idx >= 1) picked.push(fields[idx - 1]);
          }
        }
        out.push(picked.join(delim));
      }
      emitLines(io, out);
    }
    return 0;
  },
};

function expandSet(set: string): string[] {
  const chars: string[] = [];
  let i = 0;
  while (i < set.length) {
    let ch = set[i];
    if (ch === "\\" && i + 1 < set.length) {
      const next = set[i + 1];
      ch = next === "n" ? "\n" : next === "t" ? "\t" : next;
      chars.push(ch);
      i += 2;
      continue;
    }
    if (i + 2 < set.length && set[i + 1] === "-") {
      const from = set.charCodeAt(i);
      const to = set.charCodeAt(i + 2);
      for (let c = from; c <= to; c++) chars.push(String.fromCharCode(c));
      i += 3;
      continue;
    }
    chars.push(ch);
    i++;
  }
  return chars;
}

const tr: CommandDef = {
  desc: "translate or delete characters",
  usage: "tr [-d] [-s] SET1 [SET2]",
  run: ({ args, io }) => {
    let del = false;
    let squeeze = false;
    const sets: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[ds]+$/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "d") del = true;
          if (ch === "s") squeeze = true;
        }
      } else if (isFlag(arg)) {
        throw new ShellError(`tr: invalid option -- '${arg.slice(1)}'`);
      } else sets.push(arg);
    }
    if (sets.length === 0) throw new ShellError("tr: missing operand");
    const set1 = expandSet(sets[0]);
    const set2 = sets[1] !== undefined ? expandSet(sets[1]) : [];
    if (!del && !squeeze && sets[1] === undefined) {
      throw new ShellError("tr: missing operand after SET1");
    }
    const input = io.stdin;
    if (del) {
      const kill = new Set(set1);
      io.out([...input].filter((c) => !kill.has(c)).join(""));
      return 0;
    }
    if (squeeze && sets[1] !== undefined) {
      // Translate, then squeeze repeats of characters in SET2.
      const map = new Map<string, string>();
      set1.forEach((c, idx) => map.set(c, set2[Math.min(idx, set2.length - 1)] ?? c));
      const squeezeSet = new Set(set2);
      let out = "";
      let prev = "";
      for (const c of input) {
        const mapped = map.get(c) ?? c;
        if (squeezeSet.has(mapped) && mapped === prev) continue;
        out += mapped;
        prev = mapped;
      }
      io.out(out);
      return 0;
    }
    if (squeeze) {
      const squeezeSet = new Set(set1);
      let out = "";
      let prev = "";
      for (const c of input) {
        if (squeezeSet.has(c) && c === prev) continue;
        out += c;
        prev = c;
      }
      io.out(out);
      return 0;
    }
    const map = new Map<string, string>();
    set1.forEach((c, idx) => map.set(c, set2[Math.min(idx, set2.length - 1)] ?? c));
    io.out([...input].map((c) => map.get(c) ?? c).join(""));
    return 0;
  },
};

const mkdir: CommandDef = {
  desc: "create directories",
  usage: "mkdir [-p] directory...",
  run: ({ shell, args, io }) => {
    let parents = false;
    const dirs: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[pv]+$/.test(arg)) {
        if (arg.includes("p")) parents = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`mkdir: invalid option -- '${arg.slice(1)}'`);
      } else dirs.push(arg);
    }
    if (dirs.length === 0) throw new ShellError("mkdir: missing operand");
    let code = 0;
    for (const label of dirs) {
      try {
        shell.vfs.mkdir(shell.vfs.normalize(label), parents, label);
      } catch (e) {
        io.err(`mkdir: ${(e as Error).message.replace(/^mkdir: /, "")}\n`);
        code = 1;
      }
    }
    return code;
  },
};

const touch: CommandDef = {
  desc: "create an empty file",
  usage: "touch file...",
  run: ({ shell, args }) => {
    if (args.length === 0) throw new ShellError("touch: missing file operand");
    for (const label of args) {
      if (isFlag(label)) continue;
      shell.vfs.touch(shell.vfs.normalize(label));
    }
    return 0;
  },
};

const rm: CommandDef = {
  desc: "remove files or directories",
  usage: "rm [-r] [-f] path...",
  run: ({ shell, args, io }) => {
    let recursive = false;
    let force = false;
    const targets: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[rRfi]+$/.test(arg)) {
        if (arg.includes("r") || arg.includes("R")) recursive = true;
        if (arg.includes("f")) force = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`rm: invalid option -- '${arg.slice(1)}'`);
      } else targets.push(arg);
    }
    if (targets.length === 0) {
      if (force) return 0;
      throw new ShellError("rm: missing operand");
    }
    let code = 0;
    const expanded = targets.flatMap((m) => expandGlobs(shell.vfs, m));
    for (const label of expanded) {
      const abs = shell.vfs.normalize(label);
      if (force && !shell.vfs.exists(abs)) continue;
      try {
        shell.vfs.rm(abs, recursive);
      } catch (e) {
        io.err(`${(e as Error).message}\n`);
        code = 1;
      }
    }
    return code;
  },
};

const cp: CommandDef = {
  desc: "copy files or directories",
  usage: "cp [-r] source destination",
  run: ({ shell, args }) => {
    let recursive = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[rR]+$/.test(arg)) recursive = true;
      else if (isFlag(arg)) throw new ShellError(`cp: invalid option -- '${arg.slice(1)}'`);
      else operands.push(arg);
    }
    if (operands.length < 2) {
      throw new ShellError(
        operands.length === 0
          ? "cp: missing file operand"
          : `cp: missing destination file operand after '${operands[0]}'`,
      );
    }
    shell.vfs.cp(shell.vfs.normalize(operands[0]), shell.vfs.normalize(operands[1]), recursive);
    return 0;
  },
};

const mv: CommandDef = {
  desc: "move or rename files and directories",
  usage: "mv source destination",
  run: ({ shell, args }) => {
    const operands = args.filter((a) => !isFlag(a));
    if (operands.length < 2) {
      throw new ShellError(
        operands.length === 0
          ? "mv: missing file operand"
          : `mv: missing destination file operand after '${operands[0]}'`,
      );
    }
    shell.vfs.mv(shell.vfs.normalize(operands[0]), shell.vfs.normalize(operands[1]));
    return 0;
  },
};

const tree: CommandDef = {
  desc: "show a directory tree",
  usage: "tree [-a] [path]",
  run: ({ shell, args, io }) => {
    let showHidden = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (isFlag(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "a") showHidden = true;
          else throw new ShellError(`tree: invalid option -- '${ch}'`);
        }
      } else operands.push(arg);
    }
    const label = operands[0] ?? ".";
    const abs = shell.vfs.normalize(label);
    const node = shell.vfs.getNode(abs);
    if (!node) throw new ShellError(`tree: ${label}: No such file or directory`);
    io.out(`${label}\n`);
    if (node.type === "file") return 0;
    const render = (dirAbs: string, prefix: string) => {
      const entries = shell.vfs.list(dirAbs, showHidden);
      entries.forEach((entry, idx) => {
        const last = idx === entries.length - 1;
        io.out(`${prefix}${last ? "└── " : "├── "}${entry.name}\n`);
        if (entry.type === "dir") {
          render(entry.path, prefix + (last ? "    " : "│   "));
        }
      });
    };
    render(abs, "");
    return 0;
  },
};

const clear: CommandDef = {
  desc: "clear the terminal screen",
  usage: "clear",
  run: () => 0,
};

const whoami: CommandDef = {
  desc: "print the current user name",
  usage: "whoami",
  run: ({ shell, io }) => {
    io.out(shell.user + "\n");
    return 0;
  },
};

const uname: CommandDef = {
  desc: "print system information",
  usage: "uname [-a] [-s] [-n] [-r] [-m]",
  run: ({ shell, args, io }) => {
    const info = {
      s: "BashQuest Linux",
      n: shell.host,
      r: "6.1.0-quest",
      m: "x86_64",
    };
    if (args.length === 0) {
      io.out(info.s + "\n");
      return 0;
    }
    const pieces: string[] = [];
    for (const arg of args) {
      if (!isFlag(arg)) continue;
      for (const ch of arg.slice(1)) {
        if (ch === "a") pieces.push(info.s, info.n, info.r, "#1 SMP", info.m, "GNU/Linux");
        else if (ch === "s") pieces.push(info.s);
        else if (ch === "n") pieces.push(info.n);
        else if (ch === "r") pieces.push(info.r);
        else if (ch === "m") pieces.push(info.m);
        else if (ch === "o") pieces.push("GNU/Linux");
        else throw new ShellError(`uname: invalid option -- '${ch}'`);
      }
    }
    io.out((pieces.length ? pieces.join(" ") : info.s) + "\n");
    return 0;
  },
};

const date: CommandDef = {
  desc: "print the current date and time",
  usage: "date",
  run: ({ io }) => {
    io.out(new Date().toUTCString() + "\n");
    return 0;
  },
};

const history: CommandDef = {
  desc: "show the commands you have run",
  usage: "history",
  run: ({ shell, io }) => {
    const lines = shell.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`);
    emitLines(io, lines);
    return 0;
  },
};

const which: CommandDef = {
  desc: "show the path of a command",
  usage: "which command",
  run: ({ args, io }) => {
    if (args.length === 0) return 1;
    let code = 0;
    for (const name of args) {
      if (COMMANDS[name]) io.out(`/usr/bin/${name}\n`);
      else {
        io.err(`${name} not found\n`);
        code = 1;
      }
    }
    return code;
  },
};

const exitCmd: CommandDef = {
  desc: "leave the shell or close a remote ssh session",
  usage: "exit",
  run: ({ shell, io }) => {
    if (shell.remote) {
      io.out(`Connection to ${shell.remote} closed.\n`);
      shell.remote = null;
      return 0;
    }
    io.out("This trainer keeps one shell open. Use Reset sandbox to start fresh.\n");
    return 0;
  },
};

const help: CommandDef = {
  desc: "show this help text",
  usage: "help",
  run: ({ io }) => {
    io.out("BashQuest shell commands\n\n");
    for (const [name, def] of Object.entries(COMMANDS)) {
      io.out(`  ${name.padEnd(9)} ${def.desc}\n`);
    }
    io.out("\nTips: use | to pipe output, > to write a file, >> to append.\n");
    return 0;
  },
};

export const COMMANDS: Record<string, CommandDef> = {
  ...SYSTEM_COMMANDS,
  ...NET_COMMANDS,
  ...SHELL_COMMANDS,
  ...TOOLS_COMMANDS,
  ...MORE_COMMANDS,
  ls,
  cd,
  cat,
  pwd,
  echo,
  grep,
  find,
  wc,
  head: headTail("head"),
  tail: headTail("tail"),
  sort,
  uniq,
  cut,
  tr,
  mkdir,
  touch,
  rm,
  cp,
  mv,
  tree,
  clear,
  whoami,
  uname,
  date,
  history,
  which,
  exit: exitCmd,
  help,
};

export const COMMAND_NAMES = Object.keys(COMMANDS);
export { HOME };
