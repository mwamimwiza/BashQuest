# BashQuest

**Learn Linux commands by playing in a real-looking terminal.**

BashQuest is a browser-based Linux terminal trainer. It gives you a safe, simulated
shell with its own filesystem. You complete short quests, earn XP, collect chapter
badges, and learn the commands that real Linux users run every day.

No Linux machine is needed. The terminal runs fully in your browser, so nothing
you type can touch your real computer.

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED)

---

## Features

### A real simulated shell

- A terminal built with **xterm.js** inside the browser.
- An **in-memory virtual filesystem** with a home folder, `/etc`, `/var`, `/usr`,
  `/opt` and `/tmp`. Files and folders stay until you reset the sandbox.
- **Pipes** (`|`), output redirection (`>`, `>>`), input redirection (`<`),
  error redirection (`2>`, `2>>`) and `/dev/null`.
- **Variables** (`name=value`, `$VAR`, `$1`, `$#`), **aliases**, **globs**
  (`*`, `?`, `[abc]`) and **quotes** help you work like in Bash.
- **Command history** with the arrow keys, `Ctrl+C` to cancel a line and `Ctrl+L`
  to clear the screen.
- A **reset sandbox** button to start again with a clean filesystem.

### Commands you can practice

78 simulated commands, grouped by topic:

| Topic | Commands |
| --- | --- |
| Files and folders | `pwd`, `ls`, `cd`, `mkdir`, `touch`, `rm`, `cp`, `mv`, `tree`, `find` |
| Reading and text | `cat`, `head`, `tail`, `wc`, `grep`, `sort`, `uniq`, `cut`, `tr`, `sed`, `awk`, `tee`, `nano` |
| Shell | `echo`, `history`, `which`, `help`, `clear`, `env`, `printenv`, `export`, `unset`, `alias`, `unalias`, `source`, `exit` |
| System | `whoami`, `uname`, `date`, `sudo`, `apt`, `dpkg`, `df`, `du`, `free`, `lsblk`, `ps`, `top`, `kill`, `pkill`, `lsof` |
| Network | `ping`, `ip`, `ifconfig`, `dig`, `curl`, `ss`, `netstat`, `ssh`, `scp`, `ssh-keygen`, `ssh-copy-id` |
| Users and permissions | `chmod`, `chown`, `useradd`, `usermod`, `groupadd`, `userdel`, `passwd`, `id`, `groups`, `who`, `last` |
| Tools | `tar`, `gzip`, `gunzip`, `sha256sum`, `git`, `docker` |

### 28 chapters, 214 quests

Every quest has a short task, an optional hint and an XP reward. A quest is
checked against what you really did (the command, the files, or your location),
not just against a multiple-choice answer.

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

### Progress, XP and badges

- **XP and levels** grow as you finish quests. You level up every 250 XP.
- **Chapter badges** are earned when every quest in a chapter is complete.
- The **Dashboard** shows your level, XP bar, badges and chapter progress.
- **Guest mode** works at once: progress is saved in your browser.
- **Accounts** (optional) save your progress on the server in a small SQLite
  database. Passwords are hashed with bcrypt. Sessions use a secure HTTP-only cookie.
- **Save codes**: export your progress as a text code and import it on another
  device or browser.
- A **quest search** box and collapsible chapters in the sidebar.
- Works on desktop and mobile screens.

### Quest engine

- The whole terminal and quest engine is self-contained TypeScript in `src/engine`.
- It runs in the browser and in Node, so quests are checked instantly with no
  server round-trip.
- Quests live in four data modules under `src/engine/quests/`, one per group of
  seven chapters. To add a quest, add an entry to the correct file.

---

## Tech stack

- **Next.js 16** (App Router) and **React 19**
- **TypeScript 5**
- **Tailwind CSS 4**
- **xterm.js** for the terminal
- **better-sqlite3** for accounts and progress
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

Other scripts:

```bash
npm run typecheck   # check types with tsc
npm run build       # build for production
```

Progress data for a local run is stored in `data/bashquest.db` by default.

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

The project uses Next.js `output: "standalone"`, so the build creates a minimal
server in `.next/standalone`.

### 3. Copy the static files

Next.js does not copy static assets into the standalone folder by itself:

```bash
cp -r .next/static .next/standalone/.next/static
```

### 4. Start the server

```bash
BASHQUEST_DATA_DIR=/var/lib/bashquest \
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
| `BASHQUEST_DATA_DIR` | `./data` | Folder for the SQLite database (`bashquest.db`) |

Keep the data folder on persistent storage and back it up to keep accounts and
progress.

> Tip: a guest can still play if accounts are not needed. The SQLite database is
> only created when the server handles an account or progress request.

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

Replace `/opt/bashquest` with the folder where you put the build, and make sure
the `bashquest` user can write to `/var/lib/bashquest`.

---

## Install with Docker

The repository includes a multi-stage `Dockerfile` and a `docker-compose.yml`.
The image uses `node:24-bookworm-slim`, runs as a non-root user, and keeps the
app data in the `/app/data` volume.

### Option A: Docker Compose (easiest)

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker compose up -d --build
```

Open <http://localhost:3000>.

Accounts and progress are stored in the named volume `bashquest-data`.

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
  -v bashquest-data:/app/data \
  --restart unless-stopped \
  bashquest
```

Open <http://localhost:3000>.

For a first build, `npm install` runs inside Docker if no `package-lock.json` is
present. When the lockfile exists, the build uses `npm ci` for exact versions.

The image includes a health check that requests `/` on the server port. The
default command is `node server.js`, which starts the standalone Next.js server
inside the container.

### Docker tips

- Change the port with `-p 8080:3000`.
- Mount a host folder instead of a named volume with
  `-v /srv/bashquest-data:/app/data`.
- To use the app behind a reverse proxy with HTTPS, keep the container on
  localhost and forward traffic from the proxy. Secure cookies are set
  automatically when the request arrives over HTTPS.

---

## Project structure

```
src/
  app/
    page.tsx                 main terminal workspace
    dashboard/page.tsx       progress dashboard, save codes
    login/page.tsx           sign in and registration
    chapters/[id]/page.tsx   chapter details
    api/auth/...             register, login, logout, current user
    api/progress/route.ts    load and save progress for signed-in users
  components/                TopBar, Sidebar, QuestCard, Workspace, Dashboard, ...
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
    quests.ts                combines chapters and checks quest completion
    quests/helpers.ts        quest types and check builders
    quests/chapters-1..4.ts  quest and chapter data (28 chapters)
  lib/
    db.ts                    SQLite connection and schema
    auth.ts                  password hashing, sessions, cookies
    progress.ts              server-side progress sanitising and XP
    player.ts                guest and account progress helpers
    savecode.ts              export and import save codes as text
Dockerfile                   multi-stage production image
docker-compose.yml           easy Docker run with a data volume
```

---

## Suggested features to make BashQuest a complete tool

These are ideas that would make BashQuest stronger for teachers, teams and
self-learners. They are not built yet.

### Learning and content

1. **Guided lessons and command reference pages**: a short cheat sheet and
   "explain this command" panel next to the terminal, so learners can read
   while they practice.
2. **More quest validation and open challenges**: graded challenges with no step
   hints, plus support for accepting several correct command forms.
3. **Command history replay and diff view**: show the commands that solved a
   quest so a learner can compare their approach.
4. **Interactive tutorials for harder topics**: `vim` modes, job control
   (`Ctrl+Z`, `bg`, `fg`, `jobs`), `cron`, systemd units, and real script
   debugging.

### Accounts and progress

5. **Classrooms and groups**: teacher accounts, class rosters, join codes and
   per-student progress reports.
6. **Leaderboards and streaks**: optional per-class or global rankings, daily
   streaks and weekly goals.
7. **Full account settings**: change password, reset password by email, delete
   account, and merge guest progress when you sign in.
8. **Cloud sync and backup**: safe server-side backups of the SQLite database,
   and export to a downloadable JSON file.

### Terminal and platform

9. **More real commands**: `less`/`more` pager, `xargs`, `ln`, `stat`,
   `basename`/`dirname`, `diff`, `patch`, `systemctl`, `journalctl`, `crontab`,
   `rsync`, and real job control.
10. **Filesystem persistence per user**: let a signed-in user keep their sandbox
    between sessions, with a reset option.
11. **Accessibility and themes**: light theme, font size controls, screen-reader
    labels, and keyboard shortcuts.
12. **Internationalisation**: translated quest text and UI strings.
13. **Testing and CI**: unit tests for the engine and quest checks, plus a
    GitHub Actions workflow for typecheck, tests and Docker image builds.
14. **Deployment recipes**: prebuilt images on GitHub Container Registry,
    reverse-proxy examples (Caddy or Nginx), and a hosted demo link.
15. **Privacy and safety controls**: rate limits on login and register, admin
    user management, and audit logs for shared deployments.

---

## License

No license file is included yet. Add one (for example MIT) if you want others
to reuse the code.
