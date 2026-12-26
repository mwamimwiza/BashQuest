import { CommandContext, ShellError } from "./types";
import { CommandDef, emitLines, inputs, isFlag, toLines } from "./cmdutil";

/* ------------------------------------------------------------------ */
/* sed                                                                 */
/* ------------------------------------------------------------------ */

interface SedStmt {
  kind: "sub" | "del" | "print" | "quit";
  re?: RegExp;
  rep?: string;
  global?: boolean;
  start?: number; // line number, -1 for last line ($)
  end?: number;
  addrRe?: RegExp;
}

function unescapeDelim(text: string, delim: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && i + 1 < text.length) {
      const next = text[i + 1];
      if (next === delim) {
        out += delim;
        i++;
        continue;
      }
      if (next === "n") {
        out += "\n";
        i++;
        continue;
      }
      if (next === "t") {
        out += "\t";
        i++;
        continue;
      }
      out += next;
      i++;
      continue;
    }
    out += text[i];
  }
  return out;
}

function parseAddress(text: string): { start?: number; end?: number; addrRe?: RegExp } {
  const t = text.trim();
  if (!t) return {};
  const reMatch = t.match(/^\/(.+)\/$/);
  if (reMatch) return { addrRe: new RegExp(reMatch[1]) };
  const num = (v: string) => (v === "$" ? -1 : parseInt(v, 10));
  const range = t.match(/^(\d+|\$)(?:,(\d+|\$))?$/);
  if (range) {
    return { start: num(range[1]), end: range[2] !== undefined ? num(range[2]) : undefined };
  }
  return {};
}

function parseSedScript(script: string): SedStmt[] {
  const stmts: SedStmt[] = [];
  let i = 0;
  const skipSpace = () => {
    while (i < script.length && /[\s;]/.test(script[i])) i++;
  };
  while (i < script.length) {
    skipSpace();
    if (i >= script.length) break;
    if (
      script[i] === "s" &&
      i + 1 < script.length &&
      !/[A-Za-z0-9\s;]/.test(script[i + 1])
    ) {
      const delim = script[i + 1];
      i += 2;
      const readField = () => {
        let field = "";
        while (i < script.length && script[i] !== delim) {
          if (script[i] === "\\" && i + 1 < script.length) {
            field += script[i] + script[i + 1];
            i += 2;
          } else {
            field += script[i];
            i++;
          }
        }
        if (script[i] === delim) i++;
        return field;
      };
      const pattern = unescapeDelim(readField(), delim);
      const replacement = unescapeDelim(readField(), delim);
      let flags = "";
      while (i < script.length && /[a-zA-Z0-9]/.test(script[i])) {
        flags += script[i];
        i++;
      }
      let re: RegExp;
      try {
        re = new RegExp(pattern, flags.includes("I") || flags.includes("i") ? "i" : "");
      } catch {
        throw new ShellError(`sed: invalid regular expression: ${pattern}`);
      }
      stmts.push({ kind: "sub", re, rep: replacement, global: flags.includes("g") });
      continue;
    }
    const end = script.indexOf(";", i);
    const token = (end === -1 ? script.slice(i) : script.slice(i, end)).trim();
    i = end === -1 ? script.length : end + 1;
    if (!token) continue;

    const addrCmd = token.match(/^([\d$,/a-zA-Z.*^[\]\\]+)?([pd])$/);
    if (!addrCmd) {
      if (token === "q") {
        stmts.push({ kind: "quit" });
        continue;
      }
      throw new ShellError(`sed: unsupported command: ${token}`);
    }
    const addrText = addrCmd[1] ?? "";
    const kind = addrCmd[2] === "p" ? "print" : "del";
    const addr = parseAddress(addrText);
    stmts.push({ kind, ...addr });
  }
  return stmts;
}

function sedLineMatches(stmt: SedStmt, line: string, index: number, total: number): boolean {
  const resolve = (n: number) => (n === -1 ? total : n);
  if (stmt.addrRe) return stmt.addrRe.test(line);
  if (stmt.start !== undefined) {
    const start = resolve(stmt.start);
    const end = stmt.end !== undefined ? resolve(stmt.end) : start;
    return index + 1 >= start && index + 1 <= end;
  }
  return true;
}

const sed: CommandDef = {
  desc: "edit text with substitutions (s/old/new/) or line commands",
  usage: "sed [-i] [-n] 's/old/new/g' [file...]",
  run: ({ shell, args, io }) => {
    let inPlace = false;
    let quiet = false;
    const scripts: string[] = [];
    const files: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-e") {
        const s = args[++i];
        if (s === undefined) throw new ShellError("sed: option requires an argument -- 'e'");
        scripts.push(s);
      } else if (arg === "-i") {
        inPlace = true;
      } else if (arg === "-n") {
        quiet = true;
      } else if (isFlag(arg) && /^-[in]+$/.test(arg)) {
        if (arg.includes("i")) inPlace = true;
        if (arg.includes("n")) quiet = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`sed: invalid option -- '${arg.slice(1)}'`);
      } else if (scripts.length === 0 && files.length === 0) {
        scripts.push(arg);
      } else {
        files.push(arg);
      }
    }
    if (scripts.length === 0) throw new ShellError("sed: no script given");
    const stmts = scripts.flatMap((script) => parseSedScript(script));
    const data = inputs({ shell, args, io }, files);

    for (const item of data) {
      const lines = toLines(item.content);
      const out: string[] = [];
      let stopped = false;
      lines.forEach((line, index) => {
        if (stopped) return;
        let current = line;
        let deleted = false;
        for (const stmt of stmts) {
          if (stmt.kind === "sub") {
            const re = stmt.re!;
            if (!re.test(current)) continue;
            re.lastIndex = 0;
            const rep = stmt.rep ?? "";
            current = stmt.global
              ? current.replace(new RegExp(re.source, re.flags + "g"), rep)
              : current.replace(re, rep);
          } else if (!sedLineMatches(stmt, current, index, lines.length)) {
            continue;
          } else if (stmt.kind === "del") {
            deleted = true;
          } else if (stmt.kind === "print") {
            out.push(current);
          } else if (stmt.kind === "quit") {
            stopped = true;
            break;
          }
        }
        if (!deleted && !stopped && !quiet) out.push(current);
      });
      if (inPlace && item.name) {
        const abs = shell.vfs.normalize(item.name);
        shell.vfs.writeFile(abs, out.length ? out.join("\n") + "\n" : "");
      } else {
        emitLines(io, out);
      }
    }
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* awk (small subset)                                                  */
/* ------------------------------------------------------------------ */

type AwkValue = string | number;

interface AwkRule {
  kind: "main" | "begin" | "end";
  pattern: string;
  action: string;
}

function splitTopLevel(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && ch === sep) {
      parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

function findTopLevelOp(expr: string, ops: string[]): { index: number; op: string } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth !== 0) continue;
    for (const op of ops) {
      if (expr.startsWith(op, i)) {
        // Ignore unary minus at the start of an expression or after an operator.
        if (op === "-" && (i === 0 || /[+\-*/%(<>=!&|,]\s*$/.test(expr.slice(0, i)))) continue;
        return { index: i, op };
      }
    }
  }
  return null;
}

interface AwkContext {
  line: string;
  fields: string[];
  nr: number;
  vars: Record<string, AwkValue>;
  output: string[];
  fs: string;
}

function awkNum(v: AwkValue): number {
  if (typeof v === "number") return v;
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : n;
}

function awkTruthy(v: AwkValue): boolean {
  if (typeof v === "number") return v !== 0;
  return v !== "" && v !== "0";
}

function awkToString(v: AwkValue): string {
  if (typeof v === "number") {
    return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  }
  return v;
}

function evalAwkExpr(raw: string, ctx: AwkContext): AwkValue {
  const expr = raw.trim();
  if (!expr) return "";
  // Parentheses
  if (expr.startsWith("(") && expr.endsWith(")")) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < expr.length; i++) {
      if (expr[i] === "(") depth++;
      else if (expr[i] === ")") depth--;
      if (depth === 0 && i < expr.length - 1) {
        wraps = false;
        break;
      }
    }
    if (wraps) return evalAwkExpr(expr.slice(1, -1), ctx);
  }
  // Logical operators
  for (const ops of [["||"], ["&&"]]) {
    const hit = findTopLevelOp(expr, ops);
    if (hit) {
      const left = awkTruthy(evalAwkExpr(expr.slice(0, hit.index), ctx));
      const right = awkTruthy(evalAwkExpr(expr.slice(hit.index + hit.op.length), ctx));
      return hit.op === "||" ? (left || right ? 1 : 0) : left && right ? 1 : 0;
    }
  }
  // Comparisons
  const cmp = findTopLevelOp(expr, ["==", "!=", ">=", "<=", ">", "<"]);
  if (cmp) {
    const left = evalAwkExpr(expr.slice(0, cmp.index), ctx);
    const right = evalAwkExpr(expr.slice(cmp.index + cmp.op.length), ctx);
    const numeric =
      (typeof left === "number" || !Number.isNaN(parseFloat(left))) &&
      (typeof right === "number" || !Number.isNaN(parseFloat(right))) &&
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(expr.slice(0, cmp.index).trim()) &&
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(expr.slice(cmp.index + cmp.op.length).trim());
    let result: boolean;
    if (cmp.op === "==" || cmp.op === "!=") {
      const bothNumeric =
        numeric && (typeof left === "number" || typeof right === "number");
      result = bothNumeric
        ? awkNum(left) === awkNum(right)
        : awkToString(left) === awkToString(right);
      return (cmp.op === "==" ? result : !result) ? 1 : 0;
    }
    if (numeric && (typeof left === "number" || typeof right === "number")) {
      const a = awkNum(left);
      const b = awkNum(right);
      result =
        cmp.op === ">" ? a > b : cmp.op === "<" ? a < b : cmp.op === ">=" ? a >= b : a <= b;
    } else {
      const a = awkToString(left);
      const b = awkToString(right);
      result =
        cmp.op === ">" ? a > b : cmp.op === "<" ? a < b : cmp.op === ">=" ? a >= b : a <= b;
    }
    return result ? 1 : 0;
  }
  // Additive
  const add = findTopLevelOp(expr, ["+", "-"]);
  if (add) {
    const left = awkNum(evalAwkExpr(expr.slice(0, add.index), ctx));
    const right = awkNum(evalAwkExpr(expr.slice(add.index + add.op.length), ctx));
    return add.op === "+" ? left + right : left - right;
  }
  // Multiplicative
  const mul = findTopLevelOp(expr, ["*", "/", "%"]);
  if (mul) {
    const left = awkNum(evalAwkExpr(expr.slice(0, mul.index), ctx));
    const right = awkNum(evalAwkExpr(expr.slice(mul.index + mul.op.length), ctx));
    return mul.op === "*" ? left * right : mul.op === "/" ? left / right : left % right;
  }
  if (expr.startsWith("!")) {
    return awkTruthy(evalAwkExpr(expr.slice(1), ctx)) ? 0 : 1;
  }
  if (expr.startsWith("-") && expr.length > 1) {
    return -awkNum(evalAwkExpr(expr.slice(1), ctx));
  }
  if (expr.startsWith("+") && expr.length > 1) {
    return awkNum(evalAwkExpr(expr.slice(1), ctx));
  }
  // Field reference
  if (expr.startsWith("$")) {
    const rest = expr.slice(1);
    if (rest === "NF") return ctx.fields[ctx.fields.length - 1] ?? "";
    if (/^\d+$/.test(rest)) {
      const idx = parseInt(rest, 10);
      return idx === 0 ? ctx.line : ctx.fields[idx - 1] ?? "";
    }
    if (rest.startsWith("(") && rest.endsWith(")")) {
      const idx = Math.floor(awkNum(evalAwkExpr(rest.slice(1, -1), ctx)));
      return idx === 0 ? ctx.line : ctx.fields[idx - 1] ?? "";
    }
    return "";
  }
  // String literal
  if (
    (expr.startsWith('"') && expr.endsWith('"')) ||
    (expr.startsWith("'") && expr.endsWith("'"))
  ) {
    return expr.slice(1, -1);
  }
  // Number
  if (/^-?\d+(\.\d+)?$/.test(expr)) return parseFloat(expr);
  // Variables
  if (expr === "NR") return ctx.nr;
  if (expr === "NF") return ctx.fields.length;
  if (expr === "FS") return ctx.fs;
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(expr)) return ctx.vars[expr] ?? 0;
  return 0;
}

function execAwkAction(action: string, ctx: AwkContext): void {
  const statements = splitTopLevel(action, ";");
  for (const rawStmt of statements) {
    const stmt = rawStmt.trim();
    if (!stmt) continue;
    if (/^print\b/.test(stmt)) {
      const list = stmt.slice(5).trim();
      if (!list) {
        ctx.output.push(ctx.line);
        continue;
      }
      const parts = splitTopLevel(list, ",");
      ctx.output.push(parts.map((p) => awkToString(evalAwkExpr(p, ctx))).join(" "));
      continue;
    }
    if (/^printf\b/.test(stmt)) {
      const list = stmt.slice(6).trim().replace(/^\(|\)$/g, "");
      const parts = splitTopLevel(list, ",");
      let fmt = awkToString(evalAwkExpr(parts[0], ctx));
      let idx = 1;
      fmt = fmt.replace(/%[sd]/g, (m) => {
        const v = evalAwkExpr(parts[idx++] ?? "$0", ctx);
        return m === "%d" ? String(Math.trunc(awkNum(v))) : awkToString(v);
      });
      ctx.output.push(fmt);
      continue;
    }
    const incIdx = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)\+\+$/);
    const incPre = stmt.match(/^\+\+([A-Za-z_][A-Za-z0-9_]*)$/);
    if (incIdx || incPre) {
      const name = (incIdx ?? incPre)![1];
      ctx.vars[name] = awkNum(ctx.vars[name] ?? 0) + 1;
      continue;
    }
    const aug = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(\+=|-=|\*=|%=|=)\s*(.+)$/);
    if (aug) {
      const name = aug[1];
      const op = aug[2];
      const value = evalAwkExpr(aug[3], ctx);
      const current = ctx.vars[name] ?? 0;
      if (op === "=") ctx.vars[name] = value;
      else if (op === "+=") ctx.vars[name] = awkNum(current) + awkNum(value);
      else if (op === "-=") ctx.vars[name] = awkNum(current) - awkNum(value);
      else if (op === "*=") ctx.vars[name] = awkNum(current) * awkNum(value);
      else ctx.vars[name] = awkNum(current) % awkNum(value);
      continue;
    }
    throw new ShellError(`awk: unsupported statement: ${stmt}`);
  }
}

function parseAwkProgram(program: string): AwkRule[] {
  const rules: AwkRule[] = [];
  let i = 0;
  while (i < program.length) {
    while (i < program.length && /[\s;]/.test(program[i])) i++;
    if (i >= program.length) break;
    let pattern = "";
    while (i < program.length && program[i] !== "{") {
      pattern += program[i];
      i++;
    }
    pattern = pattern.trim().replace(/;$/, "").trim();
    let action = "print $0";
    if (program[i] === "{") {
      i++;
      let depth = 1;
      let body = "";
      let quote: string | null = null;
      while (i < program.length && depth > 0) {
        const ch = program[i];
        if (quote) {
          if (ch === quote) quote = null;
          body += ch;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
          body += ch;
        } else if (ch === "{") {
          depth++;
          body += ch;
        } else if (ch === "}") {
          depth--;
          if (depth > 0) body += ch;
        } else {
          body += ch;
        }
        i++;
      }
      action = body;
    }
    if (pattern === "BEGIN") rules.push({ kind: "begin", pattern: "", action });
    else if (pattern === "END") rules.push({ kind: "end", pattern: "", action });
    else rules.push({ kind: "main", pattern, action });
  }
  return rules;
}

function awkPatternMatches(pattern: string, ctx: AwkContext): boolean {
  if (!pattern) return true;
  const reMatch = pattern.match(/^\/(.+)\/$/);
  if (reMatch) return new RegExp(reMatch[1]).test(ctx.line);
  return awkTruthy(evalAwkExpr(pattern, ctx));
}

const awk: CommandDef = {
  desc: "process text by columns (fields) and patterns",
  usage: "awk [-F sep] 'pattern {action}' [file...]",
  run: (ctx) => {
    const { shell, args, io } = ctx;
    let fs = " ";
    let customFs = false;
    const operands: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-F") {
        const v = args[++i];
        if (v === undefined) throw new ShellError("awk: option requires an argument -- 'F'");
        fs = v.replace(/\\t/g, "\t");
        customFs = true;
      } else if (arg.startsWith("-F") && arg.length > 2) {
        fs = arg.slice(2).replace(/\\t/g, "\t");
        customFs = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`awk: invalid option -- '${arg.slice(1)}'`);
      } else operands.push(arg);
    }
    const program = operands[0];
    if (!program) throw new ShellError("awk: missing program");
    const files = operands.slice(1);
    const rules = parseAwkProgram(program);

    const splitFields = (line: string): string[] => {
      if (!customFs) return line.trim().split(/\s+/).filter((s) => s !== "");
      if (fs === "") return [...line];
      return line.split(fs);
    };

    const vars: Record<string, AwkValue> = {};
    const state: AwkContext = {
      line: "",
      fields: [],
      nr: 0,
      vars,
      output: [],
      fs,
    };

    for (const rule of rules) {
      if (rule.kind === "begin") execAwkAction(rule.action, state);
    }

    const data = inputs(ctx, files);
    for (const item of data) {
      for (const line of toLines(item.content)) {
        state.nr++;
        state.line = line;
        state.fields = splitFields(line);
        for (const rule of rules) {
          if (rule.kind !== "main") continue;
          if (!awkPatternMatches(rule.pattern, state)) continue;
          execAwkAction(rule.action, state);
        }
      }
    }

    for (const rule of rules) {
      if (rule.kind === "end") execAwkAction(rule.action, state);
    }

    emitLines(io, state.output);
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* tee                                                                 */
/* ------------------------------------------------------------------ */

const tee: CommandDef = {
  desc: "write input to files and to the screen at the same time",
  usage: "tee [-a] [file...]",
  run: ({ shell, args, io }) => {
    let append = false;
    const files: string[] = [];
    for (const arg of args) {
      if (isFlag(arg) && /^-[ai]+$/.test(arg)) {
        if (arg.includes("a")) append = true;
      } else if (isFlag(arg)) {
        throw new ShellError(`tee: invalid option -- '${arg.slice(1)}'`);
      } else files.push(arg);
    }
    io.out(io.stdin);
    for (const label of files) {
      shell.vfs.writeFile(shell.vfs.normalize(label), io.stdin, append);
    }
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* nano (inline editor)                                                */
/* ------------------------------------------------------------------ */

const nano: CommandDef = {
  desc: "open a simple text editor (add lines, :wq saves, :q! cancels)",
  usage: "nano file",
  run: ({ shell, args, io }) => {
    const label = args.find((a) => !isFlag(a));
    if (!label) throw new ShellError("nano: please give a file name");
    const abs = shell.vfs.normalize(label);
    const node = shell.vfs.getNode(abs);
    if (node?.type === "dir") throw new ShellError(`nano: ${label}: Is a directory`);
    const existing = node?.type === "file" ? toLines(node.content) : [];
    shell.editor = { path: abs, label, lines: [...existing] };

    io.out(`GNU nano 7.2                    ${label}\n\n`);
    if (existing.length === 0) {
      io.out("  (new file)\n\n");
    } else {
      existing.forEach((l, idx) => {
        io.out(`${String(idx + 1).padStart(3, "0")}  ${l}\n`);
      });
      io.out("\n");
    }
    io.out(
      "Type a line and press Enter to add it at the end.\n" +
        "Type :wq and press Enter to save and exit, or :q! to exit without saving.\n",
    );
    return 0;
  },
};

/* ------------------------------------------------------------------ */
/* Environment, aliases and .bashrc                                    */
/* ------------------------------------------------------------------ */

const envCmd: CommandDef = {
  desc: "print all environment variables",
  usage: "env",
  run: ({ shell, io }) => {
    for (const [key, value] of Object.entries(shell.env)) {
      if (key === "?" || /^\d+$/.test(key) || key === "#") continue;
      io.out(`${key}=${value}\n`);
    }
    return 0;
  },
};

const printenv: CommandDef = {
  desc: "print one or all environment variables",
  usage: "printenv [NAME]",
  run: ({ shell, args, io }) => {
    if (args.length === 0) {
      return envCmd.run({ shell, args: [], io });
    }
    let code = 0;
    for (const name of args) {
      const value = shell.env[name];
      if (value === undefined) code = 1;
      else io.out(value + "\n");
    }
    return code;
  },
};

const exportCmd: CommandDef = {
  desc: "set an environment variable for this shell",
  usage: "export NAME=value",
  run: ({ shell, args, io }) => {
    if (args.length === 0) {
      for (const [key, value] of Object.entries(shell.env)) {
        if (key === "?" || /^\d+$/.test(key) || key === "#") continue;
        io.out(`declare -x ${key}="${value}"\n`);
      }
      return 0;
    }
    for (const arg of args) {
      const m = arg.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (m) {
        let value = m[2];
        if (
          value.length >= 2 &&
          ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'")))
        ) {
          value = value.slice(1, -1);
        }
        shell.env[m[1]] = value;
      } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(arg)) {
        if (shell.env[arg] === undefined) shell.env[arg] = "";
      } else {
        io.err(`bash: export: \`${arg}': not a valid identifier\n`);
        return 1;
      }
    }
    return 0;
  },
};

const unset: CommandDef = {
  desc: "remove a variable or alias",
  usage: "unset NAME",
  run: ({ shell, args }) => {
    for (const name of args) {
      if (isFlag(name)) continue;
      delete shell.env[name];
    }
    return 0;
  },
};

function parseAliasArgs(args: string[]): { name: string; value: string } | null {
  const joined = args.join(" ").trim();
  const m = joined.match(/^([A-Za-z_][A-Za-z0-9_-]*)=(.+)$/);
  if (!m) return null;
  let value = m[2].trim();
  if (
    value.length >= 2 &&
    ((value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"')))
  ) {
    value = value.slice(1, -1);
  }
  return { name: m[1], value };
}

const aliasCmd: CommandDef = {
  desc: "create or list command shortcuts",
  usage: "alias [name='command']",
  run: ({ shell, args, io }) => {
    if (args.length === 0) {
      for (const [name, value] of Object.entries(shell.aliases)) {
        io.out(`alias ${name}='${value}'\n`);
      }
      return 0;
    }
    const parsed = parseAliasArgs(args);
    if (!parsed) {
      io.err(`bash: alias: ${args.join(" ")}: not found\n`);
      return 1;
    }
    shell.aliases[parsed.name] = parsed.value;
    return 0;
  },
};

const unalias: CommandDef = {
  desc: "remove an alias",
  usage: "unalias name | unalias -a",
  run: ({ shell, args, io }) => {
    if (args.includes("-a")) {
      shell.aliases = {};
      return 0;
    }
    let code = 0;
    for (const name of args) {
      if (shell.aliases[name] === undefined) {
        io.err(`bash: unalias: ${name}: not found\n`);
        code = 1;
      } else {
        delete shell.aliases[name];
      }
    }
    return code;
  },
};

const sourceCmd: CommandDef = {
  desc: "run a shell config file in the current shell",
  usage: "source file",
  run: ({ shell, args, io }) => {
    const label = args.find((a) => !isFlag(a));
    if (!label) throw new ShellError("source: filename argument required");
    const abs = shell.vfs.normalize(label);
    if (!shell.vfs.exists(abs) || shell.vfs.isDir(abs)) {
      io.err(`bash: ${label}: No such file or directory\n`);
      return 1;
    }
    const content = shell.vfs.readFile(abs, label);
    for (const raw of toLines(content)) {
      let line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("export ")) {
        line = line.slice(7).trim();
        const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
        if (m) {
          let value = m[2].trim();
          if (
            value.length >= 2 &&
            ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'")))
          ) {
            value = value.slice(1, -1);
          }
          shell.env[m[1]] = value;
        }
        continue;
      }
      if (line.startsWith("alias ")) {
        const parsed = parseAliasArgs(line.slice(6).trim().split(/\s+/));
        if (parsed) shell.aliases[parsed.name] = parsed.value;
        continue;
      }
      const assign = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (assign) {
        let value = assign[2].trim();
        if (
          value.length >= 2 &&
          ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'")))
        ) {
          value = value.slice(1, -1);
        }
        shell.env[assign[1]] = value;
      }
    }
    return 0;
  },
};

export const SHELL_COMMANDS: Record<string, CommandDef> = {
  sed,
  awk,
  tee,
  nano,
  env: envCmd,
  printenv,
  export: exportCmd,
  unset,
  alias: aliasCmd,
  unalias,
  source: sourceCmd,
  ".": sourceCmd,
};
