import { CommandContext, ShellError } from "./types";
import { CommandDef, emitLines, expandGlobs, inputs, isFlag, toLines } from "./cmdutil";

/* ------------------------------------------------------------------ */
/* less                                                                */
/* ------------------------------------------------------------------ */

const less: CommandDef = {
  desc: "view file contents one screen at a time",
  usage: "less [file...]",
  run: ({ shell, args, io }) => {
    const files = args.filter((a) => !isFlag(a));
    const labels =
      files.length > 0
        ? files.flatMap((label) => expandGlobs(shell.vfs, label))
        : [];
    let code = 0;
    if (labels.length === 0) {
      if (files.length > 0) {
        io.err(`less: ${files[0]}: No such file or directory\n`);
        return 1;
      }
      if (io.stdin) io.out(io.stdin.endsWith("\n") ? io.stdin : io.stdin + "\n");
      return 0;
    }
    labels.forEach((label, i) => {
      const abs = shell.vfs.normalize(label);
      const node = shell.vfs.getNode(abs);
      if (!node) {
        io.err(`less: ${label}: No such file or directory\n`);
        code = 1;
        return;
      }
      if (node.type === "dir") {
        io.err(`less: ${label}: Is a directory\n`);
        code = 1;
        return;
      }
      if (labels.length > 1) {
        if (i > 0) io.out("\n");
        io.out(`==> ${label} <==\n`);
      }
      io.out(node.content.endsWith("\n") || node.content === "" ? node.content : node.content + "\n");
    });
    return code;
  },
};

/* ------------------------------------------------------------------ */
/* ln                                                                  */
/* ------------------------------------------------------------------ */

const ln: CommandDef = {
  desc: "make links between files",
  usage: "ln [-s] [-f] TARGET LINK_NAME",
  run: ({ shell, args, io }) => {
    let symbolic = false;
    let force = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (isFlag(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "s") symbolic = true;
          else if (ch === "f") force = true;
          else io.err(`ln: invalid option -- '${ch}'\n`);
        }
      } else {
        operands.push(arg);
      }
    }
    if (operands.length < 2) {
      io.err("ln: missing file operand\n");
      return 1;
    }
    const [targetLabel, linkLabel] = operands;
    const vfs = shell.vfs;
    const target = vfs.normalize(targetLabel);
    let link = vfs.normalize(linkLabel);
    const targetNode = vfs.getNode(target);
    if (!targetNode) {
      io.err(`ln: failed to access '${targetLabel}': No such file or directory\n`);
      return 1;
    }
    if (vfs.isDir(link)) {
      link = vfs.normalize(link + "/" + targetLabel.split("/").filter(Boolean).pop());
    }
    if (vfs.exists(link) && !force) {
      io.err(`ln: failed to create ${symbolic ? "symbolic " : ""}link '${linkLabel}': File exists\n`);
      return 1;
    }
    if (targetNode.type === "dir" && !symbolic) {
      io.err(`ln: ${targetLabel}: hard link not allowed for directory\n`);
      return 1;
    }
    // The VFS has no link node type. A hard link shares the content, and a
    // symbolic link is simulated as a copy of the target at link time.
    try {
      if (vfs.exists(link)) vfs.rm(link, true);
      vfs.cp(target, link, true);
    } catch (e) {
      io.err(`ln: ${(e as Error).message}\n`);
      return 1;
    }
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* stat                                                                */
/* ------------------------------------------------------------------ */

const stat: CommandDef = {
  desc: "display file or directory status",
  usage: "stat FILE...",
  run: ({ shell, args, io }) => {
    const files = args.filter((a) => !isFlag(a));
    if (files.length === 0) {
      io.err("stat: missing operand\n");
      return 1;
    }
    const vfs = shell.vfs;
    let code = 0;
    const now = new Date().toISOString().slice(0, 19).replace("T", " ");
    for (const label of files.flatMap((f) => expandGlobs(vfs, f))) {
      const abs = vfs.normalize(label);
      const node = vfs.getNode(abs);
      if (!node) {
        io.err(`stat: cannot statx '${label}': No such file or directory\n`);
        code = 1;
        continue;
      }
      const size = node.type === "file" ? new TextEncoder().encode(node.content).length : 4096;
      const type =
        node.type === "dir"
          ? "directory"
          : /^#!.*\b(bash|sh)\b/.test(node.content)
            ? "regular file (executable script)"
            : "regular empty file";
      io.out(`  File: ${abs}\n`);
      io.out(`  Size: ${size}\tBlocks: 8\tIO Block: 4096   ${type}\n`);
      io.out(`Access: (0${node.type === "dir" ? "755" : "644"}/-rw${node.type === "dir" ? "x" : ""}r--r--)  Uid: ( 1000/   quest)   Gid: ( 1000/   quest)\n`);
      io.out(`Modify: ${now}\n`);
      io.out(`Change: ${now}\n`);
    }
    return code;
  },
};

/* ------------------------------------------------------------------ */
/* diff                                                                */
/* ------------------------------------------------------------------ */

const diff: CommandDef = {
  desc: "compare files line by line",
  usage: "diff [-u] FILE1 FILE2",
  run: ({ shell, args, io }) => {
    const operands = args.filter((a) => !isFlag(a));
    if (operands.length < 2) {
      io.err("diff: missing operand\n");
      return 2;
    }
    const [label1, label2] = operands;
    const vfs = shell.vfs;
    let text1: string;
    let text2: string;
    try {
      text1 = vfs.readFile(vfs.normalize(label1), label1);
    } catch {
      io.err(`diff: ${label1}: No such file or directory\n`);
      return 2;
    }
    try {
      text2 = vfs.readFile(vfs.normalize(label2), label2);
    } catch {
      io.err(`diff: ${label2}: No such file or directory\n`);
      return 2;
    }
    const a = toLines(text1);
    const b = toLines(text2);
    if (text1 === text2) return 0;

    // Simple line-by-line comparison: lines only in file1 use "<", lines only
    // in file2 use ">".
    const remaining = [...b];
    const onlyA: string[] = [];
    for (const line of a) {
      const idx = remaining.indexOf(line);
      if (idx === -1) onlyA.push(line);
      else remaining.splice(idx, 1);
    }
    const onlyB = remaining;
    io.out(`--- ${label1}\n`);
    io.out(`+++ ${label2}\n`);
    for (const line of onlyA) io.out(`< ${line}\n`);
    for (const line of onlyB) io.out(`> ${line}\n`);
    return 1;
  },
};

/* ------------------------------------------------------------------ */
/* systemctl                                                           */
/* ------------------------------------------------------------------ */

function unitName(name: string): string {
  return name.replace(/\.service$/, "");
}

const systemctl: CommandDef = {
  desc: "control systemd services (simulated)",
  usage: "systemctl {status|start|stop|restart|enable|disable|is-active|list-units} [unit]",
  run: ({ shell, args, io }) => {
    const cleaned = args.filter((a) => !isFlag(a));
    const action = cleaned[0] ?? "list-units";
    const unit = cleaned[1] ? unitName(cleaned[1]) : "";
    const services = shell.services;

    if (action === "list-units" || action === "list-unit-files") {
      io.out("  UNIT              LOAD   ACTIVE   SUB     DESCRIPTION\n");
      for (const [name, state] of Object.entries(services)) {
        const active = state.active ? "active" : "inactive";
        const sub = state.active ? "running" : "dead";
        io.out(`  ${(name + ".service").padEnd(18)}loaded ${active.padEnd(8)}${sub.padEnd(8)}${name} service\n`);
      }
      if (action === "list-unit-files") {
        io.out("\nUNIT FILE                 STATE\n");
        for (const [name, state] of Object.entries(services)) {
          io.out(`${(name + ".service").padEnd(26)}${state.enabled ? "enabled" : "disabled"}\n`);
        }
      }
      return 0;
    }
    if (action === "daemon-reload") {
      io.out("Reloaded the systemd manager configuration.\n");
      return 0;
    }
    if (!unit) {
      io.err(`systemctl: too few arguments\n`);
      return 1;
    }
    const state = services[unit];
    if (!state) {
      io.err(`Unit ${unit}.service could not be found.\n`);
      return 4;
    }
    switch (action) {
      case "start":
        state.active = true;
        io.out(`Starting ${unit}.service...\n`);
        return 0;
      case "stop":
        state.active = false;
        io.out(`Stopping ${unit}.service...\n`);
        return 0;
      case "restart":
        state.active = true;
        io.out(`Restarting ${unit}.service...\n`);
        return 0;
      case "enable":
        state.enabled = true;
        io.out(`Created symlink /etc/systemd/system/multi-user.target.wants/${unit}.service → /lib/systemd/system/${unit}.service.\n`);
        return 0;
      case "disable":
        state.enabled = false;
        io.out(`Removed /etc/systemd/system/multi-user.target.wants/${unit}.service.\n`);
        return 0;
      case "is-active":
        io.out(`${state.active ? "active" : "inactive"}\n`);
        return state.active ? 0 : 3;
      case "status":
        io.out(`● ${unit}.service - ${unit} service\n`);
        io.out(`     Loaded: loaded (/lib/systemd/system/${unit}.service; ${state.enabled ? "enabled" : "disabled"})\n`);
        io.out(`     Active: ${state.active ? "active (running)" : "inactive (dead)"}\n`);
        return state.active ? 0 : 3;
      default:
        io.err(`systemctl: unknown action '${action}'\n`);
        return 1;
    }
  },
};

/* ------------------------------------------------------------------ */
/* crontab                                                             */
/* ------------------------------------------------------------------ */

const crontab: CommandDef = {
  desc: "schedule recurring jobs (simulated)",
  usage: "crontab [-l | -r | -e | FILE]",
  run: ({ shell, args, io }) => {
    const flag = args.find((a) => isFlag(a));
    const file = args.find((a) => !isFlag(a));
    if (flag === "-l") {
      if (!shell.crontab) {
        io.err("no crontab for quest\n");
        return 1;
      }
      io.out(shell.crontab.endsWith("\n") ? shell.crontab : shell.crontab + "\n");
      return 0;
    }
    if (flag === "-r") {
      shell.crontab = "";
      return 0;
    }
    if (flag === "-e") {
      io.out("crontab: the inline editor is not available. Write a file and run `crontab FILE`.\n");
      return 0;
    }
    if (flag && flag !== "-u") {
      io.err(`crontab: invalid option '${flag}'\n`);
      return 1;
    }
    const target = flag === "-u" ? args.filter((a) => !isFlag(a))[1] : file;
    if (!target) {
      io.err("crontab: usage: crontab [-l|-r|-e] [FILE]\n");
      return 1;
    }
    try {
      const content = shell.vfs.readFile(shell.vfs.normalize(target), target);
      shell.crontab = content;
    } catch {
      io.err(`crontab: ${target}: No such file or directory\n`);
      return 1;
    }
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* rsync                                                               */
/* ------------------------------------------------------------------ */

function copyDirContents(
  ctx: CommandContext,
  srcAbs: string,
  destAbs: string,
  opts: { dryRun: boolean; delete: boolean; verbose: boolean; copied: string[] },
): void {
  const vfs = ctx.shell.vfs;
  const created: string[] = [];
  const visit = (dirAbs: string, rel: string) => {
    const node = vfs.getNode(dirAbs);
    if (!node || node.type !== "dir") return;
    for (const [name, child] of Object.entries(node.children)) {
      const childRel = rel ? `${rel}/${name}` : name;
      const target = `${destAbs}/${childRel}`;
      if (child.type === "dir") {
        created.push(childRel + "/");
        // Create the directory before visiting it so its files have a parent.
        if (!opts.dryRun && !vfs.isDir(target)) vfs.mkdir(target, true);
        visit(`${dirAbs}/${name}`, childRel);
        continue;
      }
      created.push(childRel);
      if (!opts.dryRun) vfs.writeFile(target, child.content);
      opts.copied.push(childRel);
    }
  };
  visit(srcAbs, "");
  if (opts.delete && !opts.dryRun) {
    const expected = new Set(created);
    const existing = vfs.walk(destAbs);
    for (const entry of existing) {
      const rel = entry.path.slice(destAbs.length + 1);
      if (entry.type === "file" && !expected.has(rel)) {
        try {
          vfs.rm(entry.path, true);
        } catch {
          /* ignore */
        }
      }
    }
  }
}

const rsync: CommandDef = {
  desc: "copy files and folders locally (simulated)",
  usage: "rsync [-a] [-r] [-v] [-n] [--delete] SRC... DEST",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    let recursive = false;
    let verbose = false;
    let dryRun = false;
    let del = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (arg.startsWith("--")) {
        if (arg === "--delete") del = true;
        else if (arg === "--dry-run") dryRun = true;
        else if (arg === "--verbose") verbose = true;
        else if (arg === "--archive") recursive = true;
        else if (arg === "--recursive") recursive = true;
        else io.err(`rsync: unknown option ${arg}\n`);
      } else if (isFlag(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "a" || ch === "r") recursive = true;
          else if (ch === "v") verbose = true;
          else if (ch === "n") dryRun = true;
          else if (ch === "z" || ch === "h" || ch === "P" || ch === "p" || ch === "t" || ch === "g" || ch === "o") continue;
          else io.err(`rsync: unknown option -- '${ch}'\n`);
        }
      } else {
        operands.push(arg);
      }
    }
    if (operands.length < 2) {
      io.err("rsync: missing source or destination\n");
      return 1;
    }
    const destLabel = operands[operands.length - 1];
    const srcLabels = operands.slice(0, -1);
    if (/^[^/.\s][^:\s]*:/.test(destLabel) || srcLabels.some((s) => /^[^/.\s][^:\s]*:/.test(s))) {
      io.err("rsync: remote hosts are not available in this sandbox. Use a local path.\n");
      return 1;
    }
    const vfs = shell.vfs;
    const destAbs = vfs.normalize(destLabel);
    const destExistsDir = vfs.isDir(destAbs);
    const destSlash = destLabel.endsWith("/");
    const copied: string[] = [];
    let code = 0;

    for (const srcLabel of srcLabels) {
      for (const label of expandGlobs(vfs, srcLabel)) {
        const srcAbs = vfs.normalize(label);
        const srcNode = vfs.getNode(srcAbs);
        if (!srcNode) {
          io.err(`rsync: [sender] link_stat "${label}" failed: No such file or directory (2)\n`);
          code = 1;
          continue;
        }
        if (srcNode.type === "file") {
          if (!recursive && !destExistsDir && !destSlash) {
            io.err("rsync: skipping non-regular file (use -r for directories)\n");
          }
          const target = destExistsDir || destSlash ? destAbs : destAbs;
          if (!dryRun) {
            try {
              if (destExistsDir || destSlash) {
                vfs.mkdir(destAbs, true);
                vfs.writeFile(`${destAbs}/${label.split("/").filter(Boolean).pop()}`, srcNode.content);
              } else {
                const parent = destAbs.slice(0, destAbs.lastIndexOf("/")) || "/";
                vfs.mkdir(parent, true);
                vfs.writeFile(destAbs, srcNode.content);
              }
            } catch (e) {
              io.err(`rsync: ${(e as Error).message}\n`);
              code = 1;
              continue;
            }
          }
          copied.push(label);
          void target;
          continue;
        }
        if (!recursive) {
          io.err(`rsync: [sender] skipping directory ${label} (use -r or -a)\n`);
          code = 1;
          continue;
        }
        const srcSlash = label.endsWith("/");
        const base = label.split("/").filter(Boolean).pop() ?? "";
        if (srcSlash || (!destExistsDir && !destSlash)) {
          if (!dryRun) vfs.mkdir(destAbs, true);
          copyDirContents(ctx, srcAbs, destAbs, { dryRun, delete: del, verbose, copied });
        } else {
          const targetAbs = `${destAbs}/${base}`;
          if (!dryRun) vfs.mkdir(targetAbs, true);
          copyDirContents(ctx, srcAbs, targetAbs, { dryRun, delete: del, verbose, copied });
        }
      }
    }
    if (verbose) {
      io.out("sending incremental file list\n");
      for (const name of copied) io.out(`${name}\n`);
      if (copied.length > 0) io.out("\n");
      io.out(`sent ${copied.length} item${copied.length === 1 ? "" : "s"}\n`);
    }
    return code;
  },
};

/* ------------------------------------------------------------------ */
/* Job control commands                                                */
/* ------------------------------------------------------------------ */

function jobIdFrom(arg: string | undefined): number | null {
  if (!arg) return null;
  const m = arg.match(/^%?(\d+)$/);
  return m ? Number(m[1]) : null;
}

function formatJob(job: { id: number; pid: number; status: string; cmd: string }, long: boolean): string {
  const status = job.status === "Running" ? "Running" : job.status === "Killed" ? "Killed " : "Done   ";
  return long
    ? `[${job.id}] ${job.pid} ${status} ${job.cmd}`
    : `[${job.id}]  ${status} ${job.cmd}`;
}

const jobs: CommandDef = {
  desc: "list background jobs",
  usage: "jobs [-l]",
  run: ({ shell, args, io }) => {
    const long = args.some((a) => a === "-l" || a === "-p");
    const current = [...shell.jobs].sort((a, b) => a.id - b.id);
    if (current.length === 0) {
      io.out("No active jobs. Start one with: sleep 30 &\n");
      return 0;
    }
    for (const job of current) io.out(formatJob(job, long) + "\n");
    // Finished and killed jobs are reported once, then removed like in bash.
    shell.jobs = shell.jobs.filter((j) => j.status === "Running");
    return 0;
  },
};

const fg: CommandDef = {
  desc: "bring a background job to the foreground",
  usage: "fg [%job]",
  run: ({ shell, args, io }) => {
    const id = jobIdFrom(args.find((a) => !isFlag(a)));
    if (id === null) {
      io.err("fg: current: no such job\n");
      return 1;
    }
    const idx = shell.jobs.findIndex((j) => j.id === id);
    if (idx === -1) {
      io.err(`fg: %${id}: no such job\n`);
      return 1;
    }
    const job = shell.jobs[idx];
    shell.jobs.splice(idx, 1);
    io.out(`${job.cmd}\n`);
    return 0;
  },
};

const bg: CommandDef = {
  desc: "continue a job in the background",
  usage: "bg [%job]",
  run: ({ shell, args, io }) => {
    const id = jobIdFrom(args.find((a) => !isFlag(a)));
    if (id === null) {
      io.err("bg: current: no such job\n");
      return 1;
    }
    const job = shell.jobs.find((j) => j.id === id);
    if (!job) {
      io.err(`bg: %${id}: no such job\n`);
      return 1;
    }
    if (job.status !== "Running") {
      io.err(`bg: job ${id} has already terminated\n`);
      return 1;
    }
    io.out(`[${job.id}] ${job.cmd} &\n`);
    return 0;
  },
};

const kill: CommandDef = {
  desc: "stop a process or background job",
  usage: "kill [-9] PID | %job",
  run: ({ shell, args, io }) => {
    const targets = args.filter((a) => !isFlag(a));
    if (targets.length === 0) throw new ShellError("kill: usage: kill [-9] pid | %job");
    let code = 0;
    for (const arg of targets) {
      const jobMatch = arg.match(/^%(\d+)$/);
      if (jobMatch) {
        const id = Number(jobMatch[1]);
        const job = shell.jobs.find((j) => j.id === id);
        if (!job) {
          io.err(`kill: %${id}: no such job\n`);
          code = 1;
          continue;
        }
        job.status = "Killed";
        job.exitCode = 137;
        continue;
      }
      const pid = Number(arg);
      if (!Number.isFinite(pid)) {
        io.err(`kill: ${arg}: arguments must be process or job IDs\n`);
        code = 1;
        continue;
      }
      const idx = shell.processes.findIndex((p) => p.pid === Math.floor(pid));
      if (idx === -1) {
        io.err(`kill: (${pid}) - No such process\n`);
        code = 1;
        continue;
      }
      shell.processes.splice(idx, 1);
    }
    return code;
  },
};

const sleep: CommandDef = {
  desc: "delay for a number of seconds (simulated)",
  usage: "sleep SECONDS",
  run: () => 0,
};

// xargs is handled by a special case in interpreter.ts (it needs to run other
// commands), so this entry only provides the help text and command name.
const xargs: CommandDef = {
  desc: "build and run command lines from standard input",
  usage: "xargs [-n N] [-I TOKEN] [command [args]]",
  run: ({ io }) => {
    io.err("xargs: run it as `... | xargs command`\n");
    return 1;
  },
};

export const MORE_COMMANDS: Record<string, CommandDef> = {
  less,
  xargs,
  ln,
  stat,
  diff,
  systemctl,
  crontab,
  rsync,
  jobs,
  fg,
  bg,
  kill,
  sleep,
};

/** Split xargs stdin into words, respecting simple single and double quotes. */
export function splitXargsWords(text: string): string[] {
  const words: string[] = [];
  let word = "";
  let inWord = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < text.length) word += text[++i];
      else word += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inWord = true;
      continue;
    }
    if (ch === "\\" && i + 1 < text.length) {
      word += text[++i];
      inWord = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inWord) {
        words.push(word);
        word = "";
        inWord = false;
      }
      continue;
    }
    word += ch;
    inWord = true;
  }
  if (inWord) words.push(word);
  return words;
}

/** Quote one argument so the parser treats it as one literal word. */
export function shellQuote(word: string): string {
  if (word === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./~-]+$/.test(word)) return word;
  return "'" + word.replace(/'/g, "'\\''") + "'";
}

export { emitLines, inputs };
