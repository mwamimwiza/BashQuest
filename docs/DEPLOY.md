# Deploy BashQuest

BashQuest is a single Next.js server with a local SQLite database. It needs one
container (or one Node.js process) and a persistent folder for its data.

## Option 1: Docker Compose with a local build

```bash
git clone https://github.com/mwamimwiza/BashQuest.git
cd BashQuest
docker compose up -d --build
```

Open http://localhost:3000.

Accounts, classes and progress are stored in the named volume `bashquest-data`
(mounted at `/app/data`).

## Option 2: Prebuilt image from GitHub Container Registry

Images are published by the workflow `.github/workflows/docker-publish.yml` to
`ghcr.io/mwamimwiza/bashquest`. This needs GitHub Actions to run (billing must not
be locked). If the package is private, log in first:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u YOUR_GITHUB_USER --password-stdin
docker pull ghcr.io/mwamimwiza/bashquest:latest
docker compose -f docker-compose.prod.yml up -d
```

The production compose file binds the app to `127.0.0.1:3000` so it can sit
behind an HTTPS reverse proxy. See [PROXY.md](PROXY.md) for nginx and Caddy
examples. Remove the `127.0.0.1` part to expose it directly.

Plain Docker without Compose:

```bash
docker run -d \
  --name bashquest \
  -p 127.0.0.1:3000:3000 \
  -e BASHQUEST_ADMIN_EMAIL=you@example.com \
  -e BASHQUEST_ADMIN_PASSWORD=a-strong-password \
  -v bashquest-data:/app/data \
  --restart unless-stopped \
  ghcr.io/mwamimwiza/bashquest:latest
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `BASHQUEST_DATA_DIR` | `./data` (`/app/data` in Docker) | Database and backup folder. Use persistent storage. |
| `BASHQUEST_ADMIN_EMAIL` | `admin@bashquest.local` | Admin email, first start only |
| `BASHQUEST_ADMIN_PASSWORD` | `bashquest` | Admin password, first start only |
| `PORT` | `3000` | Port the server listens on |
| `HOSTNAME` | `0.0.0.0` | Interface the server binds to |

## First sign in

On the first start, when no admin account exists, the app creates one from
`BASHQUEST_ADMIN_EMAIL` and `BASHQUEST_ADMIN_PASSWORD` (or the defaults above).
Sign in as that admin, open **Settings** and change the password. Create teacher
accounts from the **Admin** page.

## Backups and restore

- The server makes one automatic backup per day in `DATA_DIR/backups` and keeps
  the last 10 files. Use the **Create backup now** button for extra copies.
- Admins can download and restore backups on the **Admin** page. Restoring
  replaces the whole database and can end open sessions.
- For off-server copies, back up the data folder or Docker volume regularly, for
  example `/srv/bashquest-data` or the `bashquest-data` volume.

## Update

```bash
git pull
docker compose up -d --build
```

For the prebuilt image:

```bash
docker pull ghcr.io/mwamimwiza/bashquest:latest
docker compose -f docker-compose.prod.yml up -d
```

Data stays in the volume across updates. Database changes are applied
automatically on start.

## Without Docker (standalone Node.js)

```bash
npm ci
npm run build
cp -r .next/static .next/standalone/.next/static
BASHQUEST_DATA_DIR=/var/lib/bashquest PORT=3000 HOSTNAME=127.0.0.1 \
node .next/standalone/server.js
```

Node.js 20 or newer is required; Node.js 24 is used for Docker and CI.

## Checklist for a public deployment

- [ ] Put the app behind HTTPS ([PROXY.md](PROXY.md)).
- [ ] Set your own admin password before the first start.
- [ ] Keep the data folder on persistent storage and back it up off-server.
- [ ] Keep the app port closed to the internet when a proxy is used.
