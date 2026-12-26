import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * End-to-end API test: starts the built standalone server with a temp data folder
 * and calls the real routes over HTTP. Run `npm run build` first.
 */

const PORT = 3400 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = process.cwd();
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "bashquest-api-"));
let server: ChildProcess | null = null;

interface Reply {
  status: number;
  data: Record<string, unknown>;
  cookie: string;
}

async function call(
  method: string,
  url: string,
  body?: unknown,
  cookie?: string,
  extraHeaders: Record<string, string> = {},
): Promise<Reply> {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const session = setCookies.map((s) => s.split(";")[0]).find((s) => s.startsWith("bq_session="));
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* not JSON */
  }
  return { status: res.status, data, cookie: session || cookie || "" };
}

function okStatus(r: Reply, expected: number | number[], label: string): void {
  const list = Array.isArray(expected) ? expected : [expected];
  assert.ok(list.includes(r.status), `${label}: expected ${list.join("/")}, got ${r.status} ${JSON.stringify(r.data)}`);
}

before(async () => {
  const standalone = path.join(ROOT, ".next", "standalone", "server.js");
  assert.ok(fs.existsSync(standalone), "Run `npm run build` before the API tests.");
  server = spawn(process.execPath, [standalone], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      BASHQUEST_DATA_DIR: DATA_DIR,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout?.on("data", (d) => (log += String(d)));
  server.stderr?.on("data", (d) => (log += String(d)));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      const res = await fetch(`${BASE}/api/auth/me`);
      if (res.ok) up = true;
    } catch {
      /* keep waiting */
    }
    if (!up) await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(up, `Server did not start. Log:\n${log.slice(-1500)}`);
});

after(async () => {
  if (server) {
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
    if (!server.killed) server.kill("SIGKILL");
  }
  try {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

test("classroom flow: co-teachers, assignments, notes, custom quests, certificates, sandbox, move class", async () => {
  // Admin and two teachers.
  let r = await call("POST", "/api/auth/login", { email: "admin@bashquest.local", password: "bashquest" });
  okStatus(r, 200, "admin login");
  const admin = r.cookie;
  r = await call("POST", "/api/admin/teachers", { name: "Teacher One", email: "t1@example.com", password: "secret1" }, admin);
  okStatus(r, 201, "create teacher 1");
  r = await call("POST", "/api/admin/teachers", { name: "Teacher Two", email: "t2@example.com", password: "secret1" }, admin);
  okStatus(r, 201, "create teacher 2");

  r = await call("POST", "/api/auth/login", { email: "t1@example.com", password: "secret1" });
  okStatus(r, 200, "t1 login");
  const t1 = r.cookie;
  r = await call("POST", "/api/auth/login", { email: "t2@example.com", password: "secret1" });
  okStatus(r, 200, "t2 login");
  const t2 = r.cookie;
  const t2Id = (r.data.user as { id: number }).id;

  // T1 creates class 1 and a second class for the multi-class test.
  r = await call("POST", "/api/teacher/classes", { name: "Class One", chapters: [1, 2] }, t1);
  okStatus(r, 201, "create class 1");
  const cls1 = r.data.class as { id: number; code: string };
  assert.match(cls1.code, /^[A-Z0-9]{6}$/);

  // Co-teacher add / list / remove / add again.
  r = await call("POST", "/api/teacher/co-teachers", { classId: cls1.id, email: "t2@example.com" }, t1);
  okStatus(r, 201, "add co-teacher");
  r = await call("GET", "/api/teacher/classes", undefined, t2);
  okStatus(r, 200, "t2 classes");
  const t2Classes = r.data.classes as { id: number; role: string }[];
  assert.equal(t2Classes.find((c) => c.id === cls1.id)?.role, "co-teacher");
  r = await call("GET", `/api/teacher/class?id=${cls1.id}`, undefined, t2);
  okStatus(r, 200, "co-teacher reads class");
  r = await call("PUT", "/api/teacher/class", { id: cls1.id, name: "Class One", chapters: [1, 2] }, t2);
  okStatus(r, 200, "co-teacher edits class");
  r = await call("DELETE", `/api/teacher/co-teachers?classId=${cls1.id}&userId=${t2Id}`, undefined, t1);
  okStatus(r, 200, "remove co-teacher");
  r = await call("GET", `/api/teacher/class?id=${cls1.id}`, undefined, t2);
  okStatus(r, 403, "removed co-teacher blocked");
  r = await call("POST", "/api/teacher/co-teachers", { classId: cls1.id, email: "t2@example.com" }, t1);
  okStatus(r, 201, "add co-teacher again");
  r = await call("DELETE", `/api/teacher/co-teachers?classId=${cls1.id}&userId=${t2Id}`, undefined, t1);
  okStatus(r, 200, "remove co-teacher again");

  // T2 creates class 2 (owned by T2).
  r = await call("POST", "/api/teacher/classes", { name: "Class Two", chapters: [3] }, t2);
  okStatus(r, 201, "create class 2");
  const cls2 = r.data.class as { id: number; code: string };

  // Student joins class 1.
  r = await call("POST", "/api/teacher/join", { code: cls1.code, name: "Ada" });
  okStatus(r, 201, "student join");
  const student = r.cookie;
  const studentId = (r.data.user as { id: number }).id;

  // Assignment.
  const dueAt = Date.now() + 2 * 24 * 60 * 60 * 1000;
  r = await call("POST", "/api/teacher/assignments", { classId: cls1.id, title: "Pipes practice", instructions: "Do quests 7-1 to 7-3", dueAt }, t1);
  okStatus(r, 201, "create assignment");
  const assignId = (r.data.assignment as { id: number }).id;
  r = await call("POST", "/api/teacher/assignments", { classId: cls1.id, title: "Bad", dueAt: 0 }, t1);
  okStatus(r, 400, "assignment needs valid due date");

  r = await call("GET", "/api/assignments", undefined, student);
  okStatus(r, 200, "student to-do");
  let assignments = r.data.assignments as { id: number; done: boolean; overdue?: boolean }[];
  assert.equal(assignments.length, 1);
  assert.equal(assignments[0].done, false);
  r = await call("POST", "/api/assignments", { id: assignId, done: true }, student);
  okStatus(r, 200, "mark assignment done");
  r = await call("GET", "/api/assignments", undefined, student);
  assignments = r.data.assignments as { id: number; done: boolean; overdue?: boolean }[];
  assert.equal(assignments[0].done, true);
  r = await call("GET", `/api/teacher/assignments?classId=${cls1.id}`, undefined, t1);
  okStatus(r, 200, "teacher assignments");
  assert.equal((r.data.assignments as { doneCount: number }[])[0].doneCount, 1);
  r = await call("GET", `/api/teacher/class?id=${cls1.id}`, undefined, t1);
  okStatus(r, 200, "class detail after assignment");
  assert.equal((r.data.students as { assignmentsDone: number }[])[0].assignmentsDone, 1);

  // Notes and teacher feedback.
  r = await call("PUT", "/api/notes", { questId: "1-1", note: "pwd shows my folder" }, student);
  okStatus(r, 200, "save note");
  r = await call("GET", `/api/teacher/feedback?studentId=${studentId}`, undefined, t1);
  okStatus(r, 200, "teacher reads notes");
  assert.equal((r.data.notes as { note: string }[])[0].note, "pwd shows my folder");
  r = await call("POST", "/api/teacher/feedback", { studentId, questId: "1-1", text: "Good start, Ada." }, t1);
  okStatus(r, 201, "teacher feedback");
  r = await call("GET", "/api/notes?questId=1-1", undefined, student);
  okStatus(r, 200, "student reads feedback");
  assert.equal((r.data.feedback as { text: string }[])[0].text, "Good start, Ada.");
  r = await call("GET", `/api/teacher/feedback?studentId=${studentId}`, undefined, t2);
  okStatus(r, 403, "unrelated teacher cannot read notes");
  r = await call("POST", "/api/teacher/feedback", { studentId, questId: "1-1", text: "x" }, t2);
  okStatus(r, 403, "unrelated teacher cannot send feedback");

  // Custom quest.
  r = await call("POST", "/api/teacher/custom-quests", { classId: cls1.id, title: "Say hello", brief: "Run `echo hello`", hint: "Just echo", xp: 30, check: { type: "cmd", re: "^echo\\s+hello", flags: "i" } }, t1);
  okStatus(r, 201, "create custom quest");
  const cqId = (r.data.quest as { id: string }).id;
  assert.match(cqId, /^cq:\d+$/);
  r = await call("POST", "/api/teacher/custom-quests", { classId: cls1.id, title: "Bad check", brief: "Nope", xp: 10, check: { type: "cmd", re: "([" } }, t1);
  okStatus(r, 400, "invalid check rejected");
  r = await call("GET", "/api/auth/me", undefined, student);
  okStatus(r, 200, "student me");
  const customQuests = r.data.customQuests as { id: string; title: string }[];
  assert.equal(customQuests.length, 1);
  assert.equal(customQuests[0].id, cqId);

  // Progress with built-in and custom quests (custom XP counts).
  r = await call("PUT", "/api/progress", { completed: ["1-1", "1-2", cqId], activeQuest: "1-1", challenges: [] }, student);
  okStatus(r, 200, "save progress");
  const progress = r.data.progress as { xp: number; completed: string[] };
  assert.ok(progress.completed.includes(cqId));
  assert.ok(progress.xp > 30, "custom quest XP must count");

  // Certificate data for student and teacher.
  r = await call("GET", "/api/certificate", undefined, student);
  okStatus(r, 200, "student certificate");
  assert.equal((r.data.student as { name: string }).name, "Ada");
  assert.equal((r.data.customCompleted as { id: string }[]).length, 1);
  assert.equal(r.data.completedCount, 2);
  assert.equal(r.data.className, "Class One");
  r = await call("GET", `/api/certificate?studentId=${studentId}`, undefined, t1);
  okStatus(r, 200, "teacher certificate");
  r = await call("GET", `/api/certificate?studentId=${studentId}`, undefined, t2);
  okStatus(r, 403, "unrelated teacher certificate blocked");

  // Sandbox persistence.
  const snapshot = JSON.stringify({ v: 1, root: { type: "dir", children: { home: { type: "dir", children: {} } } }, cwd: "/home/quest" });
  r = await call("PUT", "/api/sandbox", { snapshot: "not json" }, student);
  okStatus(r, 400, "invalid sandbox rejected");
  r = await call("PUT", "/api/sandbox", { snapshot }, student);
  okStatus(r, 200, "save sandbox");
  r = await call("GET", "/api/sandbox", undefined, student);
  okStatus(r, 200, "load sandbox");
  assert.equal(r.data.snapshot, snapshot);

  // Multiple classes and class switcher.
  r = await call("POST", "/api/teacher/join", { code: cls2.code }, student);
  okStatus(r, 201, "student joins second class");
  r = await call("GET", "/api/auth/me", undefined, student);
  okStatus(r, 200, "me with two classes");
  const classrooms = r.data.classrooms as { id: number; name: string }[];
  assert.equal(classrooms.length, 2);
  assert.equal((r.data.classroom as { id: number }).id, cls2.id);
  r = await call("PATCH", "/api/student/class", { classId: cls1.id }, student);
  okStatus(r, 200, "switch to class 1");
  assert.equal((r.data.classroom as { name: string }).name, "Class One");
  r = await call("PATCH", "/api/student/class", { classId: 99999 }, student);
  okStatus(r, 403, "cannot switch to a class you are not in");

  // Student cannot manage classes; only T1 (owner) or admin can move the class.
  r = await call("PUT", "/api/teacher/class", { id: cls1.id, name: "Hack", chapters: [1] }, student);
  okStatus(r, 403, "student cannot edit class");
  r = await call("POST", "/api/teacher/transfer", { classId: cls1.id, email: "t2@example.com" }, t2);
  okStatus(r, 403, "co-teacher cannot move class");
  r = await call("POST", "/api/teacher/transfer", { classId: cls1.id, email: "t2@example.com" }, t1);
  okStatus(r, 200, "owner moves class to T2");
  r = await call("GET", `/api/teacher/class?id=${cls1.id}`, undefined, t1);
  okStatus(r, 403, "old owner loses access after move");
  r = await call("GET", `/api/teacher/class?id=${cls1.id}`, undefined, t2);
  okStatus(r, 200, "new owner sees class");
  r = await call("GET", `/api/teacher/classes`, undefined, t2);
  okStatus(r, 200, "new owner class list");
  const moved = (r.data.classes as { id: number; role: string }[]).find((c) => c.id === cls1.id);
  assert.equal(moved?.role, "owner");

  // Audit log.
  r = await call("GET", "/api/admin/audit", undefined, admin);
  okStatus(r, 200, "audit log");
  const entries = r.data.entries as { action: string }[];
  const actions = new Set(entries.map((e) => e.action));
  for (const action of ["login", "class.create", "class.co-teacher.add", "class.transfer", "assignment.create", "feedback.add", "custom-quest.create"]) {
    assert.ok(actions.has(action), `audit log must include ${action}`);
  }
  r = await call("GET", "/api/admin/audit", undefined, t1);
  okStatus(r, 403, "teacher cannot read audit log");
});

test("rate limit returns 429 after too many reset requests", async () => {
  let lastStatus = 0;
  let limited = false;
  for (let i = 0; i < 14; i++) {
    const r = await call("POST", "/api/reset-requests", { email: "nobody@example.com" });
    lastStatus = r.status;
    if (r.status === 429) {
      limited = true;
      break;
    }
  }
  assert.ok(limited, `expected a 429 from the reset request rate limit, last status ${lastStatus}`);
});
