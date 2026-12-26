import { CommandContext, ShellError } from "./types";
import { CommandDef, emitLines, isFlag, toLines } from "./cmdutil";
import { HOME } from "./vfs";

/* ------------------------------------------------------------------ */
/* Shared network fixtures                                             */
/* ------------------------------------------------------------------ */

const HOST_IPS: Record<string, string> = {
  localhost: "127.0.0.1",
  bashquest: "192.168.1.10",
  "example.com": "93.184.216.34",
  "backup-server": "10.0.0.5",
  "google.com": "142.250.72.14",
  "archive.bashquest.local": "192.168.1.30",
  "github.com": "140.82.121.4",
};

function resolveHost(host: string): string | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host;
  return HOST_IPS[host] ?? null;
}

/* ------------------------------------------------------------------ */
/* ping                                                                */
/* ------------------------------------------------------------------ */

const ping: CommandDef = {
  desc: "test whether a host is reachable",
  usage: "ping [-c count] host",
  run: ({ args, io }) => {
    let count = 4;
    let host = "";
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-c") {
        const n = Number(args[++i]);
        if (!Number.isFinite(n) || n < 1) throw new ShellError(`ping: invalid count: '${args[i]}'`);
        count = Math.min(10, Math.floor(n));
      } else if (/^-c\d+$/.test(arg)) {
        count = Math.min(10, parseInt(arg.slice(2), 10));
      } else if (isFlag(arg)) {
        continue;
      } else host = arg;
    }
    if (!host) throw new ShellError("ping: usage error: Destination address required");
    const ip = resolveHost(host);
    if (!ip) {
      io.err(`ping: ${host}: Temporary failure in name resolution\n`);
      return 2;
    }
    io.out(`PING ${host} (${ip}) 56(84) bytes of data.\n`);
    let total = 0;
    for (let seq = 1; seq <= count; seq++) {
      const time = 10 + ((seq * 7 + host.length) % 9) + seq * 0.3;
      total += time;
      io.out(
        `64 bytes from ${host} (${ip}): icmp_seq=${seq} ttl=56 time=${time.toFixed(1)} ms\n`,
      );
    }
    const avg = total / count;
    io.out(`\n--- ${host} ping statistics ---\n`);
    io.out(`${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000}ms\n`);
    io.out(
      `rtt min/avg/max/mdev = ${(avg - 0.6).toFixed(2)}/${avg.toFixed(2)}/${(avg + 0.8).toFixed(
        2,
      )}/0.42 ms\n`,
    );
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* ip / ifconfig                                                       */
/* ------------------------------------------------------------------ */

function ipAddr(io: CommandContext["io"]): void {
  emitLines(io, [
    "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000",
    "    inet 127.0.0.1/8 scope host lo",
    "       valid_lft forever preferred_lft forever",
    "2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000",
    "    link/ether 52:54:00:12:34:56 brd ff:ff:ff:ff:ff:ff",
    "    inet 192.168.1.10/24 brd 192.168.1.255 scope global dynamic eth0",
    "       valid_lft 84210sec preferred_lft 84210sec",
  ]);
}

function ipRoute(io: CommandContext["io"]): void {
  emitLines(io, [
    "default via 192.168.1.1 dev eth0 proto dhcp metric 100",
    "192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10 metric 100",
    "10.0.0.0/24 via 192.168.1.1 dev eth0 metric 200",
  ]);
}

const ip: CommandDef = {
  desc: "show and change network configuration",
  usage: "ip addr | ip route | ip link",
  run: ({ args, io }) => {
    const sub = args[0];
    if (!sub || sub === "a" || sub === "addr" || sub === "address") {
      ipAddr(io);
      return 0;
    }
    if (sub === "r" || sub === "ro" || sub === "route") {
      ipRoute(io);
      return 0;
    }
    if (sub === "l" || sub === "link") {
      emitLines(io, [
        "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN",
        "2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP",
      ]);
      return 0;
    }
    io.err(`Object "${sub}" is unknown, try "ip link", "ip addr" or "ip route"\n`);
    return 1;
  },
};

const ifconfig: CommandDef = {
  desc: "show network interfaces (older tool)",
  usage: "ifconfig",
  run: ({ io }) => {
    emitLines(io, [
      "eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500",
      "        inet 192.168.1.10  netmask 255.255.255.0  broadcast 192.168.1.255",
      "        ether 52:54:00:12:34:56  txqueuelen 1000  (Ethernet)",
      "",
      "lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536",
      "        inet 127.0.0.1  netmask 255.0.0.0",
    ]);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* curl                                                                */
/* ------------------------------------------------------------------ */

const CURL_PAGES: Record<string, string> = {
  "example.com":
    "<!doctype html>\n<html>\n<head><title>Example Domain</title></head>\n<body>\n<h1>Example Domain</h1>\n<p>This domain is for use in examples.</p>\n</body>\n</html>\n",
  "localhost":
    "<html><head><title>BashQuest Server</title></head><body><h1>It works!</h1><p>Web server is running.</p></body></html>\n",
  "localhost:8080":
    "<html><head><title>Web Container</title></head><body><h1>Welcome to nginx!</h1></body></html>\n",
  "192.168.1.10":
    "<html><head><title>BashQuest Server</title></head><body><h1>It works!</h1></body></html>\n",
};

const curl: CommandDef = {
  desc: "fetch a web page (simulated network)",
  usage: "curl [-I] [-s] [-o file] URL",
  run: ({ shell, args, io }) => {
    let headOnly = false;
    let silent = false;
    let outFile: string | null = null;
    let url = "";
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-I" || arg === "--head") headOnly = true;
      else if (arg === "-s" || arg === "-S" || arg === "-L") silent = arg === "-s" ? true : silent;
      else if (arg === "-o" || arg === "--output") {
        const v = args[++i];
        if (v === undefined) throw new ShellError("curl: option -o requires an argument");
        outFile = v;
      } else if (arg.startsWith("-o") && arg.length > 2) outFile = arg.slice(2);
      else if (isFlag(arg)) continue;
      else url = arg;
    }
    if (!url) throw new ShellError("curl: try 'curl --help' for more information");
    const withoutScheme = url.replace(/^[a-z]+:\/\//i, "");
    const hostPort = withoutScheme.split("/")[0];
    const [host, port] = hostPort.split(":");
    const body =
      CURL_PAGES[hostPort] ??
      CURL_PAGES[host] ??
      (resolveHost(host) ? `<html><body><h1>${host}</h1><p>This page is served by ${host}.</p></body></html>\n` : null);
    if (!body) {
      io.err(`curl: (6) Could not resolve host: ${host}\n`);
      return 6;
    }
    if (port === "9999" || port === "81") {
      io.err(`curl: (7) Failed to connect to ${host} port ${port}: Connection refused\n`);
      return 7;
    }
    if (headOnly) {
      io.out(
        `HTTP/1.1 200 OK\nDate: ${new Date().toUTCString()}\nServer: nginx/1.24.0\n` +
          `Content-Type: text/html; charset=UTF-8\nContent-Length: ${body.length}\nConnection: keep-alive\n\n`,
      );
      return 0;
    }
    if (outFile) {
      shell.vfs.writeFile(shell.vfs.normalize(outFile), body);
      if (!silent) io.err(`  % Total    % Received\n100 ${String(body.length).padStart(8)} 100 ${String(body.length).padStart(8)}\n`);
      return 0;
    }
    io.out(body);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* ss / netstat / dig                                                  */
/* ------------------------------------------------------------------ */

const ss: CommandDef = {
  desc: "show listening sockets and connections",
  usage: "ss [-t] [-u] [-l] [-n] [-p]",
  run: ({ shell, args, io }) => {
    const joined = args.join(" ");
    const showUdp = joined.includes("u") || !/[tu]/.test(joined);
    const showTcp = joined.includes("t") || !/[tu]/.test(joined);
    emitLines(io, [
      "Netid State  Recv-Q Send-Q Local Address:Port   Peer Address:Port   Process",
    ]);
    if (showUdp) {
      io.out(
        'udp   UNCONN 0      0      127.0.0.53:53        0.0.0.0:*            users:(("systemd-resolve",pid=512,fd=13))\n',
      );
    }
    if (showTcp) {
      io.out(
        'tcp   LISTEN 0      128    0.0.0.0:22           0.0.0.0:*            users:(("sshd",pid=102,fd=3))\n',
      );
      io.out(
        'tcp   LISTEN 0      511    0.0.0.0:80           0.0.0.0:*            users:(("nginx",pid=4150,fd=6))\n',
      );
      if (shell.packages["docker.io"]) {
        io.out(
          'tcp   LISTEN 0      4096   0.0.0.0:2375         0.0.0.0:*            users:(("dockerd",pid=6100,fd=7))\n',
        );
      }
      io.out(
        'tcp   ESTAB  0      0      192.168.1.10:22      192.168.1.20:51422   users:(("sshd",pid=812,fd=4))\n',
      );
    }
    return 0;
  },
};

const netstat: CommandDef = {
  desc: "show network connections and listening ports",
  usage: "netstat [-t] [-u] [-l] [-n] [-p]",
  run: ({ shell, args, io }) => {
    const joined = args.join(" ");
    const showTcp = joined.includes("t") || !/[tu]/.test(joined);
    const showUdp = joined.includes("u") || !/[tu]/.test(joined);
    emitLines(io, [
      "Active Internet connections (only servers)",
      "Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name",
    ]);
    if (showUdp) {
      io.out("udp        0      0 127.0.0.53:53           0.0.0.0:*                           512/systemd-resolve\n");
    }
    if (showTcp) {
      io.out("tcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      102/sshd\n");
      io.out("tcp        0      0 0.0.0.0:80              0.0.0.0:*               LISTEN      4150/nginx\n");
      if (shell.packages["docker.io"]) {
        io.out("tcp        0      0 0.0.0.0:2375            0.0.0.0:*               LISTEN      6100/dockerd\n");
      }
      io.out("tcp        0      0 192.168.1.10:22         192.168.1.20:51422      ESTABLISHED 812/sshd\n");
    }
    return 0;
  },
};

const dig: CommandDef = {
  desc: "look up the IP address of a host name (DNS)",
  usage: "dig host",
  run: ({ args, io }) => {
    const host = args.find((a) => !isFlag(a));
    if (!host) throw new ShellError("dig: missing host name");
    const ip = resolveHost(host);
    io.out(`; <<>> DiG 9.18 <<>> ${host} <<>>\n;; global options: +cmd\n`);
    io.out(";; Got answer:\n");
    io.out(";; ->>HEADER<<- opcode: QUERY, status: ");
    if (!ip) {
      io.out("NXDOMAIN, id: 42100\n;; flags: qr rd ra; QUERY: 1, ANSWER: 0, AUTHORITY: 0\n\n");
      io.out(`;; QUESTION SECTION:\n;${host}. IN A\n`);
      return 0;
    }
    io.out("NOERROR, id: 42100\n;; flags: qr rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0\n\n");
    io.out(";; QUESTION SECTION:\n");
    io.out(`;${host}. IN A\n\n;; ANSWER SECTION:\n`);
    io.out(`${host}. 300 IN A ${ip}\n\n`);
    io.out(`;; Query time: 8 msec\n;; SERVER: 127.0.0.53#53(127.0.0.53)\n`);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* ssh / scp / ssh-keygen / ssh-copy-id                                */
/* ------------------------------------------------------------------ */

const ssh: CommandDef = {
  desc: "open a remote shell (simulated)",
  usage: "ssh [user@]host",
  run: ({ shell, args, io }) => {
    let target = "";
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-i" || arg === "-p" || arg === "-l") {
        i++;
        continue;
      }
      if (isFlag(arg)) continue;
      target = arg;
    }
    if (!target) throw new ShellError("ssh: usage: ssh [user@]hostname");
    const [userPart, hostPart] = target.includes("@") ? target.split("@", 2) : ["quest", target];
    const ip = resolveHost(hostPart);
    if (!ip) {
      io.err(`ssh: Could not resolve hostname ${hostPart}: Name or service not known\n`);
      return 255;
    }
    if (shell.remote) {
      io.err("ssh: nested remote sessions are not supported in this trainer\n");
      return 1;
    }
    io.out(
      `The authenticity of host '${hostPart} (${ip})' can't be established.\n` +
        "ED25519 key fingerprint is SHA256:BQ2vQ8x0dqXk1aExampleFingerprintOnly.\n" +
        "This key is not known by any other names.\n" +
        `${userPart}@${hostPart}'s password: \n` +
        "Welcome to BashQuest Linux 1.0 (GNU/Linux 6.1.0-quest x86_64)\n\n" +
        "Last login: Fri Dec 25 18:22:10 2026 from 192.168.1.20\n" +
        "Type exit to close the remote shell.\n",
    );
    shell.remote = hostPart;
    return 0;
  },
};

const scp: CommandDef = {
  desc: "copy files to or from a remote host (simulated)",
  usage: "scp [-r] source user@host:path",
  run: ({ shell, args, io }) => {
    const operands: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-r") continue;
      if (arg === "-i" || arg === "-P") {
        i++;
        continue;
      }
      if (isFlag(arg)) continue;
      operands.push(arg);
    }
    if (operands.length < 2) {
      io.err("usage: scp [-r] source user@host:destination\n");
      return 1;
    }
    const [source, dest] = operands;
    const remoteRe = /^([\w.-]+)@([\w.-]+):(.*)$/;
    if (remoteRe.test(source) && !remoteRe.test(dest)) {
      const m = source.match(remoteRe)!;
      io.out(`${m[3].split("/").pop() || "file"}   100%   120     0.1KB/s   00:00\n`,);
      return 0;
    }
    if (!remoteRe.test(dest)) {
      io.err(`scp: destination '${dest}' is not user@host:path\n`);
      return 1;
    }
    const labels = source.includes("*") ? [source] : [source];
    for (const label of labels) {
      const abs = shell.vfs.normalize(label);
      if (!shell.vfs.exists(abs)) {
        io.err(`scp: ${label}: No such file or directory\n`);
        return 1;
      }
      const node = shell.vfs.getNode(abs)!;
      if (node.type === "dir" && !args.includes("-r")) {
        io.err(`scp: ${label}: not a regular file\n`);
        return 1;
      }
      const size = node.type === "file" ? new TextEncoder().encode(node.content).length : 4096;
      const name = label.split("/").filter(Boolean).pop() ?? label;
      io.out(`${name}   100%   ${size}   120.5KB/s   00:00\n`);
    }
    return 0;
  },
};

const sshKeygen: CommandDef = {
  desc: "create an SSH key pair",
  usage: "ssh-keygen [-t ed25519|rsa] [-f file]",
  run: ({ shell, args, io }) => {
    let type = "ed25519";
    let file: string | null = null;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "-t") type = args[++i] ?? "ed25519";
      else if (args[i] === "-f") file = args[++i] ?? null;
      else if (args[i] === "-N" || args[i] === "-C") i++;
    }
    if (!/^[a-z0-9]+$/.test(type)) throw new ShellError(`ssh-keygen: unknown key type ${type}`);
    const label = file ?? `~/.ssh/id_${type}`;
    const abs = shell.vfs.normalize(label);
    const dir = abs.slice(0, abs.lastIndexOf("/"));
    if (!shell.vfs.exists(dir)) shell.vfs.mkdir(dir, true);
    shell.vfs.writeFile(
      abs,
      `-----BEGIN OPENSSH PRIVATE KEY-----\nBQ2vQ8x0dqXk1aExamplePrivateKeyMaterialForBashQuest\n-----END OPENSSH PRIVATE KEY-----\n`,
    );
    shell.vfs.writeFile(
      `${abs}.pub`,
      `ssh-${type} AAAAC3NzaC1lZDI1NTE5AAAAIExamplePublicKeyForBashQuest quest@bashquest\n`,
    );
    io.out("Generating public/private " + type + " key pair.\n");
    io.out(`Your identification has been saved in ${abs}\n`);
    io.out(`Your public key has been saved in ${abs}.pub\n`);
    io.out("The key fingerprint is:\n");
    io.out(`SHA256:BQ2vQ8x0dqXk1aExampleFingerprint quest@${shell.host}\n`);
    io.out("The key's randomart image is:\n");
    io.out("+--[ED25519 256]--+\n|    .o.          |\n|   o + .         |\n+----[SHA256]-----+\n");
    return 0;
  },
};

const sshCopyId: CommandDef = {
  desc: "copy your SSH public key to a remote host",
  usage: "ssh-copy-id user@host",
  run: ({ shell, args, io }) => {
    const target = args.find((a) => !isFlag(a));
    if (!target) throw new ShellError("ssh-copy-id: usage: ssh-copy-id [user@]host");
    const pub = shell.vfs.normalize(`~/.ssh/id_ed25519.pub`);
    if (!shell.vfs.exists(pub)) {
      io.err("/usr/bin/ssh-copy-id: ERROR: No identities found\n");
      return 1;
    }
    io.out(`/usr/bin/ssh-copy-id: INFO: Source of key(s) to be installed: "${pub}"\n`);
    io.out(`/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
    io.out(`Number of key(s) added: 1\n`);
    io.out(`Now try logging into the machine, with: "ssh '${target}'"\n`);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* Permissions and users                                               */
/* ------------------------------------------------------------------ */

const chmod: CommandDef = {
  desc: "change file permissions (simulated)",
  usage: "chmod MODE file...",
  run: ({ shell, args, io }) => {
    const operands = args.filter((a) => !isFlag(a) || a.startsWith("-") === false);
    const flagsAndRest = args.filter((a) => a !== "-R" && a !== "-v");
    const mode = flagsAndRest[0];
    const files = flagsAndRest.slice(1);
    if (!mode || files.length === 0) throw new ShellError("chmod: missing operand");
    if (!/^([0-7]{3,4}|[ugoa]*[+-=][rwxXst]+(,[ugoa]*[+-=][rwxXst]+)*)$/.test(mode)) {
      throw new ShellError(`chmod: invalid mode: '${mode}'`);
    }
    let code = 0;
    for (const label of files) {
      const abs = shell.vfs.normalize(label);
      if (!shell.vfs.exists(abs)) {
        io.err(`chmod: cannot access '${label}': No such file or directory\n`);
        code = 1;
      }
    }
    void operands;
    return code;
  },
};

const chown: CommandDef = {
  desc: "change file owner and group (simulated)",
  usage: "chown user[:group] file...",
  run: ({ shell, args, io }) => {
    const rest = args.filter((a) => a !== "-R" && a !== "-v");
    const owner = rest[0];
    const files = rest.slice(1);
    if (!owner || files.length === 0) throw new ShellError("chown: missing operand");
    if (shell.user !== "root") {
      io.err("chown: changing ownership: Operation not permitted\n");
      return 1;
    }
    let code = 0;
    for (const label of files) {
      if (!shell.vfs.exists(shell.vfs.normalize(label))) {
        io.err(`chown: cannot access '${label}': No such file or directory\n`);
        code = 1;
      }
    }
    return code;
  },
};

interface PasswdEntry {
  name: string;
  uid: number;
  gid: number;
  gecos: string;
  home: string;
  shell: string;
}

function readPasswd(ctx: CommandContext): { lines: string[]; entries: PasswdEntry[] } {
  const content = ctx.shell.vfs.readFile("/etc/passwd");
  const lines = toLines(content);
  const entries: PasswdEntry[] = [];
  for (const line of lines) {
    const p = line.split(":");
    if (p.length < 7) continue;
    entries.push({
      name: p[0],
      uid: parseInt(p[2], 10),
      gid: parseInt(p[3], 10),
      gecos: p[4],
      home: p[5],
      shell: p[6],
    });
  }
  return { lines, entries };
}

function writePasswd(ctx: CommandContext, lines: string[]): void {
  ctx.shell.vfs.writeFile("/etc/passwd", lines.join("\n") + "\n");
}

function readGroup(ctx: CommandContext): string[] {
  return toLines(ctx.shell.vfs.readFile("/etc/group"));
}

function writeGroup(ctx: CommandContext, lines: string[]): void {
  ctx.shell.vfs.writeFile("/etc/group", lines.join("\n") + "\n");
}

function userGroups(ctx: CommandContext, user: PasswdEntry): { gid: number; name: string; members: string[] }[] {
  const result: { gid: number; name: string; members: string[] }[] = [];
  for (const line of readGroup(ctx)) {
    const [name, , gidText, memberText = ""] = line.split(":");
    const members = memberText ? memberText.split(",").filter(Boolean) : [];
    const gid = parseInt(gidText, 10);
    if (members.includes(user.name) || gid === user.gid) {
      result.push({ gid, name, members });
    }
  }
  return result;
}

const useradd: CommandDef = {
  desc: "create a new user account",
  usage: "useradd [-m] [-s shell] username",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    if (shell.user !== "root") {
      io.err("useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.\n");
      return 1;
    }
    let createHome = false;
    let loginShell = "/bin/bash";
    let username = "";
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-m" || arg === "--create-home") createHome = true;
      else if (arg === "-s") loginShell = args[++i] ?? "/bin/bash";
      else if (arg === "-G" || arg === "-g" || arg === "-u" || arg === "-d" || arg === "-c") i++;
      else if (isFlag(arg)) continue;
      else username = arg;
    }
    if (!username) throw new ShellError("useradd: missing username");
    if (!/^[a-z_][a-z0-9_-]*$/.test(username)) {
      io.err(`useradd: invalid user name '${username}'\n`);
      return 1;
    }
    const { lines, entries } = readPasswd(ctx);
    if (entries.some((e) => e.name === username)) {
      io.err(`useradd: user '${username}' already exists\n`);
      return 9;
    }
    const nextUid = entries.reduce((max, e) => Math.max(max, e.uid), 999) + 1;
    lines.push(
      `${username}:x:${nextUid}:${nextUid}:${username}:${HOME.replace("quest", username)}:${loginShell}`,
    );
    writePasswd(ctx, lines);
    const groupLines = readGroup(ctx);
    groupLines.push(`${username}:x:${nextUid}:`);
    writeGroup(ctx, groupLines);
    const home = HOME.replace("quest", username);
    if (createHome) shell.vfs.mkdir(home, true);
    return 0;
  },
};

const usermod: CommandDef = {
  desc: "change a user account (groups, shell)",
  usage: "usermod [-aG groups] [-s shell] username",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    if (shell.user !== "root") {
      io.err("usermod: Permission denied.\nusermod: cannot lock /etc/passwd; try again later.\n");
      return 1;
    }
    let appendGroups = false;
    let groupList: string | null = null;
    let newShell: string | null = null;
    let username = "";
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-aG") {
        appendGroups = true;
        groupList = args[++i] ?? "";
      } else if (arg === "-G") {
        appendGroups = false;
        groupList = args[++i] ?? "";
      } else if (arg === "-s") {
        newShell = args[++i] ?? null;
      } else if (arg === "-d" || arg === "-g" || arg === "-u" || arg === "-c") {
        i++;
      } else if (isFlag(arg)) continue;
      else username = arg;
    }
    if (!username) throw new ShellError("usermod: missing username");
    const { lines, entries } = readPasswd(ctx);
    const user = entries.find((e) => e.name === username);
    if (!user) {
      io.err(`usermod: user '${username}' does not exist\n`);
      return 6;
    }
    if (newShell) {
      for (let i = 0; i < lines.length; i++) {
        const p = lines[i].split(":");
        if (p[0] === username) {
          p[6] = newShell;
          lines[i] = p.join(":");
        }
      }
      writePasswd(ctx, lines);
    }
    if (groupList !== null) {
      const groups = groupList.split(",").map((g) => g.trim()).filter(Boolean);
      const groupLines = readGroup(ctx);
      for (const groupName of groups) {
        const idx = groupLines.findIndex((l) => l.split(":")[0] === groupName);
        if (idx === -1) {
          io.err(`usermod: group '${groupName}' does not exist\n`);
          return 6;
        }
        const p = groupLines[idx].split(":");
        const members = (p[3] ?? "").split(",").filter(Boolean);
        if (!members.includes(username)) {
          members.push(username);
        }
        p[3] = appendGroups ? members.join(",") : members.join(",");
        groupLines[idx] = p.join(":");
      }
      writeGroup(ctx, groupLines);
    }
    return 0;
  },
};

const groupadd: CommandDef = {
  desc: "create a new group",
  usage: "groupadd name",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    if (shell.user !== "root") {
      io.err("groupadd: Permission denied.\n");
      return 1;
    }
    const name = args.find((a) => !isFlag(a));
    if (!name) throw new ShellError("groupadd: missing group name");
    if (!/^[a-z_][a-z0-9_-]*$/.test(name)) {
      io.err(`groupadd: '${name}' is not a valid group name\n`);
      return 2;
    }
    const lines = readGroup(ctx);
    if (lines.some((l) => l.split(":")[0] === name)) {
      io.err(`groupadd: group '${name}' already exists\n`);
      return 9;
    }
    const maxGid = lines.reduce((max, l) => {
      const n = parseInt(l.split(":")[2], 10);
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 1000);
    lines.push(`${name}:x:${maxGid + 1}:`);
    writeGroup(ctx, lines);
    return 0;
  },
};

const userdel: CommandDef = {
  desc: "remove a user account",
  usage: "userdel [-r] username",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    if (shell.user !== "root") {
      io.err("userdel: Permission denied.\n");
      return 1;
    }
    const removeHome = args.includes("-r");
    const username = args.find((a) => !isFlag(a));
    if (!username) throw new ShellError("userdel: missing username");
    if (username === "quest" || username === "root") {
      io.err(`userdel: cannot remove the current user '${username}'\n`);
      return 1;
    }
    const { lines, entries } = readPasswd(ctx);
    const user = entries.find((e) => e.name === username);
    if (!user) {
      io.err(`userdel: user '${username}' does not exist\n`);
      return 6;
    }
    writePasswd(
      ctx,
      lines.filter((l) => l.split(":")[0] !== username),
    );
    const groupLines = readGroup(ctx).map((line) => {
      const p = line.split(":");
      if (p.length < 4) return line;
      p[3] = p[3].split(",").filter((m) => m !== username).join(",");
      return p.join(":");
    });
    writeGroup(ctx, groupLines);
    if (removeHome && shell.vfs.exists(user.home)) {
      shell.vfs.rm(user.home, true);
    }
    return 0;
  },
};

const passwd: CommandDef = {
  desc: "change a user password (simulated)",
  usage: "passwd [username]",
  run: ({ shell, args, io }) => {
    const target = args.find((a) => !isFlag(a)) ?? shell.user;
    if (target !== shell.user && shell.user !== "root") {
      io.err("passwd: You may not view or modify password information for other users.\n");
      return 1;
    }
    io.out("New password: \nRetype new password: \npasswd: password updated successfully\n");
    return 0;
  },
};

const idCmd: CommandDef = {
  desc: "print user and group ids",
  usage: "id [username]",
  run: (ctx) => {
    const target = ctx.args.find((a) => !isFlag(a)) ?? ctx.shell.user;
    const { entries } = readPasswd(ctx);
    const user = entries.find((e) => e.name === target);
    if (!user) {
      ctx.io.err(`id: '${target}': no such user\n`);
      return 1;
    }
    const groups = userGroups(ctx, user);
    const primary = groups.find((g) => g.gid === user.gid);
    const groupText = groups.map((g) => `${g.gid}(${g.name})`).join(",");
    ctx.io.out(
      `uid=${user.uid}(${user.name}) gid=${user.gid}(${primary?.name ?? user.gid}) groups=${groupText}\n`,
    );
    return 0;
  },
};

const groups: CommandDef = {
  desc: "print the groups a user belongs to",
  usage: "groups [username]",
  run: (ctx) => {
    const target = ctx.args.find((a) => !isFlag(a)) ?? ctx.shell.user;
    const { entries } = readPasswd(ctx);
    const user = entries.find((e) => e.name === target);
    if (!user) {
      ctx.io.err(`groups: '${target}': no such user\n`);
      return 1;
    }
    const names = userGroups(ctx, user).map((g) => g.name);
    ctx.io.out(`${target} : ${names.join(" ")}\n`);
    return 0;
  },
};

const who: CommandDef = {
  desc: "show who is logged in",
  usage: "who",
  run: ({ io }) => {
    io.out("quest    pts/0        2026-12-26 09:12 (192.168.1.20)\n");
    io.out("ada      pts/1        2026-12-26 08:40 (192.168.1.31)\n");
    return 0;
  },
};

const last: CommandDef = {
  desc: "show recent logins",
  usage: "last",
  run: ({ io }) => {
    emitLines(io, [
      "quest    pts/0        192.168.1.20     Sat Dec 26 09:12   still logged in",
      "ada      pts/1        192.168.1.31     Sat Dec 26 08:40   still logged in",
      "grace    pts/0        192.168.1.22     Fri Dec 25 17:05 - 18:20  (01:15)",
      "reboot   system boot  6.1.0-quest      Fri Dec 25 09:00   still running",
    ]);
    return 0;
  },
};

export const NET_COMMANDS: Record<string, CommandDef> = {
  ping,
  ip,
  ifconfig,
  curl,
  ss,
  netstat,
  dig,
  ssh,
  scp,
  "ssh-keygen": sshKeygen,
  "ssh-copy-id": sshCopyId,
  chmod,
  chown,
  useradd,
  usermod,
  userdel,
  groupadd,
  passwd,
  id: idCmd,
  groups,
  who,
  last,
};
