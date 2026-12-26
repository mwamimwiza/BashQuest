import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAPTERS,
  ALL_QUESTS,
  CHALLENGES,
  TOTAL_XP,
  QUEST_COUNT,
  CHAPTER_COUNT,
  checkQuest,
  evaluateCheck,
  createShell,
  executeLine,
  getQuest,
  type Check,
  type QuestContext,
} from "../src/engine/index";

const CHECK_TYPES = new Set(["cmd", "cmdAll", "history", "cwd", "dir", "path", "file", "all", "any"]);

function assertValidCheck(check: Check): void {
  assert.equal(CHECK_TYPES.has(check.type), true, `unknown check type: ${check.type}`);
  if (check.type === "all" || check.type === "any") {
    assert.ok(check.checks.length > 0, "combined check must not be empty");
    for (const child of check.checks) assertValidCheck(child);
  }
  if (check.type === "cmd" || check.type === "history") {
    // Must compile as a regular expression.
    assert.doesNotThrow(() => new RegExp(check.re, check.flags));
  }
  if (check.type === "cmdAll") {
    for (const t of check.tests) assert.doesNotThrow(() => new RegExp(t.re, t.flags));
  }
}

test("chapter and quest counts are stable", () => {
  assert.equal(CHAPTERS.length, 28);
  assert.equal(CHAPTER_COUNT, 28);
  assert.equal(ALL_QUESTS.length, 214);
  assert.equal(QUEST_COUNT, 214);
  assert.equal(CHALLENGES.length, 12);
  assert.ok(TOTAL_XP > 0);
});

test("quest ids are unique and every quest has valid fields and check", () => {
  const ids = new Set<string>();
  for (const ch of CHAPTERS) {
    assert.ok(ch.quests.length > 0, `chapter ${ch.id} has no quests`);
    for (const q of ch.quests) {
      assert.equal(ids.has(q.id), false, `duplicate quest id ${q.id}`);
      ids.add(q.id);
      assert.equal(q.chapter, ch.id);
      assert.ok(q.title.length > 0 && q.brief.length > 0);
      assert.ok(q.xp > 0);
      assertValidCheck(q.check);
    }
  }
  assert.equal(ids.size, ALL_QUESTS.length);
});

test("challenge ids are unique and checks are valid", () => {
  const ids = new Set<string>();
  for (const c of CHALLENGES) {
    assert.equal(ids.has(c.id), false, `duplicate challenge id ${c.id}`);
    ids.add(c.id);
    assert.ok(c.title.length > 0 && c.brief.length > 0 && c.xp > 0);
    assertValidCheck(c.check);
  }
});

function ctxAfter(line: string): QuestContext {
  const shell = createShell();
  executeLine(shell, line);
  const record = shell.records[shell.records.length - 1] ?? null;
  return { shell, record };
}

test("real chapter 1 quests pass their checks after the expected command", () => {
  const cases: [string, string][] = [
    ["1-1", "pwd"],
    ["1-2", "ls"],
    ["1-3", "cat welcome.txt"],
    ["1-4", "whoami"],
    ["1-5", "help"],
    ["1-6", "clear"],
    ["1-7", "echo Hello, world"],
    ["1-8", "date"],
  ];
  for (const [id, line] of cases) {
    const quest = getQuest(id);
    assert.ok(quest, `quest ${id} exists`);
    assert.equal(checkQuest(quest, ctxAfter(line)), true, `${id} should pass after "${line}"`);
  }
});

test("a quest check fails before the right command is run", () => {
  const quest = getQuest("1-1");
  assert.ok(quest);
  const ctx = ctxAfter("ls");
  assert.equal(checkQuest(quest, ctx), false);
});

test("evaluateCheck covers command, file, dir, cwd and combined checks", () => {
  const shell = createShell();
  const run = (line: string) => executeLine(shell, line);
  run("cd Documents");
  run("echo hello > note.txt");

  const ctx: QuestContext = { shell, record: shell.records[shell.records.length - 1] };
  assert.equal(evaluateCheck({ type: "cwd", path: "~/Documents" }, ctx), true);
  assert.equal(evaluateCheck({ type: "dir", path: "~/Documents" }, ctx), true);
  assert.equal(evaluateCheck({ type: "file", path: "~/Documents/note.txt", includes: "hello" }, ctx), true);
  assert.equal(evaluateCheck({ type: "file", path: "~/Documents/note.txt", equalsTrim: "hello" }, ctx), true);
  assert.equal(evaluateCheck({ type: "path", path: "~/Documents/gone.txt", absent: true }, ctx), true);
  assert.equal(evaluateCheck({ type: "cmd", re: "echo", flags: "" }, ctx), true);
  assert.equal(
    evaluateCheck({ type: "all", checks: [{ type: "cmd", re: "echo", flags: "" }, { type: "cwd", path: "~/Documents" }] }, ctx),
    true,
  );
  assert.equal(
    evaluateCheck({ type: "any", checks: [{ type: "cmd", re: "^pwd$", flags: "" }, { type: "cwd", path: "~/Documents" }] }, ctx),
    true,
  );
  assert.equal(evaluateCheck({ type: "any", checks: [{ type: "cmd", re: "^pwd$", flags: "" }] }, ctx), false);
});
