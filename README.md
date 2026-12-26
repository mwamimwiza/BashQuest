# BashQuest

**Learn Linux commands by playing in a real-looking terminal.**

BashQuest is a browser-based Linux terminal trainer for self-learners and classrooms. It gives you a safe, simulated shell with its own filesystem. You complete short quests, earn XP, collect chapter badges, try open challenges, and learn the commands that real Linux users run every day.

No Linux machine is needed. The terminal runs fully in your browser, so nothing you type can touch your real computer.

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED)

---

## Features

### A real simulated shell

- A terminal built with **xterm.js** inside the browser.
- An **in-memory virtual filesystem** with a home folder, `/etc`, `/var`, `/usr`, `/opt` and `/tmp`. Files and folders stay until you reset the sandbox.
- **Pipes** (`|`), output redirection (`>`, `>>`), input redirection (`<`), error redirection (`2>`, `2>>`) and `/dev/null`.
- **Variables** (`name=value`, `$VAR`, `$1`, `$#`), **aliases**, **globs** (`*`, `?`, `[abc]`) and **quotes** help you work like in Bash.
- **Command history** with the arrow keys, `Ctrl+C` to cancel a line and `Ctrl+L` to clear the screen.
- A **reset sandbox** button to start again with a clean filesystem.

### Commands you can practice

92 simulated commands, grouped by topic:

| Topic | Commands |
| --- | --- |
| Files and folders | `pwd`, `ls`, `cd`, `mkdir`, `touch`, `rm`, `cp`, `mv`, `ln`, `stat`, `tree`, `find`, `rsync` |
| Reading and text | `cat`, `less`, `head`, `tail`, `wc`, `grep`, `sort`, `uniq`, `cut`, `tr`, `sed`, `awk`, `diff`, `tee`, `nano` |
| Shell | `echo`, `history`, `which`, `help`, `clear`, `env`, `printenv`, `export`, `unset`, `alias`, `unalias`, `source`, `exit`, `xargs`, `jobs`, `fg`, `bg`, `sleep` |
| System | `whoami`, `uname`, `date`, `sudo`, `apt`, `dpkg`, `df`, `du`, `free`, `lsblk`, `ps`, `top`, `kill`, `pkill`, `lsof`, `systemctl`, `crontab` |
| Network | `ping`, `ip`, `ifconfig`, `dig`, `curl`, `ss`, `netstat`, `ssh`, `scp`, `ssh-keygen`, `ssh-copy-id` |
| Users and permissions | `chmod`, `chown`, `useradd`, `usermod`, `groupadd`, `userdel`, `passwd`, `id`, `groups`, `who`, `last` |
| Tools | `tar`, `gzip`, `gunzip`, `sha256sum`, `git`, `docker` |

### 28 chapters, 214 quests

Every quest has a short task, an optional hint and an XP reward. A quest is checked against what you really did (the command, the files, or your location), not just against a multiple-choice answer.

1. First Steps 🚀
2. Navigating the Filesystem 🧭
3. Files & Directories 🗂️
4. Reading Files 📖
5. Text Search with grep 🔎
6. Finding Files 🕵️
7. Pipes & Filters 🔗
8. Redirection & Saving Output 🌊
9. Sorting & Deduplication 📊
10. Cutting & Translating Text ✂️
11. Counting & Slicing 🔢
12. Log Analysis 🧩
13. Wildcards & Patterns 🃏
14. Hidden Files & Dotfiles 🕳️
15. Paths & Quoting 🧵
16. System Info & Shell Tools ⚙️
17. Final Challenge 🏆
18. Superuser & Packages 🔐
19. Disk & System Resources 💾
20. Process Management 🔧
21. Network Troubleshooting 🌐
22. Terminal Text Editing ✏️
23. Shell Scripting & Automation 📜
24. Advanced Text Processing 🧪
25. Environment & Shell Config 🧬
26. Archiving, Backups & Checksums 📦
27. Remote Access & User Admin 🔑
28. Git & Linux Containers 🐳

### Open challenges

A separate section beside the chapters with 12 harder tasks and no hints. They are checked the same way as quests and give extra XP. Guests, students, teachers and admins can all try them.

### Guided lessons and cheat sheet

The **Learn** page (`/learn`) has one short lesson per chapter, links to practice quests, and a full cheat sheet with the usage and description of every command.

### Progress, XP, badges and streaks

- **XP and levels** grow as you finish quests and challenges. You level up every 250 XP.
- **Chapter badges** are earned when every quest in a chapter is complete.
- **Daily streak** counts consecutive days with saved activity. Your best streak is also kept.
- The **Dashboard** shows your level, XP bar, badges, streak, challenges and chapter progress.
- **Save codes**: export your progress (quests and challenges) as a text code and import it in a guest session, a student account or another device.

### Roles: guest, student, teacher, admin

BashQuest works for a single learner and for classrooms with the same code.

| Role | How to get it | What it can do |
| --- | --- | --- |
| **Guest** | Just open the site | Practice all chapters and challenges. Progress stays in the browser. Export a save code at any time. |
| **Student** | Enter a class code and a name on the login page | See only the chapters the teacher picked for the class, plus all open challenges. Progress is saved to the account. Import a guest save code to bring old progress into the class. |
| **Teacher** | Account created by an admin | Create classes, choose the chapters for each class, share the class code, view student progress and leaderboard, download a CSV class report, generate student passwords and answer reset requests. |
| **Admin** | Built-in account (see below) | Create teacher accounts, answer teacher reset requests, download/create/restore server backups. |

### Classrooms for teachers

- A teacher creates a class (name + selected chapters). The system generates a short **class code**.
- Students join at `/login` → **Join class** with the class code and their name.
- Students in a class only see the selected chapters. Guests and other roles still see all chapters.
- **Edit class**: the teacher can open a class and click **Edit class** to fix the name or the chapter list. After saving, every student in that class gets a notification that says what changed (name, chapters added, chapters removed).
- **Notification bell**: a bell icon sits in the top bar for every signed-in user. It shows a red counter for unread notifications and opens a list when clicked. Students see class updates there. Teachers see a notice there each time a student joins their class (and when the admin resets their password).
- The teacher page shows, for each class: the class code, covered chapters, students ranked by XP (leaderboard), quests done, challenges done, badges, current and best streak, last active time, and a button to generate a new password for a student.
- **CSV report**: one click downloads a class report with one row per student.

### Assignments, sharing, notes and more

- **Assignments and to-do list**: the teacher adds assignments (title, instructions, due date) to a class. Students see them in the **To-do list** on the dashboard, with due dates, overdue marks and a done button. The teacher sees how many students finished each one.
- **Co-teachers and class sharing**: the class owner adds another teacher as a co-teacher by email. Co-teachers can edit the class, assignments, custom quests, reports and feedback. The owner can remove co-teachers.
- **Move a class**: the owner or an admin can move a class to another teacher. The new teacher becomes the owner and gets a notification.
- **Student notes and teacher feedback**: students write private notes for any quest in the terminal. Teachers click **Notes** on a student to read the notes and send feedback on one quest (or general feedback). Students see feedback in the quest card and on the dashboard.
- **Custom teacher quests**: teachers build class quests with the same check system as the built-in quests (command pattern, earlier command, file exists / contains, directory, current directory, path missing). Students in the class see them under **Class quests** in the terminal sidebar, and their XP counts.
- **Certificates and printable progress sheets**: students open `/certificate` from the dashboard; teachers click **Sheet** on a student. The page prints or saves as PDF and shows name, class, XP, level, quests, challenges, badges, streak and class quests.
- **Multiple classes per student**: a student can join more classes from the dashboard (code only). A class switcher appears in the dashboard and in the terminal when the student has more than one class. The active class sets the chapters and to-do list.
- **One-click guest merge**: when a student signs in or joins a class in a browser that has guest progress, a checked box offers to bring that progress into the account. No typing needed.
- **Sandbox persistence**: for signed-in users the sandbox filesystem and current directory are saved on the server after each command and restored on the next visit. **Reset sandbox** starts again from the clean fixture and saves it.
- **Audit log and rate limits**: the server records sign-ins (including failures), class changes, co-teacher changes, moves, assignments, feedback, custom quests, resets, backups and admin actions. The admin page shows the latest 100 rows. Login, join and reset requests have per-IP limits; too many attempts get HTTP 429 with `Retry-After`.
- **Light theme and accessibility**: a sun/moon button switches between the dark and light themes (saved in the browser). The app has a skip link, visible focus outlines, ARIA labels, `aria-current` on navigation, and reduced-motion support. The interface and quests are in English only; translations are not built yet.
- **Job control**: put `&` at the end of a line to run a command in the background, then use `jobs`, `fg`, `bg` and `kill %1`.

### Password reset without email

- A student who forgets a password clicks "Forgot password? Ask your teacher" and enters the class code and name.
- A teacher who forgets a password clicks "Forgot password? Ask the admin" and enters their email.
- The teacher (for students) or the admin (for teachers) sees the request as a **notification** and a pending request.
- On **Approve**, the server generates a random new password and shows it once on that page. The teacher or admin gives it to the user.
- The user signs in with it and can change it later in **Settings**. No email server is needed.

### Account settings

Every signed-in user can change their name, set or change their password, and (except admins) delete their account from `/settings`. Students join with class code + name only; they can set a password in Settings to sign in from another device.

### Server backups (admin)

- The server creates one automatic backup each day in `data/backups` and keeps the last 10 files.
- Admin can create a backup now, list backups, download a copy, and restore one. Restoring replaces the current database with the backup and may end your session.

### Quest engine

- The whole terminal and quest engine is self-contained TypeScript in `src/engine`.
- It runs in the browser and in Node, so quests and challenges are checked instantly with no server round-trip.
- Quests live in four data modules under `src/engine/quests/`. Open challenges live in `src/engine/challenges.ts`.

---

## Tech stack

- **Next.js 16** (App Router) and **React 19**
- **TypeScript 5**
- **Tailwind CSS 4**
- **xterm.js** for the terminal
- **better-sqlite3** for accounts, classes and progress
- **bcryptjs** for password hashing

---

## Run locally (development)

You need **Node.js 20 or newer** (Node 24 is used for Docker).

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
npm install
npm run dev
```

Open <http://localhost:3000>.

### First admin account

On first start the server creates the admin account from these values:

| Login | Default |
| --- | --- |
| Email | `admin@bashquest.local` |
| Password | `bashquest` |

Set `BASHQUEST_ADMIN_EMAIL` and `BASHQUEST_ADMIN_PASSWORD` before the first start to choose your own admin login. After the account exists, change the password in **Settings**. The environment values are only used when no admin account exists yet.

### Quick classroom walkthrough

1. Sign in at `/login` with the admin account and open **Admin**. Create a teacher account (name, email, password).
2. Sign out and sign in as the teacher (tab **Teacher / Admin**).
3. Open **Teacher**, create a class, select its chapters, and note the class code.
4. Open `/login` in another browser or private window, use **Join class** with the code and a student name.
5. Complete quests in the terminal. The teacher page now shows the student's XP, streak and progress.
6. From the student Dashboard, import a guest save code to bring in old progress.

Other scripts:

```bash
npm run typecheck   # check types with tsc
npm run build       # build for production
```

---

## Install as a standalone server (no Docker)

This runs the production build as one self-contained Node.js server.

### 1. Get the code and install packages

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
npm install
```

### 2. Build

```bash
npm run build
```

The project uses Next.js `output: "standalone"`, so the build creates a minimal server in `.next/standalone`.

### 3. Copy the static files

Next.js does not copy static assets into the standalone folder by itself:

```bash
cp -r .next/static .next/standalone/.next/static
```

### 4. Start the server

```bash
BASHQUEST_DATA_DIR=/var/lib/bashquest \
BASHQUEST_ADMIN_EMAIL=you@example.com \
BASHQUEST_ADMIN_PASSWORD=a-strong-password \
PORT=3000 \
HOSTNAME=0.0.0.0 \
node .next/standalone/server.js
```

Open <http://localhost:3000>.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `HOSTNAME` | `0.0.0.0` | Interface the server binds to |
| `BASHQUEST_DATA_DIR` | `./data` | Folder for the SQLite database and backups |
| `BASHQUEST_ADMIN_EMAIL` | `admin@bashquest.local` | Admin email, used only when no admin exists yet |
| `BASHQUEST_ADMIN_PASSWORD` | `bashquest` | Admin password, used only when no admin exists yet |

The data folder holds `bashquest.db` and a `backups` folder. Keep it on persistent storage and back it up to keep accounts, classes and progress.

### Run it as a service (systemd example)

Create `/etc/systemd/system/bashquest.service`:

```ini
[Unit]
Description=BashQuest Linux terminal trainer
After=network.target

[Service]
Type=simple
User=bashquest
WorkingDirectory=/opt/bashquest
Environment=BASHQUEST_DATA_DIR=/var/lib/bashquest
Environment=PORT=3000
Environment=HOSTNAME=0.0.0.0
ExecStart=/usr/bin/node /opt/bashquest/.next/standalone/server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now bashquest
```

Replace `/opt/bashquest` with the folder where you put the build, and make sure the `bashquest` user can write to `/var/lib/bashquest`.

---

## Install with Docker

The repository includes a multi-stage `Dockerfile` and a `docker-compose.yml`. The image uses `node:24-bookworm-slim`, runs as a non-root user, and keeps the app data (database and backups) in the `/app/data` volume.

### Option A: Docker Compose (easiest)

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker compose up -d --build
```

Open <http://localhost:3000> and sign in with the default admin (`admin@bashquest.local` / `bashquest`), or set `BASHQUEST_ADMIN_EMAIL` and `BASHQUEST_ADMIN_PASSWORD` in `docker-compose.yml` before the first start.

Accounts, classes and progress are stored in the named volume `bashquest-data`.

```bash
docker compose logs -f        # watch logs
docker compose down           # stop (keeps data)
docker compose down -v        # stop and delete data
```

### Option B: Plain Docker

Build the image:

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker build -t bashquest .
```

Run the container:

```bash
docker run -d \
  --name bashquest \
  -p 3000:3000 \
  -e BASHQUEST_ADMIN_EMAIL=you@example.com \
  -e BASHQUEST_ADMIN_PASSWORD=a-strong-password \
  -v bashquest-data:/app/data \
  --restart unless-stopped \
  bashquest
```

Open <http://localhost:3000>.

For a first build, `npm install` runs inside Docker if no `package-lock.json` is present. When the lockfile exists, the build uses `npm ci` for exact versions.

The image includes a health check that requests `/` on the server port. The default command is `node server.js`, which starts the standalone Next.js server inside the container.

### Docker tips

- Change the port with `-p 8080:3000`.
- Mount a host folder instead of a named volume with `-v /srv/bashquest-data:/app/data`.
- To use the app behind a reverse proxy with HTTPS, keep the container on localhost and forward traffic from the proxy. Secure cookies are set automatically when the request arrives over HTTPS.

---

## Project structure

```
src/
  app/
    page.tsx                 main terminal workspace
    dashboard/page.tsx       progress dashboard, save codes, challenges
    learn/page.tsx           guided lessons and cheat sheet
    login/page.tsx           teacher/admin sign in, student sign in, join class, reset request
    settings/page.tsx        name, password, delete account
    teacher/page.tsx         classes, students, leaderboard, CSV report, reset requests
    admin/page.tsx           teacher accounts, reset requests, server backups
    chapters/[id]/page.tsx   chapter details
    api/auth/...             login, logout, current user (register is closed)
    api/progress/route.ts    load and save progress for signed-in users
    api/account/route.ts     change name/password, delete account
    api/teacher/...          join class, classes, class detail, CSV report, reset student
    api/reset-requests/...   create and handle reset requests
    api/admin/...            teachers, actions, backups and backup download
    api/notifications/...    list notifications, mark all read
    api/assignments/route.ts student to-do list and done marks
    api/notes/route.ts       own quest notes and teacher feedback
    api/student/class/route.ts  switch the active class
    api/certificate/route.ts printable progress sheet data
    api/sandbox/route.ts     load, save and clear the per-user sandbox
    api/teacher/...          classes, class edit, assignments, co-teachers,
                             transfer, feedback, custom-quests, teachers, report
    api/admin/audit/route.ts latest audit log rows (admin)
  components/                AppNav, TopBar, Sidebar, QuestCard, Workspace,
                             Dashboard, NotificationBell, ThemeToggle, ClassSwitcher,
                             StudentToDo, StudentFeedbackList, QuestNotes,
                             teacher/ClassAssignments, ClassSharing,
                             ClassCustomQuests, StudentFeedback
    app/certificate/page.tsx printable certificate / progress sheet
  engine/
    vfs.ts                   in-memory virtual filesystem
    fixtures.ts              starting filesystem for a new sandbox
    parser.ts                tokenizer for quotes, pipes, globs, redirection
    interpreter.ts           runs a command line (pipes, redirection, sudo, aliases)
    script.ts                runs shell scripts with arguments and for loops
    commands.ts              main commands (ls, cd, cat, grep, find, ...)
    cmds-shell.ts            sed, awk, tee, nano, env, alias, ...
    cmds-system.ts           apt, dpkg, df, du, free, ps, kill, ...
    cmds-net.ts              ping, ip, dig, curl, ssh, scp, users, permissions
    cmds-tools.ts            tar, gzip, sha256sum, git, docker
    cmds-more.ts             less, ln, stat, diff, systemctl, crontab, rsync, jobs, ...
    quests.ts                combines chapters and checks quest completion
    quests/helpers.ts        quest types and check builders
    quests/chapters-1..4.ts  quest and chapter data (28 chapters)
    challenges.ts            open challenges data and checks
  lib/
    db.ts                    SQLite schema, migrations, admin bootstrap, backups
    auth.ts                  password hashing, sessions, cookies, class lookup
    classes.ts               class rows, co-teachers, student access helpers
    progress.ts              server-side progress, XP (incl. custom quests) and streaks
    player.ts                guest and account progress helpers
    savecode.ts              export and import save codes as text
    audit.ts                 audit log writer
    rateLimit.ts             in-memory fixed-window rate limiter
    customQuests.ts          check validation for teacher-made quests
    sandbox.ts               serialize and restore the sandbox snapshot
tests/                       engine, check and API tests (node:test)
tsconfig.test.json           test build config (.test-dist)
.github/workflows/ci.yml     typecheck, tests, build, Docker build
.github/workflows/docker-publish.yml  GHCR image publish workflow
docs/PROXY.md                nginx and Caddy HTTPS examples
docs/DEPLOY.md               Docker, GHCR and update guide
Dockerfile                   multi-stage production image
docker-compose.yml           easy Docker run with a data volume
docker-compose.prod.yml      run the prebuilt GHCR image
```

---

## Suggested features to make BashQuest a complete tool

Built from the last list: classrooms with class codes, selected chapters and editing with notifications; assignments with due dates and a student to-do list; co-teachers, class sharing and moving a class to another teacher; student notes and teacher feedback; custom teacher quests with the same check system; certificates and printable progress sheets; multiple classes per student with a class switcher; one-click guest progress merge on sign-in; audit log and rate limits on login, join and reset requests; more commands (`less`, `xargs`, `ln`, `stat`, `diff`, `systemctl`, `crontab`, `rsync`) and job control; per-user sandbox persistence; light theme and accessibility basics; tests, CI workflow and GHCR image workflow; reverse-proxy and deploy docs.

Ideas that are not built yet:

1. **Translations (i18n)**: the interface and quests are English only. Add translated UI strings and quest text, with a language switcher.
2. **Optional email reset**: keep the notification flow, and add email as an optional extra for schools that want it.
3. **Parser extras**: `&&` and `||` command lists, `basename`, `dirname`, `patch`, `journalctl`, `more` pager with scroll keys.
4. **Font size controls, keyboard shortcuts and a high-contrast theme**.
5. **Class-level certificates**: print one sheet for the whole class or export PDF files in bulk.
6. **Assignment links to specific quests and auto-completion** when the linked quests are done.
7. **Rate-limit storage in SQLite** for deployments with several server processes.
8. **Audit log filters, export and retention settings** on the admin page.
9. **Prebuilt images on GitHub Container Registry**: the workflow is ready in `.github/workflows/docker-publish.yml`, but it needs GitHub Actions billing to be active on the account before an image can be published.
10. **Prebuilt images from the local machine**: run `docker build -t ghcr.io/mwamimwiza/bashquest:latest .` and push it with a personal access token if Actions is not available.

---

## Tests, CI and deployment docs

- `npm run typecheck` checks the TypeScript types.
- `npm run test:engine` compiles the engine tests to `.test-dist` and runs them: 28 chapters, 214 quests, 12 challenges, check logic, core shell features, the new commands and job control.
- `npm run build` makes the production build.
- After the build, `cp -r .next/static .next/standalone/.next/static` then `npm run test:api` starts the standalone server with a temporary data folder and tests the real HTTP flows: co-teachers, class move, assignments, notes and feedback, custom quests, certificates, sandbox saving, multiple classes, audit log and rate limits.
- `npm test` runs the engine and API tests together.
- CI: `.github/workflows/ci.yml` runs typecheck, tests, build and a Docker build on push and pull request.
- Image publish: `.github/workflows/docker-publish.yml` builds and pushes `ghcr.io/mwamimwiza/bashquest` on `main`, `v*` tags or manual run. It needs GitHub Actions to be enabled and billing active.
- Deployment: see `docs/DEPLOY.md` (Docker, GHCR image, updates, backups) and `docs/PROXY.md` (nginx and Caddy HTTPS examples).

---

## License

No license file is included yet. Add one (for example MIT) if you want others to reuse the code.
