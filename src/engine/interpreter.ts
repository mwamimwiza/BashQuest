import { COMMANDS } from "./commands";
import { createFixture } from "./fixtures";
import { executeScript } from "./script";
import { expandVars, parseLine } from "./parser";
import { CommandRecord, ExecResult, ShellState } from "./types";
import { HOME, HOST, USER, prettyPath } from "./vfs";

/** Create a brand new shell session with a fresh filesystem. */
export function createShell(): ShellState {
  const vfs = createFixture();
  return {
    vfs,
    user: USER,
    host: HOST,
    history: [],
    records: [],
    prevCwd: HOME,
    startedAt: Date.now(),
    remote: null,
    packages: {},
    processes: [
      { pid: 1, user: "root", cpu: 0.0, mem: 0.1, cmd: "/sbin/init" },
      { pid: 102, user: "root", cpu: 0.0, mem: 0.2, cmd: "sshd: /usr/sbin/sshd -D" },
      { pid: 220, user: USER, cpu: 0.0, mem: 0.3, cmd: "-bash" },
      { pid: 4150, user: "www-data", cpu: 0.2, mem: 0.8, cmd: "nginx: worker process" },
      { pid: 4242, user: USER, cpu: 2.4, mem: 1.2, cmd: "python3 backup.py" },
      { pid: 4300, user: USER, cpu: 0.0, mem: 0.1, cmd: "sleep 300" },
      { pid: 4399, user: "root", cpu: 0.0, mem: 0.1, cmd: "/usr/sbin/cron -f" },
      { pid: 5001, user: USER, cpu: 0.1, mem: 0.4, cmd: "/opt/tools/backup.sh" },
    ],
    docker: { images: [], containers: [] },
    editor: null,
    aliases: {},
    env: {
      HOME,
      USER,
      HOSTNAME: HOST,
      PWD: HOME,
      SHELL: "/bin/bash",
      PATH: "/usr/local/bin:/usr/bin:/bin",
      TERM: "xterm-256color",
      LANG: "en_US.UTF-8",
      EDITOR: "nano",
      "?": "0",
    },
  };
}

/** The prompt string shown before each command. */
export function formatPrompt(shell: ShellState): string {
  if (shell.editor) return `nano:${prettyPath(shell.editor.path)}> `;
  const host = shell.remote ?? shell.host;
  return `${shell.user}@${host}:${prettyPath(shell.vfs.cwd)}$ `;
}

/** Expand the first word with the alias table (a few times at most). */
function expandAlias(shell: ShellState, line: string): string {
  let out = line;
  for (let depth = 0; depth < 10; depth++) {
    const m = out.match(/^(\S+)([\s\S]*)$/);
    if (!m) break;
    const alias = shell.aliases[m[1]];
    if (!alias) break;
    out = alias + m[2];
  }
  return out;
}

/** Handle one line while the inline editor (nano) is open. */
function runEditorLine(shell: ShellState, line: string): ExecResult {
  const ed = shell.editor!;
  const result: ExecResult = {
    stdout: "",
    stderr: "",
    exitCode: 0,
    cwd: shell.vfs.cwd,
    clear: false,
    commands: ["nano"],
  };
  const pushRecord = (output: string) => {
    const record: CommandRecord = {
      line,
      cwd: shell.vfs.cwd,
      output,
      error: "",
      exitCode: 0,
      commands: ["nano"],
    };
    shell.records.push(record);
  };

  if (line === ":wq" || line === ":wq!" || line === ":x") {
    const content = ed.lines.length ? ed.lines.join("\n") + "\n" : "";
    try {
      shell.vfs.writeFile(ed.path, content);
    } catch (e) {
      result.stderr = `nano: ${(e as Error).message}\n`;
      result.exitCode = 1;
      shell.editor = null;
      shell.records.push({ ...result, line, output: "", error: result.stderr, commands: ["nano"] });
      return result;
    }
    shell.editor = null;
    result.stdout = `Saved ${ed.label}\n`;
    pushRecord(result.stdout);
    return result;
  }
  if (line === ":q!") {
    shell.editor = null;
    result.stdout = "Closed without saving.\n";
    pushRecord(result.stdout);
    return result;
  }
  if (line === ":q") {
    result.stdout = "Unsaved changes. Type :wq to save or :q! to cancel.\n";
    pushRecord(result.stdout);
    return result;
  }

  ed.lines.push(line);
  pushRecord("");
  return result;
}

/**
 * Run one command line through the interpreter.
 * Supports pipes, output redirection (> and >>), input redirection (<),
 * stderr redirection (2> and 2>>), sudo, aliases, variables and scripts.
 */
export function executeLine(shell: ShellState, rawLine: string): ExecResult {
  const line = rawLine.trim();
  const result: ExecResult = {
    stdout: "",
    stderr: "",
    exitCode: 0,
    cwd: shell.vfs.cwd,
    clear: false,
    commands: [],
  };
  if (!line) return result;

  shell.history.push(line);

  if (shell.editor) {
    return runEditorLine(shell, line);
  }

  const source = expandAlias(shell, line);

  // Variable assignment: name=value
  const assign = source.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (assign) {
    let value = assign[2].trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    shell.env[assign[1]] = expandVars(value, shell.env);
    shell.records.push({
      line,
      cwd: shell.vfs.cwd,
      output: "",
      error: "",
      exitCode: 0,
      commands: [],
    });
    result.commands = [];
    return result;
  }

  let stages;
  try {
    stages = parseLine(source);
  } catch (e) {
    result.stderr = (e as Error).message + "\n";
    result.exitCode = 2;
    shell.records.push({
      line,
      cwd: shell.vfs.cwd,
      output: "",
      error: result.stderr,
      exitCode: result.exitCode,
      commands: [],
    });
    return result;
  }

  let stdin = "";
  for (let stageIndex = 0; stageIndex < stages.length; stageIndex++) {
    const stage = stages[stageIndex];
    const isLast = stageIndex === stages.length - 1;
    const tokens = stage.tokens.map((t) => expandVars(t, shell.env));
    let cmd = tokens[0] ?? "";
    let args = tokens.slice(1);
    let asRoot = false;

    if (cmd === "sudo") {
      asRoot = true;
      while (args[0] && args[0].startsWith("-")) args.shift();
      cmd = args.shift() ?? "";
    }
    result.commands.push(cmd);
    let outBuf = "";
    let errBuf = "";

    for (const redirect of stage.redirects) {
      if (redirect.op === "<") {
        try {
          stdin = shell.vfs.readFile(shell.vfs.normalize(redirect.target), redirect.target);
        } catch (e) {
          errBuf += `bash: ${redirect.target}: ${(e as Error).message}\n`;
          result.exitCode = 1;
        }
      }
    }

    const out = (text: string) => {
      outBuf += text;
    };
    const err = (text: string) => {
      errBuf += text;
    };

    if (!cmd) {
      errBuf += "sudo: no command specified\n";
      result.exitCode = 1;
    } else if (cmd === "bash" || cmd === "sh") {
      const scriptLabel = args[0];
      if (!scriptLabel) {
        errBuf += `${cmd}: missing script file\n`;
        result.exitCode = 1;
      } else {
        const abs = shell.vfs.normalize(scriptLabel);
        if (!shell.vfs.exists(abs) || shell.vfs.isDir(abs)) {
          errBuf += `${cmd}: ${scriptLabel}: No such file or directory\n`;
          result.exitCode = 127;
        } else {
          const content = shell.vfs.readFile(abs, scriptLabel);
          result.exitCode = executeScript(shell, content, args.slice(1), { out, err });
        }
      }
    } else if (!COMMANDS[cmd] && cmd.includes("/")) {
      const abs = shell.vfs.normalize(cmd);
      if (shell.vfs.exists(abs) && shell.vfs.isFile(abs)) {
        const content = shell.vfs.readFile(abs, cmd);
        result.exitCode = executeScript(shell, content, args, { out, err });
      } else {
        errBuf += `bash: ${cmd}: No such file or directory\n`;
        result.exitCode = 127;
      }
    } else {
      const def = COMMANDS[cmd];
      if (!def) {
        errBuf += `bash: ${cmd}: command not found\n`;
        result.exitCode = 127;
      } else {
        const savedUser = shell.user;
        if (asRoot) shell.user = "root";
        try {
          result.exitCode = def.run({
            shell,
            args,
            io: { stdin, out, err },
          });
        } catch (e) {
          const message = (e as Error).message;
          errBuf += (message.startsWith(cmd + ":") ? message : `${cmd}: ${message}`) + "\n";
          result.exitCode = 1;
        } finally {
          if (asRoot) shell.user = savedUser;
        }
      }
    }

    if (cmd === "clear" && stages.length === 1) result.clear = true;

    for (const redirect of stage.redirects) {
      if (redirect.op === ">" || redirect.op === ">>") {
        if (redirect.target === "/dev/null") {
          outBuf = "";
          continue;
        }
        try {
          shell.vfs.writeFile(shell.vfs.normalize(redirect.target), outBuf, redirect.op === ">>");
          outBuf = "";
        } catch (e) {
          errBuf += `bash: ${redirect.target}: ${(e as Error).message}\n`;
          result.exitCode = 1;
        }
      }
    }

    for (const redirect of stage.redirects) {
      if (redirect.op === "2>" || redirect.op === "2>>") {
        if (redirect.target === "/dev/null") {
          errBuf = "";
          continue;
        }
        try {
          shell.vfs.writeFile(shell.vfs.normalize(redirect.target), errBuf, redirect.op === "2>>");
          errBuf = "";
        } catch (e) {
          errBuf += `bash: ${redirect.target}: ${(e as Error).message}\n`;
          result.exitCode = 1;
        }
      }
    }

    // Only the last stage writes to the terminal; earlier stages feed the pipe.
    if (isLast) result.stdout += outBuf;
    result.stderr += errBuf;
    stdin = outBuf;
  }

  shell.env.PWD = shell.vfs.cwd;
  shell.env["?"] = String(result.exitCode);
  result.cwd = shell.vfs.cwd;

  const record: CommandRecord = {
    line,
    cwd: result.cwd,
    output: result.stdout,
    error: result.stderr,
    exitCode: result.exitCode,
    commands: result.commands,
  };
  shell.records.push(record);

  return result;
}
