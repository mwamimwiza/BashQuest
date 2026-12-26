import test from "node:test";
import assert from "node:assert/strict";
import { createShell, executeLine, splitXargsWords, type ShellState } from "../src/engine/index";

function run(shell: ShellState, line: string) {
  return executeLine(shell, line);
}

test("core shell: pwd, ls, cd, pipes, grep and redirection", () => {
  const shell = createShell();
  let r = run(shell, "pwd");
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout.trim(), "/home/quest");

  r = run(shell, "ls");
  assert.match(r.stdout, /welcome\.txt/);

  r = run(shell, "cd Documents");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.cwd, "/home/quest/Documents");

  r = run(shell, "cat report.txt | grep -c Revenue");
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout.trim(), "1");

  r = run(shell, "echo hello > out.txt");
  assert.equal(r.exitCode, 0);
  r = run(shell, "cat out.txt");
  assert.equal(r.stdout.trim(), "hello");

  r = run(shell, "nosuchcommand");
  assert.equal(r.exitCode, 127);
  assert.match(r.stderr, /command not found/);
});

test("less prints files, stdin and multiple-file headers", () => {
  const shell = createShell();
  let r = run(shell, "less welcome.txt");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /Welcome to BashQuest!/);

  r = run(shell, "echo piped | less");
  assert.equal(r.stdout.trim(), "piped");

  r = run(shell, "less notes/todo.txt Documents/report.txt");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /==> notes\/todo\.txt <==/);
  assert.match(r.stdout, /==> Documents\/report\.txt <==/);

  r = run(shell, "less missing.txt");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /No such file or directory/);
});

test("splitXargsWords respects simple quotes", () => {
  assert.deepEqual(splitXargsWords("a 'b c' \"d e\"\n f"), ["a", "b c", "d e", "f"]);
});

test("xargs runs commands with stdin words, -n batches and default echo", () => {
  const shell = createShell();
  run(shell, "cd workspace");
  let r = run(shell, "echo a b c | xargs touch");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.exists("/home/quest/workspace/a"), true);
  assert.equal(shell.vfs.exists("/home/quest/workspace/b"), true);
  assert.equal(shell.vfs.exists("/home/quest/workspace/c"), true);

  r = run(shell, "echo a b c | xargs -n 1 echo item");
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout, "item a\nitem b\nitem c\n");

  r = run(shell, "echo a b | xargs rm -f");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.exists("/home/quest/workspace/a"), false);
  assert.equal(shell.vfs.exists("/home/quest/workspace/b"), false);

  r = run(shell, "echo one two | xargs echo prefix");
  assert.equal(r.stdout.trim(), "prefix one two");

  // default command is echo
  r = run(shell, "echo hi there | xargs");
  assert.equal(r.stdout.trim(), "hi there");
});

test("ln creates hard links and simulated symbolic links", () => {
  const shell = createShell();
  run(shell, "cd workspace");
  run(shell, "echo data > base.txt");
  let r = run(shell, "ln base.txt hard.txt");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.readFile("/home/quest/workspace/hard.txt"), "data\n");

  r = run(shell, "ln base.txt hard.txt");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /File exists/);

  r = run(shell, "ln -sf base.txt hard.txt");
  assert.equal(r.exitCode, 0);

  r = run(shell, "ln -s base.txt soft.txt");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.exists("/home/quest/workspace/soft.txt"), true);

  r = run(shell, "ln missing.txt x.txt");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /No such file or directory/);

  r = run(shell, "mkdir sub");
  r = run(shell, "ln sub sublink");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /hard link not allowed for directory/);
});

test("stat shows file details and errors for missing files", () => {
  const shell = createShell();
  let r = run(shell, "stat welcome.txt");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /File: \/home\/quest\/welcome\.txt/);
  assert.match(r.stdout, /Size: \d+/);
  assert.match(r.stdout, /Modify:/);

  r = run(shell, "stat notes");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /directory/);

  r = run(shell, "stat nope.txt");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /No such file or directory/);
});

test("diff reports differences with exit status 1 and 0 when equal", () => {
  const shell = createShell();
  run(shell, "cd workspace");
  run(shell, "echo one > a.txt");
  run(shell, "echo one > b.txt");
  let r = run(shell, "diff a.txt b.txt");
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout, "");

  run(shell, "echo two > b.txt");
  r = run(shell, "diff a.txt b.txt");
  assert.equal(r.exitCode, 1);
  assert.match(r.stdout, /--- a\.txt/);
  assert.match(r.stdout, /\+\+\+ b\.txt/);
  assert.match(r.stdout, /< one/);
  assert.match(r.stdout, /> two/);

  r = run(shell, "diff missing.txt a.txt");
  assert.equal(r.exitCode, 2);
  assert.match(r.stderr, /No such file or directory/);
});

test("systemctl controls simulated services", () => {
  const shell = createShell();
  let r = run(shell, "systemctl list-units");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /nginx\.service/);

  r = run(shell, "systemctl stop nginx");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /Stopping nginx\.service/);

  r = run(shell, "systemctl is-active nginx");
  assert.equal(r.exitCode, 3);
  assert.equal(r.stdout.trim(), "inactive");

  r = run(shell, "systemctl start nginx");
  r = run(shell, "systemctl is-active nginx.service");
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout.trim(), "active");

  r = run(shell, "systemctl status nginx");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /active \(running\)/);

  r = run(shell, "systemctl disable docker");
  assert.equal(r.exitCode, 0);
  r = run(shell, "systemctl status docker");
  assert.equal(r.exitCode, 3);
  assert.match(r.stdout, /disabled/);

  r = run(shell, "systemctl start nosuch");
  assert.equal(r.exitCode, 4);
  assert.match(r.stderr, /could not be found/);
});

test("crontab installs, lists and removes a crontab", () => {
  const shell = createShell();
  let r = run(shell, "crontab -l");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /no crontab for quest/);

  r = run(shell, "crontab missing.txt");
  assert.equal(r.exitCode, 1);

  run(shell, "echo '0 3 * * * /opt/tools/backup.sh' > cron.txt");
  r = run(shell, "crontab cron.txt");
  assert.equal(r.exitCode, 0);
  r = run(shell, "crontab -l");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /backup\.sh/);

  r = run(shell, "crontab -r");
  assert.equal(r.exitCode, 0);
  r = run(shell, "crontab -l");
  assert.equal(r.exitCode, 1);

  r = run(shell, "crontab -e");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /not available/);
});

test("rsync copies files recursively, supports dry-run, verbose and --delete", () => {
  const shell = createShell();
  run(shell, "cd workspace");
  run(shell, "mkdir -p src/sub");
  run(shell, "echo one > src/a.txt");
  run(shell, "echo two > src/sub/b.txt");

  let r = run(shell, "rsync -anv src/ dst/");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /sending incremental file list/);
  assert.equal(shell.vfs.exists("/home/quest/workspace/dst/a.txt"), false);

  r = run(shell, "rsync -av src/ dst/");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.readFile("/home/quest/workspace/dst/a.txt"), "one\n");
  assert.equal(shell.vfs.readFile("/home/quest/workspace/dst/sub/b.txt"), "two\n");

  run(shell, "echo extra > dst/extra.txt");
  r = run(shell, "rsync -av --delete src/ dst/");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.exists("/home/quest/workspace/dst/extra.txt"), false);
  assert.equal(shell.vfs.exists("/home/quest/workspace/dst/a.txt"), true);

  // Copy a directory itself into an existing destination directory.
  r = run(shell, "rsync -a src dst2/");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.readFile("/home/quest/workspace/dst2/src/a.txt"), "one\n");

  // Single file into a directory.
  r = run(shell, "rsync -a src/a.txt dst3/");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.vfs.exists("/home/quest/workspace/dst3/a.txt"), true);

  r = run(shell, "rsync -a missing.txt dst/");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /No such file or directory/);

  r = run(shell, "rsync -a src/ user@host:/tmp/");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /remote hosts are not available/);
});

test("job control: &, jobs, fg, bg and kill %job", () => {
  const shell = createShell();
  let r = run(shell, "sleep 30 &");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /^\[1\] \d+\n$/);
  assert.equal(shell.jobs.length, 1);
  assert.equal(shell.jobs[0].status, "Running");

  r = run(shell, "sleep 20 &");
  assert.match(r.stdout, /^\[2\] \d+\n$/);

  r = run(shell, "jobs");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /\[1\]\s+Running\s+sleep 30/);
  assert.match(r.stdout, /\[2\]\s+Running\s+sleep 20/);
  assert.equal(shell.jobs.length, 2);

  r = run(shell, "jobs -l");
  assert.match(r.stdout, /\[1\] \d+ Running\s+sleep 30/);

  r = run(shell, "bg %1");
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /\[1\] sleep 30 &/);

  r = run(shell, "fg %1");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.jobs.some((j) => j.id === 1), false);

  r = run(shell, "kill %2");
  assert.equal(r.exitCode, 0);
  r = run(shell, "jobs");
  assert.match(r.stdout, /\[2\]\s+Killed/);
  assert.equal(shell.jobs.length, 0);

  r = run(shell, "kill %9");
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /no such job/);

  // An instant command finishes right away and is reported as Done.
  r = run(shell, "echo hi &");
  assert.match(r.stdout, /^\[\d+\] \d+\n$/);
  r = run(shell, "jobs");
  assert.match(r.stdout, /\[\d+\]\s+Done\s+echo hi/);
  assert.equal(shell.jobs.length, 0);

  // Normal kill by PID still works for the process table.
  r = run(shell, "kill 4300");
  assert.equal(r.exitCode, 0);
  assert.equal(shell.processes.some((p) => p.pid === 4300), false);
});

test("help lists the new commands", () => {
  const shell = createShell();
  const r = run(shell, "help");
  for (const cmd of ["less", "xargs", "ln", "stat", "diff", "systemctl", "crontab", "rsync", "jobs", "fg", "bg"]) {
    assert.match(r.stdout, new RegExp(`\\b${cmd}\\b`));
  }
});
