import { ShellState } from "./types";
import { executeLine } from "./interpreter";

interface ScriptIO {
  out: (text: string) => void;
  err: (text: string) => void;
}

/**
 * Run the lines of a shell script inside the current shell.
 * Supports comments, assignments, plain commands, positional arguments
 * ($1, $2, $#) and simple "for NAME in ITEMS; do ... done" loops.
 */
export function executeScript(
  shell: ShellState,
  content: string,
  scriptArgs: string[],
  io: ScriptIO,
): number {
  const keys = ["#", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const saved: Record<string, string | undefined> = {};
  for (const k of keys) saved[k] = shell.env[k];
  shell.env["#"] = String(scriptArgs.length);
  for (let n = 1; n <= 9; n++) {
    const value = scriptArgs[n - 1];
    if (value === undefined) delete shell.env[String(n)];
    else shell.env[String(n)] = value;
  }

  // Replace positional arguments in a line before it runs.
  const positional = (text: string) =>
    text.replace(/\$([1-9#])/g, (_, name: string) => shell.env[name] ?? "");

  let code = 0;
  try {
    const lines = content.split("\n");
    let i = 0;
    while (i < lines.length) {
      const raw = lines[i].trim();
      i++;
      if (!raw || raw.startsWith("#")) continue;

      const loop = raw.match(
        /^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.*?)(?:;\s*do\b|\bdo\b)(.*)$/,
      );
      if (loop) {
        const varName = loop[1];
        const items = positional(loop[2]).trim().split(/\s+/).filter(Boolean);
        const rest = loop[3].trim();
        let body: string[] = [];
        const inlineDone = rest.search(/;\s*done\b|^done\b/);
        if (inlineDone >= 0) {
          const bodyText = rest.slice(0, inlineDone).trim().replace(/;$/, "").trim();
          if (bodyText) body = bodyText.split(";").map((s) => s.trim()).filter(Boolean);
        } else {
          if (rest) body.push(rest);
          while (i < lines.length) {
            const l = lines[i].trim();
            i++;
            if (!l || l.startsWith("#")) continue;
            if (/^done\b/.test(l) || /;\s*done\s*$/.test(l)) {
              const cleaned = l
                .replace(/;\s*done\s*$/, "")
                .replace(/^done\b;?\s*/, "")
                .trim();
              if (cleaned) body.push(cleaned.replace(/;\s*$/, ""));
              break;
            }
            body.push(l);
          }
        }

        const savedVar = shell.env[varName];
        for (const item of items) {
          shell.env[varName] = item;
          for (const stmt of body) {
            const res = executeLine(shell, positional(stmt));
            io.out(res.stdout);
            io.err(res.stderr);
            code = res.exitCode;
          }
        }
        if (savedVar === undefined) delete shell.env[varName];
        else shell.env[varName] = savedVar;
        continue;
      }

      const res = executeLine(shell, positional(raw));
      io.out(res.stdout);
      io.err(res.stderr);
      code = res.exitCode;
    }
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete shell.env[k];
      else shell.env[k] = saved[k]!;
    }
  }
  return code;
}
