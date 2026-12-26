import { CommandContext, ShellError } from "./types";
import { CommandDef, emitLines, humanSize, isFlag } from "./cmdutil";

/* ------------------------------------------------------------------ */
/* Packages                                                            */
/* ------------------------------------------------------------------ */

export const PACKAGE_CATALOG: Record<string, { version: string; desc: string }> = {
  nginx: { version: "1.24.0", desc: "small, powerful, scalable web/proxy server" },
  curl: { version: "8.5.0", desc: "command line tool for transferring data with URL syntax" },
  vim: { version: "9.1.0", desc: "Vi IMproved - enhanced vi editor" },
  git: { version: "2.43.0", desc: "fast, scalable, distributed revision control system" },
  htop: { version: "3.3.0", desc: "interactive processes viewer" },
  tmux: { version: "3.3a", desc: "terminal multiplexer" },
  "openssh-server": { version: "9.6p1", desc: "secure shell (SSH) server, for secure access" },
  "docker.io": { version: "24.0.7", desc: "Linux container runtime" },
  python3: { version: "3.12.1", desc: "interactive high-level object-oriented language" },
  tree: { version: "2.1.1", desc: "displays an indented directory tree" },
  jq: { version: "1.7.1", desc: "lightweight and flexible command-line JSON processor" },
  ufw: { version: "0.36.2", desc: "program for managing a netfilter firewall" },
};

function aptRootCheck(ctx: CommandContext): boolean {
  if (ctx.shell.user === "root") return true;
  ctx.io.err(
    "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\n" +
      "E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n",
  );
  return false;
}

const apt: CommandDef = {
  desc: "manage packages (update, install, remove, list, search)",
  usage: "apt update | install <pkg> | remove <pkg> | list --installed | search <term> | upgrade",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    const sub = args[0];
    if (!sub) {
      io.err("apt: missing command. Try: apt update | install <pkg> | list --installed\n");
      return 1;
    }
    const names = args.slice(1).filter((a) => !isFlag(a));

    switch (sub) {
      case "update": {
        if (!aptRootCheck(ctx)) return 100;
        io.out(
          "Hit:1 http://archive.bashquest.local/stable bookworm InRelease\n" +
            "Get:2 http://security.bashquest.local stable-security InRelease [48.2 kB]\n" +
            "Reading package lists... Done\n" +
            "Building dependency tree... Done\n" +
            "All packages are up to date.\n",
        );
        return 0;
      }
      case "upgrade": {
        if (!aptRootCheck(ctx)) return 100;
        io.out(
          "Reading package lists... Done\n" +
            "Building dependency tree... Done\n" +
            "Calculating upgrade... Done\n" +
            "0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n",
        );
        return 0;
      }
      case "install": {
        if (!aptRootCheck(ctx)) return 100;
        if (names.length === 0) {
          io.err("E: Unable to locate package\n");
          return 100;
        }
        let code = 0;
        const fresh: string[] = [];
        const already: string[] = [];
        const missing: string[] = [];
        for (const name of names) {
          if (shell.packages[name]) already.push(name);
          else if (PACKAGE_CATALOG[name]) fresh.push(name);
          else missing.push(name);
        }
        for (const name of missing) {
          io.err(`E: Unable to locate package ${name}\n`);
          code = 100;
        }
        if (fresh.length > 0) {
          io.out("Reading package lists... Done\nBuilding dependency tree... Done\n");
          io.out("The following NEW packages will be installed:\n");
          for (const name of fresh) io.out(`  ${name}\n`);
          io.out(
            `0 upgraded, ${fresh.length} newly installed, 0 to remove and 0 not upgraded.\n`,
          );
          for (const name of fresh) {
            const info = PACKAGE_CATALOG[name];
            io.out(`Unpacking ${name} (${info.version}) ...\n`);
            io.out(`Setting up ${name} (${info.version}) ...\n`);
            shell.packages[name] = info.version;
          }
        }
        for (const name of already) {
          io.out(`${name} is already the newest version (${shell.packages[name]}).\n`);
        }
        return code;
      }
      case "remove":
      case "purge": {
        if (!aptRootCheck(ctx)) return 100;
        if (names.length === 0) {
          io.err("E: Unable to locate package\n");
          return 100;
        }
        let code = 0;
        for (const name of names) {
          if (!shell.packages[name]) {
            io.err(`E: Package '${name}' is not installed, so not removed\n`);
            code = 100;
            continue;
          }
          io.out("Reading package lists... Done\nBuilding dependency tree... Done\n");
          io.out(`The following packages will be REMOVED:\n  ${name}\n`);
          io.out(`Removing ${name} (${shell.packages[name]}) ...\n`);
          delete shell.packages[name];
        }
        return code;
      }
      case "list": {
        const installedOnly = args.includes("--installed") || args.includes("--installed".replace("--", "-"));
        const filter = names[0];
        const installed = Object.entries(shell.packages);
        io.out("Listing... Done\n");
        if (installed.length === 0) {
          if (installedOnly) io.out("(no packages installed yet)\n");
          return 0;
        }
        for (const [name, version] of installed) {
          if (filter && !name.includes(filter)) continue;
          io.out(`${name}/stable,now ${version} amd64 [installed]\n`);
        }
        return 0;
      }
      case "search": {
        const term = (names[0] ?? "").toLowerCase();
        if (!term) {
          io.err("E: You must give at least one search pattern\n");
          return 100;
        }
        for (const [name, info] of Object.entries(PACKAGE_CATALOG)) {
          if (name.includes(term) || info.desc.toLowerCase().includes(term)) {
            io.out(`${name}/stable ${info.version} amd64\n  ${info.desc}\n`);
          }
        }
        return 0;
      }
      case "show": {
        const name = names[0];
        const info = name ? PACKAGE_CATALOG[name] : undefined;
        if (!name || !info) {
          io.err(`E: No packages found\n`);
          return 100;
        }
        io.out(
          `Package: ${name}\nVersion: ${info.version}\nPriority: optional\n` +
            `Section: admin\nMaintainer: BashQuest Maintainers\nDescription: ${info.desc}\n`,
        );
        return 0;
      }
      default:
        io.err(`E: Invalid operation ${sub}\n`);
        return 100;
    }
  },
};

const dpkg: CommandDef = {
  desc: "inspect installed Debian packages",
  usage: "dpkg -l",
  run: ({ shell, args, io }) => {
    if (args.includes("-l") || args.includes("--list")) {
      io.out("Desired=Unknown/Install/Remove/Purge/Hold\n");
      io.out("| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n");
      io.out("||/ Name           Version      Architecture Description\n");
      io.out("+++-==============-============-============-=================================\n");
      io.out("ii  base-files     12.4         amd64        BashQuest base system files\n");
      io.out("ii  bash           5.2.15       amd64        GNU Bourne Again SHell\n");
      for (const [name, version] of Object.entries(shell.packages)) {
        io.out(
          `ii  ${name.padEnd(14)} ${version.padEnd(12)} ${"amd64".padEnd(12)} ${PACKAGE_CATALOG[name]?.desc ?? ""}\n`,
        );
      }
      return 0;
    }
    if (args.includes("-i")) {
      const file = args[args.indexOf("-i") + 1];
      if (!file || !shell.vfs.exists(shell.vfs.normalize(file))) {
        io.err(`dpkg: error: cannot access archive '${file ?? ""}': No such file or directory\n`);
        return 2;
      }
      io.out(`Selecting previously unselected package ${file}.\n`);
      io.out(`(Reading database ... 18234 files and directories currently installed.)\n`);
      io.err("dpkg: this trainer only supports packages from apt.\n");
      return 1;
    }
    io.err("dpkg: use `dpkg -l` to list installed packages\n");
    return 2;
  },
};

/* ------------------------------------------------------------------ */
/* Disk & resources                                                    */
/* ------------------------------------------------------------------ */

function subtreeSize(ctx: CommandContext, absPath: string): number {
  const vfs = ctx.shell.vfs;
  const node = vfs.getNode(absPath);
  if (!node) return 0;
  if (node.type === "file") return new TextEncoder().encode(node.content).length;
  let total = 4096;
  for (const entry of vfs.list(absPath, true)) {
    total += subtreeSize(ctx, entry.path);
  }
  return total;
}

const df: CommandDef = {
  desc: "report filesystem disk space usage",
  usage: "df [-h]",
  run: ({ args, io }) => {
    const human = args.some((a) => isFlag(a) && a.includes("h"));
    io.out("Filesystem      Size  Used Avail Use% Mounted on\n");
    if (human) {
      io.out("/dev/sda1        50G   18G   30G  38% /\n");
      io.out("tmpfs           2.0G   12M  2.0G   1% /run\n");
      io.out("/dev/sda2       200G   64G  126G  34% /home\n");
    } else {
      io.out("/dev/sda1     52428800 18874368 31457280  38% /\n");
      io.out("tmpfs          2097152    12288  2084864   1% /run\n");
      io.out("/dev/sda2    209715200 67108864 132120576  34% /home\n");
    }
    return 0;
  },
};

const du: CommandDef = {
  desc: "estimate file and directory space usage",
  usage: "du [-s] [-h] [-a] [path...]",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    let summary = false;
    let human = false;
    let all = false;
    const operands: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[shac]+$/.test(arg)) {
        if (arg.includes("s")) summary = true;
        if (arg.includes("h")) human = true;
        if (arg.includes("a")) all = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`du: invalid option -- '${arg.slice(1)}'`);
      } else operands.push(arg);
    }
    const labels = operands.length ? operands : ["."];
    const vfs = shell.vfs;
    const format = (bytes: number) =>
      human ? humanSize(bytes) : String(Math.max(1, Math.ceil(bytes / 1024)));
    let code = 0;
    for (const label of labels) {
      const abs = vfs.normalize(label);
      const node = vfs.getNode(abs);
      if (!node) {
        io.err(`du: cannot access '${label}': No such file or directory\n`);
        code = 1;
        continue;
      }
      if (summary || node.type === "file") {
        io.out(`${format(subtreeSize(ctx, abs))}\t${label}\n`);
        continue;
      }
      const rows: { label: string; size: number }[] = [];
      const walk = (dirAbs: string, dirLabel: string) => {
        for (const entry of vfs.list(dirAbs, true)) {
          if (entry.type === "dir") {
            rows.push({ label: `${dirLabel}/${entry.name}`, size: subtreeSize(ctx, entry.path) });
            walk(entry.path, `${dirLabel}/${entry.name}`);
          } else if (all) {
            rows.push({
              label: `${dirLabel}/${entry.name}`,
              size: new TextEncoder().encode(vfs.readFile(entry.path)).length,
            });
          }
        }
      };
      walk(abs, label);
      rows.push({ label, size: subtreeSize(ctx, abs) });
      for (const row of rows) io.out(`${format(row.size)}\t${row.label}\n`);
    }
    return code;
  },
};

const free: CommandDef = {
  desc: "show memory usage",
  usage: "free [-h]",
  run: ({ args, io }) => {
    const human = args.some((a) => isFlag(a) && a.includes("h"));
    if (human) {
      io.out("               total        used        free      shared  buff/cache   available\n");
      io.out("Mem:            16Gi       5.2Gi       3.1Gi       210Mi       7.7Gi        10Gi\n");
      io.out("Swap:          2.0Gi          0B       2.0Gi\n");
    } else {
      io.out("               total        used        free      shared  buff/cache   available\n");
      io.out("Mem:        16384000     5452595     3250586      215040     8072180    10485760\n");
      io.out("Swap:        2097152           0     2097152\n");
    }
    return 0;
  },
};

const lsblk: CommandDef = {
  desc: "list block devices (disks and partitions)",
  usage: "lsblk",
  run: ({ io }) => {
    emitLines(io, [
      "NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS",
      "sda      8:0    0  256G  0 disk",
      "├─sda1   8:1    0   50G  0 part /",
      "├─sda2   8:2    0  200G  0 part /home",
      "└─sda3   8:3    0    6G  0 part [SWAP]",
      "sr0     11:0    1 1024M  0 rom",
    ]);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* Processes                                                           */
/* ------------------------------------------------------------------ */

function psAux(shell: CommandContext["shell"], io: CommandContext["io"]) {
  io.out("USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n");
  for (const p of shell.processes) {
    io.out(
      `${p.user.padEnd(8)} ${String(p.pid).padStart(5)} ${p.cpu.toFixed(1).padStart(4)} ${p.mem
        .toFixed(1)
        .padStart(4)} ${String(120000 + p.pid * 37).padStart(6)} ${String(4000 + p.pid * 9).padStart(
        5,
      )} ?        S    09:00 ${String(Math.floor(p.pid / 600)).padStart(4)}:${String(p.pid % 60).padStart(
        2,
        "0",
      )} ${p.cmd}\n`,
    );
  }
}

const ps: CommandDef = {
  desc: "list running processes",
  usage: "ps [aux | -ef]",
  run: ({ shell, args, io }) => {
    const joined = args.join(" ");
    if (joined.includes("aux") || joined.includes("-A")) {
      psAux(shell, io);
      return 0;
    }
    if (/-e/.test(joined) || /-ef/.test(joined)) {
      io.out("UID        PID  PPID  C STIME TTY          TIME CMD\n");
      for (const p of shell.processes) {
        const ppid = p.pid === 1 ? 0 : p.pid < 1000 ? 1 : 220;
        io.out(
          `${p.user.padEnd(8)} ${String(p.pid).padStart(5)} ${String(ppid).padStart(5)}  0 09:00 ?        ${String(
            Math.floor(p.pid / 600),
          ).padStart(4)}:${String(p.pid % 60).padStart(2, "0")} ${p.cmd}\n`,
        );
      }
      return 0;
    }
    emitLines(io, [
      "  PID TTY          TIME CMD",
      "  220 pts/0    00:00:00 bash",
      "  610 pts/0    00:00:00 ps",
    ]);
    return 0;
  },
};

const top: CommandDef = {
  desc: "show a live snapshot of system usage and processes",
  usage: "top",
  run: ({ shell, io }) => {
    emitLines(io, [
      "top - 09:30:00 up 3 days,  4:12,  1 user,  load average: 0.15, 0.10, 0.05",
      `Tasks: ${shell.processes.length} total,   1 running,   ${shell.processes.length - 1} sleeping,   0 stopped,   0 zombie`,
      "%Cpu(s):  1.2 us,  0.3 sy,  0.0 ni, 98.2 id,  0.3 wa",
      "MiB Mem :  16000.0 total,   3120.4 free,   5200.2 used,   7679.4 buff/cache",
      "MiB Swap:   2048.0 total,   2048.0 free,      0.0 used.  10200.1 avail Mem",
      "",
      "  PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND",
    ]);
    const sorted = [...shell.processes].sort((a, b) => b.cpu - a.cpu);
    for (const p of sorted) {
      const name = p.cmd.split(" ")[0].split("/").pop() ?? p.cmd;
      io.out(
        `${String(p.pid).padStart(5)} ${p.user.padEnd(8)}  20   0 ${String(200000 + p.pid * 31).padStart(
          7,
        )} ${String(4000 + p.pid * 9).padStart(6)} ${String(1200 + p.pid).padStart(6)} S ${p.cpu
          .toFixed(1)
          .padStart(5)} ${p.mem.toFixed(1).padStart(5)} ${String(
          Math.floor(p.pid / 600),
        ).padStart(4)}:${String(p.pid % 60).padStart(2, "0")}.00 ${name}\n`,
      );
    }
    io.out("\n(top prints one snapshot and exits in this trainer.)\n");
    return 0;
  },
};

const kill: CommandDef = {
  desc: "send a signal to a process by PID",
  usage: "kill [-9] PID...",
  run: ({ shell, args, io }) => {
    const pids: number[] = [];
    for (const arg of args) {
      if (isFlag(arg)) continue;
      const n = Number(arg);
      if (!Number.isFinite(n)) {
        io.err(`kill: ${arg}: arguments must be process or job IDs\n`);
        return 1;
      }
      pids.push(Math.floor(n));
    }
    if (pids.length === 0) throw new ShellError("kill: usage: kill [-9] pid");
    let code = 0;
    for (const pid of pids) {
      const idx = shell.processes.findIndex((p) => p.pid === pid);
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

const pkill: CommandDef = {
  desc: "stop processes by name",
  usage: "pkill name",
  run: ({ shell, args, io }) => {
    const name = args.find((a) => !isFlag(a));
    if (!name) throw new ShellError("pkill: missing process name");
    const before = shell.processes.length;
    shell.processes = shell.processes.filter((p) => !p.cmd.includes(name));
    if (shell.processes.length === before) {
      io.err(`pkill: no process found matching '${name}'\n`);
      return 1;
    }
    return 0;
  },
};

const lsof: CommandDef = {
  desc: "list open files and network sockets",
  usage: "lsof [-i] [file]",
  run: ({ shell, args, io }) => {
    io.out("COMMAND    PID   USER   FD   TYPE DEVICE SIZE/OFF NODE NAME\n");
    const query = args.find((a) => !isFlag(a)) ?? "";
    const rows: [string, number, string, string, string, string][] = [
      ["sshd", 102, "root", "3u", "IPv4", "TCP *:22 (LISTEN)"],
      ["nginx", 4150, "www-data", "6u", "IPv4", "TCP *:80 (LISTEN)"],
      ["systemd-resolve", 512, "systemd-resolve", "13u", "IPv4", "UDP 127.0.0.53:53"],
      ["sshd", 812, "quest", "4u", "IPv4", "TCP 192.168.1.10:22->192.168.1.20:51422 (ESTABLISHED)"],
      ["python3", 4242, "quest", "3r", "REG", "/home/quest/logs/app.log"],
    ];
    for (const [cmd, pid, user, fd, type, name] of rows) {
      if (query && !name.includes(query) && cmd !== query) continue;
      io.out(
        `${cmd.padEnd(9)} ${String(pid).padStart(5)} ${user.padEnd(7)} ${fd.padEnd(4)} ${type.padEnd(4)} 0t0       ${name}\n`,
      );
    }
    void shell;
    return 0;
  },
};

export const SYSTEM_COMMANDS: Record<string, CommandDef> = {
  apt,
  "apt-get": apt,
  dpkg,
  df,
  du,
  free,
  lsblk,
  ps,
  top,
  kill,
  pkill,
  lsof,
};
