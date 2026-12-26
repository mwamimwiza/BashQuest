"use client";

import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { ExecResult } from "@/engine";
import type { ITheme } from "@xterm/xterm";

export interface TerminalResult extends ExecResult {
  /** Optional green message shown after the command output (quest completed). */
  notice?: string;
}

interface Props {
  onExecute: (line: string) => TerminalResult;
  getPrompt: () => string;
}

const RESET_SCREEN = "\x1b[2J\x1b[3J\x1b[H";

const DARK_THEME: ITheme = {
  background: "#0b1118",
  foreground: "#d5e2ef",
  cursor: "#34d399",
  cursorAccent: "#0b1118",
  selectionBackground: "#1f3a33",
  red: "#f87171",
  green: "#34d399",
  yellow: "#fbbf24",
  blue: "#60a5fa",
  magenta: "#c084fc",
  cyan: "#22d3ee",
  white: "#d5e2ef",
  brightBlack: "#64748b",
};

const LIGHT_THEME: ITheme = {
  background: "#ffffff",
  foreground: "#1e293b",
  cursor: "#059669",
  cursorAccent: "#ffffff",
  selectionBackground: "#bbf7d0",
  black: "#1e293b",
  red: "#b91c1c",
  green: "#047857",
  yellow: "#a16207",
  blue: "#1d4ed8",
  magenta: "#7e22ce",
  cyan: "#0e7490",
  white: "#334155",
  brightBlack: "#64748b",
  brightRed: "#dc2626",
  brightGreen: "#059669",
  brightYellow: "#ca8a04",
  brightBlue: "#2563eb",
  brightMagenta: "#9333ea",
  brightCyan: "#0891b2",
  brightWhite: "#0f172a",
};

function themeForCurrentMode(): ITheme {
  return document.documentElement.dataset.theme === "light" ? LIGHT_THEME : DARK_THEME;
}

export default function TerminalView({ onExecute, getPrompt }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "block",
      fontFamily:
        'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace',
      fontSize: 14,
      lineHeight: 1.35,
      scrollback: 3000,
      theme: themeForCurrentMode(),
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    try {
      fitAddon.fit();
    } catch {
      /* container may not be measured yet */
    }

    const writeText = (text: string) => term.write(text.replace(/\r?\n/g, "\r\n"));
    const prompt = () => term.write(`\x1b[32m${getPrompt()}\x1b[0m`);

    let line = "";
    const history: string[] = [];
    let histIndex = -1;

    const replaceLine = (next: string) => {
      // Clear the current input line and redraw the prompt with new text.
      term.write("\r\x1b[2K");
      prompt();
      term.write(next);
      line = next;
    };

    const runLine = (raw: string) => {
      term.write("\r\n");
      const trimmed = raw.trim();
      if (trimmed && history[history.length - 1] !== trimmed) history.push(trimmed);
      histIndex = -1;

      const res = onExecute(raw);

      if (res.clear) {
        term.write(RESET_SCREEN);
        prompt();
        return;
      }

      if (res.stdout) {
        writeText(res.stdout);
        if (!res.stdout.endsWith("\n")) term.write("\r\n");
      }
      if (res.stderr) {
        const message = res.stderr.endsWith("\n") ? res.stderr.slice(0, -1) : res.stderr;
        term.write(`\x1b[31m${message.replace(/\r?\n/g, "\r\n")}\x1b[0m\r\n`);
      }
      if (res.notice) {
        term.write(`\r\n\x1b[1;32m✔ ${res.notice}\x1b[0m\r\n`);
      }
      prompt();
    };

    const disposable = term.onData((data) => {
      // Enter
      if (data === "\r" || data === "\n") {
        const current = line;
        line = "";
        runLine(current);
        return;
      }
      // Backspace
      if (data === "\u007f" || data === "\b") {
        if (line.length > 0) {
          line = line.slice(0, -1);
          term.write("\b \b");
        }
        return;
      }
      // Ctrl+C
      if (data === "\u0003") {
        term.write("^C\r\n");
        line = "";
        histIndex = -1;
        prompt();
        return;
      }
      // Ctrl+L
      if (data === "\u000c") {
        term.write(RESET_SCREEN);
        prompt();
        term.write(line);
        return;
      }
      // Arrow up (history)
      if (data === "\u001b[A") {
        if (history.length === 0) return;
        if (histIndex === -1) histIndex = history.length - 1;
        else if (histIndex > 0) histIndex--;
        replaceLine(history[histIndex]);
        return;
      }
      // Arrow down (history)
      if (data === "\u001b[B") {
        if (histIndex === -1) return;
        if (histIndex < history.length - 1) {
          histIndex++;
          replaceLine(history[histIndex]);
        } else {
          histIndex = -1;
          replaceLine("");
        }
        return;
      }
      // Other escape sequences (arrows left/right, function keys): ignore
      if (data.startsWith("\u001b")) return;

      // Printable input (also handles pasted text)
      let printable = "";
      for (const ch of data) {
        const code = ch.codePointAt(0) ?? 0;
        if (code >= 0x20 && code !== 0x7f) printable += ch;
      }
      if (printable) {
        line += printable;
        term.write(printable);
      }
    });

    term.writeln(
      "\x1b[1;32mBashQuest\x1b[0m \x1b[90m— virtual Linux sandbox\x1b[0m",
    );
    term.writeln(
      "\x1b[90mType \x1b[0mhelp\x1b[90m to list commands. Solve the active quest to earn XP.\x1b[0m",
    );
    term.writeln("");
    prompt();
    term.focus();

    const doFit = () => {
      try {
        fitAddon.fit();
      } catch {
        /* ignore */
      }
    };
    const observer = new ResizeObserver(() => doFit());
    observer.observe(host);
    window.addEventListener("resize", doFit);

    // Follow theme changes while the terminal is open.
    const applyTheme = () => {
      term.options.theme = themeForCurrentMode();
    };
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    window.addEventListener("bashquest-theme", applyTheme);

    return () => {
      disposable.dispose();
      observer.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", doFit);
      window.removeEventListener("bashquest-theme", applyTheme);
      term.dispose();
    };
  }, [onExecute, getPrompt]);

  return (
    <div
      ref={hostRef}
      className="terminal-host h-full w-full"
      onMouseDown={() => hostRef.current?.querySelector("textarea")?.focus()}
    />
  );
}
