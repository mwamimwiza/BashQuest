import { CommandContext, ShellError } from "./types";
import { CommandDef, emitLines, expandGlobs, inputs, isFlag, toLines } from "./cmdutil";

/* ------------------------------------------------------------------ */
/* SHA-256 (pure TypeScript, browser and Node safe)                    */
/* ------------------------------------------------------------------ */

const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 9 + 63) >> 6) << 6);
  const data = new Uint8Array(paddedLen);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

/* ------------------------------------------------------------------ */
/* tar                                                                 */
/* ------------------------------------------------------------------ */

interface TarEntry {
  path: string;
  type: "file" | "dir";
  content?: string;
}

interface TarArchive {
  __bq_tar__: 1;
  entries: TarEntry[];
}

const tar: CommandDef = {
  desc: "create, list or extract .tar archives",
  usage: "tar -cvf archive.tar paths... | tar -tf archive.tar | tar -xf archive.tar [-C dir]",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    let mode: "c" | "x" | "t" | null = null;
    let verbose = false;
    let archive: string | null = null;
    let targetDir: string | null = null;
    const operands: string[] = [];

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-C" || arg === "--directory") {
        targetDir = args[++i] ?? null;
        continue;
      }
      if (isFlag(arg) && !/^-\d/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === "c" || ch === "x" || ch === "t") mode = ch;
          else if (ch === "v") verbose = true;
          else if (ch === "z" || ch === "j" || ch === "J" || ch === "p") continue;
          else if (ch === "f") {
            const value = args[++i];
            if (value === undefined) throw new ShellError("tar: option requires an argument -- 'f'");
            archive = value;
          } else if (ch === "C") {
            targetDir = args[++i] ?? null;
          } else {
            throw new ShellError(`tar: invalid option -- '${ch}'`);
          }
        }
      } else {
        operands.push(arg);
      }
    }
    if (!archive) throw new ShellError("tar: Refusing to read archive: -f archive name is missing");
    if (!mode) throw new ShellError("tar: You must specify one of the '-c', '-x' or '-t' options");

    const vfs = shell.vfs;
    const archiveAbs = vfs.normalize(archive);

    if (mode === "c") {
      if (operands.length === 0) {
        throw new ShellError("tar: Cowardly refusing to create an empty archive");
      }
      const entries: TarEntry[] = [];
      let code = 0;
      for (const rawLabel of operands) {
        for (const label of expandGlobs(vfs, rawLabel)) {
          const abs = vfs.normalize(label);
          const node = vfs.getNode(abs);
          if (!node) {
            io.err(`tar: ${label}: Cannot stat: No such file or directory\n`);
            code = 2;
            continue;
          }
          const rootRel = label.replace(/^\/+/, "").replace(/^\.\//, "").replace(/\/+$/, "");
          if (node.type === "file") {
            entries.push({ path: rootRel, type: "file", content: node.content });
            if (verbose) io.out(rootRel + "\n");
          } else {
            entries.push({ path: rootRel + "/", type: "dir" });
            if (verbose) io.out(rootRel + "/\n");
            for (const entry of vfs.walk(abs)) {
              const rel = rootRel + "/" + entry.path.slice(abs.length + 1);
              if (entry.type === "dir") {
                entries.push({ path: rel + "/", type: "dir" });
                if (verbose) io.out(rel + "/\n");
              } else {
                entries.push({ path: rel, type: "file", content: vfs.readFile(entry.path) });
                if (verbose) io.out(rel + "\n");
              }
            }
          }
        }
      }
      if (entries.length === 0) return 2;
      const data: TarArchive = { __bq_tar__: 1, entries };
      vfs.writeFile(archiveAbs, JSON.stringify(data));
      return code;
    }

    // Read the archive for -t and -x
    if (!vfs.exists(archiveAbs) || vfs.isDir(archiveAbs)) {
      io.err(`tar: ${archive}: Cannot open: No such file or directory\n`);
      io.err("tar: Error is not recoverable: exiting now\n");
      return 2;
    }
    let parsed: TarArchive | null = null;
    try {
      parsed = JSON.parse(vfs.readFile(archiveAbs)) as TarArchive;
    } catch {
      parsed = null;
    }
    if (!parsed || parsed.__bq_tar__ !== 1 || !Array.isArray(parsed.entries)) {
      io.err(`tar: This does not look like a tar archive\n`);
      io.err("tar: Exiting with failure status due to previous errors\n");
      return 2;
    }

    if (mode === "t") {
      for (const entry of parsed.entries) io.out(entry.path + "\n");
      return 0;
    }

    // Extract
    let base = vfs.cwd;
    if (targetDir) {
      base = vfs.normalize(targetDir);
      if (!vfs.isDir(base)) {
        io.err(`tar: ${targetDir}: Cannot open: No such file or directory\n`);
        io.err("tar: Exiting with failure status due to previous errors\n");
        return 2;
      }
    }
    for (const entry of parsed.entries) {
      const clean = entry.path.replace(/\/+$/, "");
      const dest = vfs.normalize((base === "/" ? "" : base) + "/" + clean);
      if (entry.type === "dir") {
        vfs.mkdir(dest, true);
      } else {
        const parent = dest.slice(0, dest.lastIndexOf("/")) || "/";
        if (!vfs.exists(parent)) vfs.mkdir(parent, true);
        vfs.writeFile(dest, entry.content ?? "");
      }
      if (verbose) io.out(entry.path + "\n");
    }
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* gzip / gunzip                                                       */
/* ------------------------------------------------------------------ */

const gzip: CommandDef = {
  desc: "compress files (adds .gz)",
  usage: "gzip file...",
  run: ({ shell, args, io }) => {
    let decompress = false;
    let keep = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[dkc]+$/.test(arg)) {
        if (arg.includes("d")) decompress = true;
        if (arg.includes("k")) keep = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`gzip: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    if (files.length === 0) throw new ShellError("gzip: missing file operand");
    const vfs = shell.vfs;
    let code = 0;
    for (const label of files) {
      const abs = vfs.normalize(label);
      if (decompress) {
        if (!label.endsWith(".gz")) {
          io.err(`gzip: ${label}: unknown suffix -- ignored\n`);
          code = 1;
          continue;
        }
        if (!vfs.exists(abs)) {
          io.err(`gzip: ${label}: No such file or directory\n`);
          code = 1;
          continue;
        }
        const content = vfs.readFile(abs);
        vfs.writeFile(abs.slice(0, -3), content);
        vfs.rm(abs);
        continue;
      }
      if (!vfs.exists(abs)) {
        io.err(`gzip: ${label}: No such file or directory\n`);
        code = 1;
        continue;
      }
      if (vfs.isDir(abs)) {
        io.err(`gzip: ${label} is a directory -- ignored\n`);
        code = 1;
        continue;
      }
      const content = vfs.readFile(abs);
      vfs.writeFile(abs + ".gz", content);
      if (!keep) vfs.rm(abs);
    }
    return code;
  },
};

const gunzip: CommandDef = {
  desc: "decompress .gz files",
  usage: "gunzip file.gz...",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    const files = args.filter((a) => !isFlag(a));
    if (files.length === 0) throw new ShellError("gunzip: missing file operand");
    const vfs = shell.vfs;
    let code = 0;
    for (const label of files) {
      if (!label.endsWith(".gz")) {
        io.err(`gunzip: ${label}: unknown suffix -- ignored\n`);
        code = 1;
        continue;
      }
      const abs = vfs.normalize(label);
      if (!vfs.exists(abs)) {
        io.err(`gunzip: ${label}: No such file or directory\n`);
        code = 1;
        continue;
      }
      const content = vfs.readFile(abs);
      vfs.writeFile(abs.slice(0, -3), content);
      vfs.rm(abs);
    }
    return code;
  },
};

/* ------------------------------------------------------------------ */
/* sha256sum                                                           */
/* ------------------------------------------------------------------ */

const sha256sum: CommandDef = {
  desc: "print or check SHA-256 checksums",
  usage: "sha256sum [-c] file...",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    const check = args.includes("-c") || args.includes("--check");
    const files = args.filter((a) => !isFlag(a));
    const vfs = shell.vfs;

    if (check) {
      if (files.length === 0) throw new ShellError("sha256sum: missing checksum file");
      let failed = 0;
      let ok = 0;
      for (const label of files) {
        const abs = vfs.normalize(label);
        if (!vfs.exists(abs)) {
          io.err(`sha256sum: ${label}: No such file or directory\n`);
          return 1;
        }
        for (const line of toLines(vfs.readFile(abs))) {
          const m = line.match(/^([0-9a-fA-F]{64})\s+[* ]?(.+)$/);
          if (!m) continue;
          const expected = m[1].toLowerCase();
          const targetLabel = m[2].trim();
          const targetAbs = vfs.normalize(targetLabel);
          if (!vfs.exists(targetAbs) || vfs.isDir(targetAbs)) {
            io.out(`${targetLabel}: FAILED open or read\n`);
            failed++;
            continue;
          }
          const actual = sha256Hex(vfs.readFile(targetAbs));
          if (actual === expected) {
            io.out(`${targetLabel}: OK\n`);
            ok++;
          } else {
            io.out(`${targetLabel}: FAILED\n`);
            failed++;
          }
        }
      }
      if (failed > 0) {
        io.out(`sha256sum: WARNING: ${failed} computed checksum${failed === 1 ? "" : "s"} did NOT match\n`);
        return 1;
      }
      void ok;
      return 0;
    }

    if (files.length === 0) {
      io.out(`${sha256Hex(io.stdin)}  -\n`);
      return 0;
    }
    let code = 0;
    for (const rawLabel of files) {
      for (const label of expandGlobs(vfs, rawLabel)) {
        const abs = vfs.normalize(label);
        if (!vfs.exists(abs) || vfs.isDir(abs)) {
          io.err(`sha256sum: ${label}: No such file or directory\n`);
          code = 1;
          continue;
        }
        io.out(`${sha256Hex(vfs.readFile(abs))}  ${label}\n`);
      }
    }
    return code;
  },
};

export { sha256Hex as hashText };

/* ------------------------------------------------------------------ */
/* git (small simulated repository)                                    */
/* ------------------------------------------------------------------ */

interface GitCommit {
  hash: string;
  message: string;
  branch: string;
  time: string;
  files: Record<string, string>;
}

function findRepo(shell: CommandContext["shell"]): string | null {
  const vfs = shell.vfs;
  let dir = vfs.cwd;
  while (true) {
    const gitDir = dir === "/" ? "/.git" : dir + "/.git";
    if (vfs.isDir(gitDir)) return dir;
    if (dir === "/") return null;
    dir = dir.slice(0, dir.lastIndexOf("/")) || "/";
  }
}

function readJsonFile<T>(vfs: CommandContext["shell"]["vfs"], path: string, fallback: T): T {
  try {
    if (!vfs.exists(path)) return fallback;
    return JSON.parse(vfs.readFile(path)) as T;
  } catch {
    return fallback;
  }
}

function workingTree(
  vfs: CommandContext["shell"]["vfs"],
  dir: string,
  prefix = "",
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of vfs.list(dir, true)) {
    if (prefix === "" && entry.name === ".git") continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.type === "dir") {
      Object.assign(out, workingTree(vfs, entry.path, rel));
    } else {
      out[rel] = vfs.readFile(entry.path);
    }
  }
  return out;
}

function repoBranches(vfs: CommandContext["shell"]["vfs"], root: string): string[] {
  const heads = root === "/" ? "/.git/refs/heads" : `${root}/.git/refs/heads`;
  if (!vfs.isDir(heads)) return [];
  return vfs
    .list(heads, true)
    .filter((e) => e.type === "file")
    .map((e) => e.name)
    .sort();
}

function currentBranch(vfs: CommandContext["shell"]["vfs"], root: string): string {
  const headPath = root === "/" ? "/.git/HEAD" : `${root}/.git/HEAD`;
  try {
    const m = vfs.readFile(headPath).trim().match(/^ref:\s*refs\/heads\/(.+)$/);
    return m ? m[1] : "main";
  } catch {
    return "main";
  }
}

function branchHead(
  vfs: CommandContext["shell"]["vfs"],
  root: string,
  branch: string,
): GitCommit | undefined {
  const commits = readJsonFile<GitCommit[]>(vfs, `${root}/.git/commits`, []);
  return [...commits].reverse().find((c) => c.branch === branch);
}

const git: CommandDef = {
  desc: "track changes with a small local Git repository",
  usage: "git init | status | add | commit -m msg | log | branch | checkout",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    const vfs = shell.vfs;
    const sub = args[0] ?? "";
    const rest = args.slice(1);

    if (sub === "init") {
      const cwd = vfs.cwd;
      const gitDir = cwd === "/" ? "/.git" : `${cwd}/.git`;
      if (vfs.isDir(gitDir)) {
        io.out(`Reinitialized existing Git repository in ${gitDir}/\n`);
        return 0;
      }
      vfs.mkdir(gitDir, true);
      vfs.mkdir(`${gitDir}/refs/heads`, true);
      vfs.writeFile(`${gitDir}/HEAD`, "ref: refs/heads/main\n");
      vfs.writeFile(`${gitDir}/index`, "{}");
      vfs.writeFile(`${gitDir}/commits`, "[]");
      vfs.writeFile(
        `${gitDir}/config`,
        "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n",
      );
      io.out(`Initialized empty Git repository in ${gitDir}/\n`);
      return 0;
    }

    const root = findRepo(shell);
    if (!root) {
      io.err("fatal: not a git repository (or any of the parent directories): .git\n");
      return 128;
    }
    const gitDir = root === "/" ? "/.git" : `${root}/.git`;
    const index = readJsonFile<Record<string, string>>(vfs, `${gitDir}/index`, {});
    const commits = readJsonFile<GitCommit[]>(vfs, `${gitDir}/commits`, []);
    const branch = currentBranch(vfs, root);
    const head = branchHead(vfs, root, branch);

    if (sub === "status") {
      const work = workingTree(vfs, root);
      const headFiles = head?.files ?? {};
      const staged: string[] = [];
      for (const rel of Object.keys(index).sort()) {
        if (headFiles[rel] === index[rel]) continue;
        if (headFiles[rel] === undefined) staged.push(`\tnew file:   ${rel}`);
        else if (index[rel] === undefined) staged.push(`\tdeleted:    ${rel}`);
        else staged.push(`\tmodified:   ${rel}`);
      }
      const unstaged: string[] = [];
      for (const rel of Object.keys(index).sort()) {
        if (work[rel] === undefined) {
          if (headFiles[rel] !== undefined) unstaged.push(`\tdeleted:    ${rel}`);
        } else if (work[rel] !== index[rel]) {
          unstaged.push(`\tmodified:   ${rel}`);
        }
      }
      const untracked = Object.keys(work)
        .filter((rel) => index[rel] === undefined)
        .sort();

      io.out(`On branch ${branch}\n`);
      if (staged.length === 0 && unstaged.length === 0 && untracked.length === 0) {
        if (!head) io.out("\nNo commits yet\n");
        io.out("nothing to commit, working tree clean\n");
        return 0;
      }
      if (!head) io.out("\nNo commits yet\n");
      if (staged.length > 0) {
        io.out("\nChanges to be committed:\n");
        for (const line of staged) io.out(line + "\n");
      }
      if (unstaged.length > 0) {
        io.out("\nChanges not staged for commit:\n");
        for (const line of unstaged) io.out(line + "\n");
      }
      if (untracked.length > 0) {
        io.out("\nUntracked files:\n");
        for (const rel of untracked) io.out(`\t${rel}\n`);
      }
      return 0;
    }

    if (sub === "add") {
      const targets = rest.filter((a) => a !== "-A" && a !== "--all").map((a) => a);
      const addAll = rest.length === 0 || rest.includes("-A") || rest.includes("--all") || rest.includes(".");
      const work = workingTree(vfs, root);
      const next = { ...index };
      if (addAll && (rest.length === 0 || rest.includes("-A") || rest.includes("--all") || rest.includes("."))) {
        for (const [rel, content] of Object.entries(work)) next[rel] = content;
      }
      let code = 0;
      for (const target of targets) {
        if (target === "." || target === "-A" || target === "--all") continue;
        const abs = vfs.normalize(target);
        if (abs === root || abs.startsWith(root === "/" ? "/" : root + "/")) {
          const relFromRoot = abs === root ? "" : abs.slice(root === "/" ? 1 : root.length + 1);
          if (!relFromRoot) {
            for (const [rel, content] of Object.entries(work)) next[rel] = content;
            continue;
          }
          if (work[relFromRoot] !== undefined) {
            next[relFromRoot] = work[relFromRoot];
            continue;
          }
          if (vfs.isDir(abs)) {
            const prefix = relFromRoot + "/";
            let found = false;
            for (const [rel, content] of Object.entries(work)) {
              if (rel.startsWith(prefix)) {
                next[rel] = content;
                found = true;
              }
            }
            if (found) continue;
          }
        }
        io.err(`fatal: pathspec '${target}' did not match any files\n`);
        code = 128;
      }
      vfs.writeFile(`${gitDir}/index`, JSON.stringify(next));
      return code;
    }

    if (sub === "commit") {
      let message: string | null = null;
      let stageAll = false;
      for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];
        if (arg === "-m") message = rest[++i] ?? "";
        else if (arg.startsWith("-m") && arg.length > 2) message = arg.slice(2);
        else if (arg === "-am" || arg === "-a") {
          stageAll = true;
          if (arg === "-am") message = rest[++i] ?? "";
        } else if (arg.startsWith("-am") && arg.length > 3) {
          stageAll = true;
          message = arg.slice(3);
        }
      }
      if (!message) {
        io.err("error: switch `m' requires a value\n");
        return 129;
      }
      if (stageAll) {
        const work = workingTree(vfs, root);
        for (const rel of Object.keys(index)) {
          if (work[rel] !== undefined) index[rel] = work[rel];
        }
      }
      const headFiles = head?.files ?? {};
      const changed = Object.keys(index).filter((rel) => headFiles[rel] !== index[rel]);
      if (changed.length === 0) {
        io.out(`On branch ${branch}\nnothing to commit, working tree clean\n`);
        return 1;
      }
      const snapshot: Record<string, string> = {};
      for (const rel of Object.keys(index).sort()) snapshot[rel] = index[rel];
      const hash = sha256Hex(JSON.stringify(snapshot) + message + commits.length).slice(0, 7);
      const time = new Date().toISOString().replace("T", " ").slice(0, 19) + " +0000";
      commits.push({ hash, message, branch, time, files: snapshot });
      vfs.writeFile(`${gitDir}/commits`, JSON.stringify(commits));
      vfs.writeFile(`${gitDir}/index`, JSON.stringify(index));
      vfs.writeFile(
        `${gitDir}/refs/heads/${branch}`,
        hash + "\n",
      );
      io.out(
        `[${branch}${head ? "" : " (root-commit)"} ${hash}] ${message}\n ${changed.length} file${
          changed.length === 1 ? "" : "s"
        } changed\n`,
      );
      for (const rel of changed) {
        const kind = headFiles[rel] === undefined ? "create" : "modify";
        io.out(` ${kind} mode 100644 ${rel}\n`);
      }
      return 0;
    }

    if (sub === "log") {
      if (commits.length === 0) {
        io.err(`fatal: your current branch '${branch}' does not have any commits yet\n`);
        return 128;
      }
      const ordered = [...commits].reverse();
      ordered.forEach((commit, i) => {
        if (i > 0) io.out("\n");
        const marker = commit === head ? ` (HEAD -> ${branch})` : "";
        io.out(`commit ${commit.hash}${marker}\n`);
        io.out(`Author: ${shell.user} <${shell.user}@bashquest>\n`);
        io.out(`Date:   ${commit.time}\n\n`);
        io.out(`    ${commit.message}\n`);
      });
      return 0;
    }

    if (sub === "branch") {
      const branches = repoBranches(vfs, root);
      if (branches.length === 0) branches.push(branch);
      if (rest.length === 0 || rest[0] === "-a") {
        for (const b of branches) io.out(`${b === branch ? "* " : "  "}${b}\n`);
        return 0;
      }
      if (rest[0] === "-d" || rest[0] === "-D") {
        const name = rest[1];
        if (!name) throw new ShellError("git branch: missing branch name");
        if (name === branch) {
          io.err(`error: Cannot delete branch '${name}' checked out\n`);
          return 1;
        }
        const refPath = `${gitDir}/refs/heads/${name}`;
        if (!vfs.exists(refPath)) {
          io.err(`error: branch '${name}' not found.\n`);
          return 1;
        }
        vfs.rm(refPath);
        io.out(`Deleted branch ${name}\n`);
        return 0;
      }
      const name = rest[0];
      if (!/^[A-Za-z0-9._/-]+$/.test(name)) {
        io.err(`fatal: '${name}' is not a valid branch name\n`);
        return 128;
      }
      const refPath = `${gitDir}/refs/heads/${name}`;
      if (vfs.exists(refPath)) {
        io.err(`fatal: a branch named '${name}' already exists\n`);
        return 128;
      }
      vfs.writeFile(refPath, (head?.hash ?? "") + "\n");
      return 0;
    }

    if (sub === "checkout") {
      if (rest[0] === "-b") {
        const name = rest[1];
        if (!name) throw new ShellError("git checkout: missing branch name");
        const refPath = `${gitDir}/refs/heads/${name}`;
        if (vfs.exists(refPath)) {
          io.err(`fatal: a branch named '${name}' already exists\n`);
          return 128;
        }
        vfs.writeFile(refPath, (head?.hash ?? "") + "\n");
        vfs.writeFile(`${gitDir}/HEAD`, `ref: refs/heads/${name}\n`);
        io.out(`Switched to a new branch '${name}'\n`);
        return 0;
      }
      if (rest[0] === "--") {
        const file = rest[1];
        if (!file) throw new ShellError("git checkout: missing file name");
        const abs = vfs.normalize(file);
        const rel = abs === root ? "" : abs.slice(root === "/" ? 1 : root.length + 1);
        const files = head?.files ?? {};
        if (files[rel] === undefined) {
          io.err(`error: pathspec '${file}' did not match any file(s) known to git\n`);
          return 1;
        }
        vfs.writeFile(abs, files[rel]);
        return 0;
      }
      const name = rest[0];
      if (!name) throw new ShellError("git checkout: missing branch name");
      const refPath = `${gitDir}/refs/heads/${name}`;
      if (!vfs.exists(refPath)) {
        io.err(`error: pathspec '${name}' did not match any file(s) known to git\n`);
        return 1;
      }
      vfs.writeFile(`${gitDir}/HEAD`, `ref: refs/heads/${name}\n`);
      const target = branchHead(vfs, root, name);
      if (target) {
        for (const [rel, content] of Object.entries(target.files)) {
          const dest = vfs.normalize((root === "/" ? "" : root) + "/" + rel);
          const parent = dest.slice(0, dest.lastIndexOf("/")) || "/";
          if (!vfs.exists(parent)) vfs.mkdir(parent, true);
          vfs.writeFile(dest, content);
        }
      }
      io.out(`Switched to branch '${name}'\n`);
      return 0;
    }

    io.err(`git: '${sub}' is not a git command. See 'git --help'.\n`);
    return 1;
  },
};

/* ------------------------------------------------------------------ */
/* docker (simulated containers)                                       */
/* ------------------------------------------------------------------ */

const DOCKER_LOGS = [
  "/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration",
  "/docker-entrypoint.sh: Launching /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh",
  "/docker-entrypoint.sh: Configuration complete; ready for start up",
];

function dockerImageList(shell: CommandContext["shell"], image: string): void {
  const tagged = image.includes(":") ? image : `${image}:latest`;
  if (!shell.docker.images.includes(tagged)) shell.docker.images.push(tagged);
}

function findContainer(
  shell: CommandContext["shell"],
  ref: string,
): { idx: number; name: string; id: string } | null {
  const idx = shell.docker.containers.findIndex(
    (c) => c.name === ref || c.id === ref || c.id.startsWith(ref),
  );
  if (idx === -1) return null;
  const c = shell.docker.containers[idx];
  return { idx, name: c.name, id: c.id };
}

const docker: CommandDef = {
  desc: "manage containers (simulated)",
  usage: "docker pull | images | run | ps | stop | start | rm | logs | exec",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    const sub = args[0];
    const rest = args.slice(1);
    const state = shell.docker;

    if (!sub || sub === "--help") {
      io.out("Usage: docker [OPTIONS] COMMAND\n\nCommands: pull, images, run, ps, stop, start, rm, logs, exec\n");
      return 0;
    }
    if (sub === "--version" || sub === "-v" || sub === "version") {
      io.out("Docker version 24.0.7, build afdd53b\n");
      return 0;
    }

    if (sub === "pull") {
      const image = rest.find((a) => !isFlag(a));
      if (!image) throw new ShellError("docker pull requires exactly 1 argument");
      dockerImageList(shell, image);
      const [repo, tag = "latest"] = image.includes(":") ? image.split(":") : [image, "latest"];
      io.out(`Using default tag: ${tag}\n`);
      io.out(`${tag}: Pulling from library/${repo}\n`);
      io.out(`Digest: sha256:${sha256Hex(image).slice(0, 64)}\n`);
      io.out(`Status: Downloaded newer image for ${repo}:${tag}\n`);
      return 0;
    }

    if (sub === "images") {
      emitLines(io, [
        "REPOSITORY   TAG       IMAGE ID       CREATED       SIZE",
      ]);
      for (const image of state.images) {
        const [repo, tag = "latest"] = image.includes(":") ? image.split(":") : [image, "latest"];
        io.out(
          `${repo.padEnd(12)} ${tag.padEnd(9)} ${sha256Hex(image).slice(0, 12)}   2 days ago    142MB\n`,
        );
      }
      return 0;
    }

    if (sub === "run") {
      let detached = false;
      let name: string | null = null;
      const ports: string[] = [];
      let image = "";
      const command: string[] = [];
      for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];
        if (arg === "-d" || arg === "--detach") detached = true;
        else if (arg === "--name") name = rest[++i] ?? null;
        else if (arg.startsWith("--name=")) name = arg.slice(7);
        else if (arg === "-p" || arg === "--publish") ports.push(rest[++i] ?? "");
        else if (arg.startsWith("-p") && arg.length > 2) ports.push(arg.slice(2));
        else if (arg.startsWith("--publish=")) ports.push(arg.slice(10));
        else if (arg === "-e" || arg === "--env" || arg === "-v" || arg === "--volume" || arg === "-u" || arg === "--network") {
          i++;
        } else if (arg === "-it" || arg === "-i" || arg === "-t" || arg === "--rm" || arg === "--privileged") {
          continue;
        } else if (isFlag(arg)) {
          continue;
        } else if (!image) image = arg;
        else command.push(arg);
      }
      if (!image) {
        io.err("docker: 'docker run' requires at least 1 argument.\nSee 'docker run --help'.\n");
        return 125;
      }
      dockerImageList(shell, image);
      const id = sha256Hex(`${image}-${state.containers.length}-${Date.now()}`).slice(0, 12);
      const containerName = name ?? `${image.split(":")[0]}-${state.containers.length + 1}`;
      if (state.containers.some((c) => c.name === containerName)) {
        io.err(
          `docker: Error response from daemon: Conflict. The container name "/${containerName}" is already in use.\n`,
        );
        return 125;
      }
      const mapped = ports
        .filter(Boolean)
        .map((p) => {
          const [hostPort, containerPort] = p.split(":");
          return containerPort ? `0.0.0.0:${hostPort}->${containerPort}/tcp` : `0.0.0.0:${hostPort}->${hostPort}/tcp`;
        })
        .join(", ");
      state.containers.push({
        id,
        name: containerName,
        image: image.includes(":") ? image : `${image}:latest`,
        status: detached ? "Up 2 seconds" : "Exited (0)",
        ports: mapped,
      });
      if (detached) {
        io.out(id + "\n");
      } else {
        io.out(`Container ${containerName} ran "${command.join(" ") || image}" and exited with code 0.\n`);
      }
      return 0;
    }

    if (sub === "ps") {
      const showAll = rest.includes("-a") || rest.includes("--all");
      emitLines(io, [
        "CONTAINER ID   IMAGE          COMMAND                  CREATED         STATUS         PORTS                    NAMES",
      ]);
      for (const c of state.containers) {
        if (!showAll && c.status.startsWith("Exited")) continue;
        io.out(
          `${c.id.padEnd(14)} ${c.image.padEnd(14)} "${c.image.split(":")[0]}"${" ".repeat(
            Math.max(1, 18 - c.image.split(":")[0].length),
          )} 2 seconds ago   ${c.status.padEnd(14)} ${c.ports.padEnd(24)} ${c.name}\n`,
        );
      }
      return 0;
    }

    if (sub === "stop" || sub === "start" || sub === "rm") {
      const force = rest.includes("-f") || rest.includes("--force");
      const targets = rest.filter((a) => !isFlag(a));
      if (targets.length === 0) {
        io.err(`docker ${sub} requires at least 1 argument.\n`);
        return 1;
      }
      let code = 0;
      for (const ref of targets) {
        const found = findContainer(shell, ref);
        if (!found) {
          io.err(`Error response from daemon: No such container: ${ref}\n`);
          code = 1;
          continue;
        }
        const c = state.containers[found.idx];
        if (sub === "stop") {
          c.status = "Exited (0)";
          io.out(ref + "\n");
        } else if (sub === "start") {
          c.status = "Up 2 seconds";
          io.out(ref + "\n");
        } else {
          if (!force && !c.status.startsWith("Exited")) {
            io.err(
              `Error response from daemon: You cannot remove a running container ${c.id}. Stop the container before attempting removal or force remove\n`,
            );
            code = 1;
            continue;
          }
          state.containers.splice(found.idx, 1);
          io.out(ref + "\n");
        }
      }
      return code;
    }

    if (sub === "logs") {
      const ref = rest.find((a) => !isFlag(a));
      if (!ref) throw new ShellError("docker logs requires exactly 1 argument");
      const found = findContainer(shell, ref);
      if (!found) {
        io.err(`Error response from daemon: No such container: ${ref}\n`);
        return 1;
      }
      emitLines(io, DOCKER_LOGS);
      return 0;
    }

    if (sub === "exec") {
      const operands = rest.filter((a) => !isFlag(a));
      const ref = operands[0];
      const command = operands.slice(1);
      if (!ref) throw new ShellError("docker exec requires at least 2 arguments");
      const found = findContainer(shell, ref);
      if (!found) {
        io.err(`Error response from daemon: No such container: ${ref}\n`);
        return 1;
      }
      const c = state.containers[found.idx];
      if (c.status.startsWith("Exited")) {
        io.err(`Error response from daemon: Container ${c.id} is not running\n`);
        return 1;
      }
      const cmdText = command.join(" ");
      if (cmdText.startsWith("nginx -t")) {
        io.out("nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\n");
        io.out("nginx: configuration file /etc/nginx/nginx.conf test is successful\n");
      } else if (command[0] === "ls") {
        emitLines(io, ["bin", "etc", "usr", "var", "docker-entrypoint.sh"]);
      } else {
        io.out(`root@${c.name}:/# ${cmdText || "sh"}\n`);
      }
      return 0;
    }

    io.err(`docker: '${sub}' is not a docker command.\n`);
    return 1;
  },
};

export const TOOLS_COMMANDS: Record<string, CommandDef> = {
  tar,
  gzip,
  gunzip,
  sha256sum,
  git,
  docker,
};
