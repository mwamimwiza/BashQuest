/**
 * BashQuest terminal engine.
 *
 * This directory is self-contained and runs in the browser (or in Node):
 *  - vfs.ts         in-memory virtual filesystem
 *  - fixtures.ts    seed filesystem for a new sandbox
 *  - parser.ts      tokenizer for pipes, quotes, globs and redirection
 *  - commands.ts    command implementations (ls, cd, cat, grep, ...)
 *  - interpreter.ts command execution (pipes + redirection)
 *  - quests.ts      28 chapters, 214 quests and their check logic
 */
export { VFS, HOME, USER, HOST, prettyPath, dir, file } from "./vfs";
export { createFixture } from "./fixtures";
export { parseLine, expandVars, globToRegExp } from "./parser";
export { COMMANDS, COMMAND_NAMES, expandGlobs } from "./commands";
export { PACKAGE_CATALOG } from "./cmds-system";
export { createShell, executeLine, formatPrompt, splitBackground } from "./interpreter";
export { splitXargsWords, shellQuote } from "./cmds-more";
export {
  CHAPTERS,
  ALL_QUESTS,
  TOTAL_XP,
  QUEST_COUNT,
  CHAPTER_COUNT,
  XP_PER_LEVEL,
  getQuest,
  getChapter,
  checkQuest,
  evaluateCheck,
  levelFromXp,
  badgesFromCompleted,
} from "./quests";
export type { Chapter, Quest, Check, QuestContext } from "./quests";
export {
  CHALLENGES,
  CHALLENGE_COUNT,
  TOTAL_CHALLENGE_XP,
  getChallenge,
  challengeXpFromCompleted,
} from "./challenges";
export type { Challenge } from "./challenges";
export type {
  CommandRecord,
  ExecResult,
  ShellState,
  VfsNode,
  FileNode,
  DirNode,
  Job,
  ServiceState,
} from "./types";
