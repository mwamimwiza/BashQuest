import type { Check } from "./quests/helpers";
import {
  allChecks,
  cmd,
  cmdAll,
  dirCheck,
  file,
} from "./quests/helpers";

export interface Challenge {
  id: string;
  title: string;
  topic: string;
  brief: string;
  xp: number;
  check: Check;
}

/**
 * Open challenges: harder tasks with no hints, checked the same way as quests.
 * They are separate from the chapter path and available to everyone.
 */
export const CHALLENGES: Challenge[] = [
  {
    id: "c-1",
    title: "Count the database errors",
    topic: "Log analysis",
    brief:
      "The file `~/logs/app.log` holds server messages. Count how many lines contain `ERROR` with one pipeline that uses `grep` and `wc`.",
    xp: 50,
    check: cmdAll(/grep\b/, /ERROR/, /app\.log/, /\|\s*wc\b/),
  },
  {
    id: "c-2",
    title: "Pick the third column",
    topic: "Text processing",
    brief:
      "Print only the `city` column (field 3) of `~/Documents/team.csv`. The delimiter is a comma. Use `cut`.",
    xp: 40,
    check: cmdAll(/\bcut\b/, /-d\s*['\"]?,\s*['\"]?|--delimiter[= ]?['\"]?,/, /-f\s*['\"]?3/, /team\.csv/),
  },
  {
    id: "c-3",
    title: "Reveal hidden files",
    topic: "Files",
    brief:
      "List all files in your home directory, including hidden files that start with a dot. One `ls` command is enough.",
    xp: 30,
    check: cmd(/^ls\s+-[a-z]*a/),
  },
  {
    id: "c-4",
    title: "Back up the report",
    topic: "Files",
    brief:
      "Copy `~/Documents/report.txt` into the `~/backup` folder with the new name `copy.txt`. The folder already exists.",
    xp: 40,
    check: file("~/backup/copy.txt", { includes: "Quarterly Report" }),
  },
  {
    id: "c-5",
    title: "Pack your notes",
    topic: "Archives",
    brief:
      "Create a tar archive called `notes.tar` in your home directory that contains your `notes` folder. Use `tar -cf`.",
    xp: 60,
    check: cmdAll(/\btar\b/, /-cf|-[a-z]*c[a-z]*f/, /notes\.tar/, /notes/),
  },
  {
    id: "c-6",
    title: "Write your first script",
    topic: "Scripting",
    brief:
      "Create an executable-ready script at `~/hello.sh` with three parts: a `#!/bin/bash` first line, a variable assignment, and an `echo` line that prints a word. Use `nano` or redirection.",
    xp: 60,
    check: allChecks(
      file("~/hello.sh", { includes: "#!/bin/bash" }),
      file("~/hello.sh", { includes: "=" }),
      file("~/hello.sh", { includes: "echo" }),
    ),
  },
  {
    id: "c-7",
    title: "Make three folders",
    topic: "Files",
    brief:
      "Create a directory `~/greetings` that contains three empty files: `a.txt`, `b.txt` and `c.txt`.",
    xp: 50,
    check: allChecks(
      dirCheck("~/greetings"),
      file("~/greetings/a.txt"),
      file("~/greetings/b.txt"),
      file("~/greetings/c.txt"),
    ),
  },
  {
    id: "c-8",
    title: "Sum a column with awk",
    topic: "Text processing",
    brief:
      "The file `~/Downloads/numbers.txt` has one number per line. Print the sum with `awk`. There is no hint for this one.",
    xp: 70,
    check: cmdAll(/\bawk\b/, /numbers\.txt/, /sum|\+\+|\+=/),
  },
  {
    id: "c-9",
    title: "Shout your name",
    topic: "Pipes",
    brief:
      "Use `whoami` and `tr` in a pipeline to print your username in capital letters.",
    xp: 40,
    check: cmdAll(/\bwhoami\b/, /\|\s*tr\b/, /a-z/, /A-Z/),
  },
  {
    id: "c-10",
    title: "Find the 404 requests",
    topic: "Log analysis",
    brief:
      "In `~/logs/access.log`, show only the lines with status `404` and include line numbers. Use `grep` with the right flags.",
    xp: 50,
    check: cmdAll(/grep\b/, /access\.log/, /404/, /-[a-z]*n/),
  },
  {
    id: "c-11",
    title: "Count students in a file",
    topic: "Text processing",
    brief:
      "Count how many lines `~/Documents/team.csv` has after removing the header line. Use `tail` (or `grep -v`) and `wc -l` in a pipeline.",
    xp: 60,
    check: cmdAll(/team\.csv/, /wc\s+-l/, /\|\s*(tail|grep)\b/),
  },
  {
    id: "c-12",
    title: "Save a checksum",
    topic: "Backups",
    brief:
      "Write the SHA-256 checksum of `~/Documents/report.txt` into a file called `~/report.sha256`. Use `sha256sum` with redirection.",
    xp: 60,
    check: file("~/report.sha256", { includes: "report.txt" }),
  },
];

export const CHALLENGE_COUNT = CHALLENGES.length;
export const TOTAL_CHALLENGE_XP = CHALLENGES.reduce((sum, c) => sum + c.xp, 0);

export function getChallenge(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}

export function challengeXpFromCompleted(completed: string[]): number {
  const done = new Set(completed);
  return CHALLENGES.filter((c) => done.has(c.id)).reduce((sum, c) => sum + c.xp, 0);
}
