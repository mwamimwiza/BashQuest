import { ParsedStage, Redirect, ShellError } from "./types";

const REDIRECT_OPS = new Set([">", ">>", "2>", "2>>", "<"]);

/**
 * Split a command line into pipeline stages of tokens and redirections.
 * Supports single quotes, double quotes, backslash escapes, and | pipes.
 */
export function parseLine(line: string): ParsedStage[] {
  const stages: ParsedStage[] = [];
  let tokens: string[] = [];
  let stageTokens: string[][] = [];
  let word = "";
  let inWord = false;
  let quote: "'" | '"' | null = null;

  const pushWord = () => {
    if (inWord) {
      tokens.push(word);
      word = "";
      inWord = false;
    }
  };

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === "\\" && quote === '"' && i + 1 < line.length) {
        const next = line[i + 1];
        if (next === '"' || next === "\\" || next === "$") {
          word += next;
          i++;
        } else {
          word += ch;
        }
      } else {
        word += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      inWord = true;
      continue;
    }
    if (ch === "\\" && i + 1 < line.length) {
      word += line[i + 1];
      inWord = true;
      i++;
      continue;
    }
    if (ch === "|") {
      pushWord();
      stageTokens.push(tokens);
      tokens = [];
      continue;
    }
    if (ch === ">" || ch === "<") {
      // Handle "2>" and "2>>" attached to the operator.
      let op = ch;
      if (ch === ">" && word === "2" && inWord) {
        op = "2>";
        word = "";
        inWord = false;
      } else {
        pushWord();
      }
      if (ch === ">" && line[i + 1] === ">") {
        op += ">";
        i++;
      }
      tokens.push(op);
      continue;
    }
    if (ch === " " || ch === "\t") {
      pushWord();
      continue;
    }
    word += ch;
    inWord = true;
  }

  if (quote) throw new ShellError("bash: unexpected EOF while looking for matching quote");
  pushWord();
  stageTokens.push(tokens);

  for (const rawTokens of stageTokens) {
    const stage: ParsedStage = { tokens: [], redirects: [] };
    for (let i = 0; i < rawTokens.length; i++) {
      const token = rawTokens[i];
      if (REDIRECT_OPS.has(token)) {
        const target = rawTokens[i + 1];
        if (!target) {
          throw new ShellError("bash: syntax error near unexpected token `newline'");
        }
        stage.redirects.push({ op: token as Redirect["op"], target });
        i++;
      } else {
        stage.tokens.push(token);
      }
    }
    stages.push(stage);
  }

  const empty = stages.some((s) => s.tokens.length === 0);
  if (empty) {
    throw new ShellError("bash: syntax error near unexpected token `|'");
  }
  return stages;
}

/** Expand simple $VAR and ${VAR} references using the given environment. */
export function expandVars(text: string, env: Record<string, string>): string {
  return text
    .replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, name) => env[name] ?? m)
    .replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, name) => env[name] ?? m);
}

/** Match a filename against a shell glob pattern (*, ?, [...]). */
export function globToRegExp(pattern: string): RegExp {
  let out = "^";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "*") out += "[^/]*";
    else if (ch === "?") out += "[^/]";
    else if (ch === "[") {
      const end = pattern.indexOf("]", i + 1);
      if (end === -1) {
        out += "\\[";
      } else {
        let body = pattern.slice(i + 1, end);
        if (body.startsWith("!")) body = "^" + body.slice(1);
        out += "[" + body.replace(/\\/g, "\\\\") + "]";
        i = end;
      }
    } else {
      out += ch.replace(/[.+^${}()|\\]/g, "\\$&");
    }
  }
  return new RegExp(out + "$");
}
