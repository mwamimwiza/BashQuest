# BashQuest

**Learn Linux commands by playing in a real-looking terminal.**

BashQuest is a browser-based Linux terminal trainer for self-learners and classrooms. It gives you a safe, simulated shell with its own filesystem. You complete short quests, earn XP, collect chapter badges, try open challenges, and learn the commands that real Linux users run every day. No Linux machine is needed: the terminal runs in your browser, so nothing you type can touch your computer.

## Features

### Terminal sandbox

- xterm.js terminal in the browser with an in-memory virtual filesystem (`/etc`, `/var`, `/usr`, `/opt`, `/tmp`, home `~`). Files stay until you click **Reset sandbox**.
- Pipes (`|`), output redirection (`>`, `>>`), input redirection (`<`), error redirection (`2>`, `2>>`), `/dev/null`.
- Variables (`name=value`, `$VAR`, `$1`, `$#`), aliases, globs (`*`, `?`, `[abc]`), quotes, command history with arrow keys, `Ctrl+C` and `Ctrl+L`.
- 78 commands: `pwd ls cd mkdir touch rm cp mv tree find cat head tail wc grep sort uniq cut tr sed awk tee nano echo history which help clear env printenv export unset alias unalias source exit whoami uname date sudo apt dpkg df du free lsblk ps top kill pkill lsof ping ip ifconfig dig curl ss netstat ssh scp ssh-keygen ssh-copy-id chmod chown useradd usermod groupadd userdel passwd id groups who last tar gzip gunzip sha256sum git docker`.

### Quests, badges and streaks

- **28 chapters, 214 quests**. Each quest has a task, a hint and XP, and is checked against the command, files and location you really used.
- **12 open challenges** in a separate section with no hints and extra XP.
- **XP and levels** (level up every 250 XP), **chapter badges**, **daily streak** and **best streak**.
- **Dashboard** with XP bar, badges, challenges, streak, save codes and learning path.

### Guided lessons and cheat sheet

The **Learn** page (`/learn`) has one lesson per chapter, links to practice quests, open challenges, and a cheat sheet with the usage and description of every command.

### Roles

| Role | How to get it | What it can do |
| --- | --- | --- |
| **Guest** | Open the site | Practice all chapters and challenges. Progress stays in the browser. Export a save code. |
| **Student** | Enter a class code and a name at `/login` → Join class | See only the chapters picked by the teacher, plus all open challenges. Progress is saved to the account. Import a guest save code to bring old progress into the class. |
| **Teacher** | Account created by an admin | Create classes with selected chapters, edit a class later, share class codes, see student progress and leaderboard (XP, quests, challenges, badges, streak, last active), download a CSV class report, generate student passwords, answer reset requests. |
| **Admin** | Built-in account, see below | Create teacher accounts, answer teacher reset requests, create/download/restore server backups. |

### Classrooms

- A teacher creates a class (name + chapters). The system makes a 6-character **class code**.
- Students join with the class code and a name. Students in a class only see the selected chapters; guests see all chapters.
- The teacher can click **Edit class** on a class to fix its name or chapter list. After saving, every student in that class gets a notification that says what changed (name, chapters added, chapters removed).
- **Notification bell**: every signed-in user sees a bell icon in the top bar. It shows a red counter for unread notifications and opens the list when clicked. Students see class updates there. Teachers see a notice there each time a student joins their class (and when the admin resets their password).
- The teacher page shows the class code, covered chapters, students ranked by XP, and a **CSV report** (one row per student).

### Password reset without email

- Student: `/login` → Student → "Forgot password? Ask your teacher" (class code + name).
- Teacher: `/login` → Teacher/Admin → "Forgot password? Ask the admin" (email).
- The teacher (for students) or admin (for teachers) sees a **notification** and a pending request.
- **Approve** makes the server generate a random new password and show it once on the page. The user signs in with it and changes it in **Settings**. No email server is needed.

### Account settings

At `/settings` every signed-in user can change their name, set or change their password, and (except admins) delete their account. Students join with class code + name only; they set a password in Settings to sign in on another device.

### Server backups (admin)

- One automatic backup each day in `data/backups`, keeping the last 10 files, plus a **Create backup now** button.
- Admin can list, download and restore backups. Restoring replaces the current database and may end your session.

### Save codes

Export progress (quests + challenges) as a text code (`BASHQUEST1:...`) and import it on another device or inside a student account.

## Tech stack

Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, xterm.js, better-sqlite3, bcryptjs.

## Run locally (development)

Node.js 20 or newer (Node 24 is used for Docker).

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
npm install
npm run dev
```

Open http://localhost:3000.

### First admin account

On first start the server creates an admin account:

| Login | Default |
| --- | --- |
| Email | `admin@bashquest.local` |
| Password | `bashquest` |

Set `BASHQUEST_ADMIN_EMAIL` and `BASHQUEST_ADMIN_PASSWORD` before the first start to choose your own login. After the account exists, change the password in **Settings**; the env values are only used when no admin exists yet.

### Quick classroom walkthrough

1. Sign in as admin and open **Admin**. Create a teacher account.
2. Sign out and sign in as the teacher (tab **Teacher / Admin**).
3. Open **Teacher**, create a class, select its chapters, note the class code.
4. In another browser or private window, open `/login` → **Join class** with the code and a student name.
5. Solve quests in the terminal. The teacher page shows XP, streak and progress.
6. A guest can export a save code from the Dashboard and import it in a student account.
7. On the teacher page, click **Edit class** to fix the name or chapters. The student sees the change in the notification bell.

Other scripts: `npm run typecheck`, `npm run build`.

## Standalone server (no Docker)

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
npm install
npm run build
cp -r .next/static .next/standalone/.next/static
BASHQUEST_DATA_DIR=/var/lib/bashquest \
BASHQUEST_ADMIN_EMAIL=you@example.com \
BASHQUEST_ADMIN_PASSWORD=a-strong-password \
PORT=3000 HOSTNAME=0.0.0.0 \
node .next/standalone/server.js
```

Open http://localhost:3000.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `HOSTNAME` | `0.0.0.0` | Interface the server binds to |
| `BASHQUEST_DATA_DIR` | `./data` | Folder for the SQLite database and backups |
| `BASHQUEST_ADMIN_EMAIL` | `admin@bashquest.local` | Admin email, first start only |
| `BASHQUEST_ADMIN_PASSWORD` | `bashquest` | Admin password, first start only |

Keep the data folder on persistent storage and back it up to keep accounts, classes and progress.

### systemd example

`/etc/systemd/system/bashquest.service`:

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

Then `sudo systemctl daemon-reload && sudo systemctl enable --now bashquest`.

## Docker

The repository has a multi-stage `Dockerfile` and a `docker-compose.yml`. The image uses `node:24-bookworm-slim`, runs as a non-root user, keeps data in `/app/data`, and includes a health check.

### Docker Compose (easiest)

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker compose up -d --build
```

Open http://localhost:3000. Default admin: `admin@bashquest.local` / `bashquest`. To set your own admin before first start, add `BASHQUEST_ADMIN_EMAIL` and `BASHQUEST_ADMIN_PASSWORD` under `environment:` in `docker-compose.yml`.

Accounts, classes and progress live in the named volume `bashquest-data`:

```bash
docker compose logs -f        # watch logs
docker compose down           # stop (keeps data)
docker compose down -v        # stop and delete data
```

### Plain Docker

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker build -t bashquest .
docker run -d \
  --name bashquest \
  -p 3000:3000 \
  -e BASHQUEST_ADMIN_EMAIL=you@example.com \
  -e BASHQUEST_ADMIN_PASSWORD=a-strong-password \
  -v bashquest-data:/app/data \
  --restart unless-stopped \
  bashquest
```

Open http://localhost:3000.

If `package-lock.json` is missing, Docker runs `npm install`; when the lockfile exists it uses `npm ci`. The container command is `node server.js`.

### Docker tips

- Change the port with `-p 8080:3000`.
- Mount a host folder with `-v /srv/bashquest-data:/app/data`.
- Behind an HTTPS reverse proxy, forward traffic to the container on localhost. Secure cookies are set automatically for HTTPS requests.

## Project structure

```
src/
  app/
    page.tsx                 terminal workspace
    dashboard/page.tsx       progress, save codes, challenges, learning path
    learn/page.tsx           guided lessons and cheat sheet
    login/page.tsx           teacher/admin sign in, student sign in, join class, reset request
    settings/page.tsx        name, password, delete account
    teacher/page.tsx         classes, edit class, students, leaderboard, CSV report, reset requests
    admin/page.tsx           teacher accounts, reset requests, server backups
    chapters/[id]/page.tsx   chapter details
    api/auth/...             login, logout, current user (register is closed)
    api/progress/route.ts    load and save progress
    api/account/route.ts     change name/password, delete account
    api/teacher/...          join, classes, class detail/edit, CSV report, reset student
    api/reset-requests/...   create and handle reset requests
    api/admin/...            teachers, actions, backups, backup download
    api/notifications/...    list notifications, mark all read
  components/                AppNav, TopBar, Sidebar, QuestCard, Workspace, Dashboard, NotificationBell
  engine/
    vfs.ts, fixtures.ts, parser.ts, interpreter.ts, script.ts
    commands.ts, cmds-shell.ts, cmds-system.ts, cmds-net.ts, cmds-tools.ts
    quests.ts, quests/helpers.ts, quests/chapters-1..4.ts
    challenges.ts            open challenges data and checks
  lib/
    db.ts                    SQLite schema, migrations, admin bootstrap, backups
    auth.ts                  password hashing, sessions, cookies, class lookup
    progress.ts              progress, XP and streaks
    player.ts, savecode.ts   guest/account helpers and save codes
Dockerfile, docker-compose.yml
```

## Suggested next features

Already built: classrooms with class codes and selected chapters, class editing with student notifications, notification bell for all signed-in users, teacher reports (on-screen + CSV), leaderboards and streaks, notification-based password reset, account settings, guided lessons and cheat sheet, open challenges, server backups.

Not built yet:

1. **Assignments with due dates** and a student to-do list.
2. **Co-teachers and class sharing**, plus moving a class to another teacher.
3. **Student notes and teacher feedback** on quests.
4. **Custom teacher quests** using the same check system.
5. **Certificates and printable progress sheets**.
6. **Optional email reset** alongside the notification flow.
7. **Multiple classes per student** with a class switcher.
8. **One-click guest progress merge** when a student signs in.
9. **Audit log and rate limits** for shared deployments.
10. **More commands** (`less`, `xargs`, `ln`, `stat`, `diff`, `systemctl`, `crontab`, `rsync`) and job control.
11. **Per-user sandbox persistence** between sessions.
12. **Light theme, accessibility and translations**.
13. **Tests and CI** for the engine, checks and API routes.
14. **Prebuilt images** on GitHub Container Registry and proxy examples.

## License

No license file is included yet. Add one (for example MIT) if you want others to reuse the code.
