# Run BashQuest behind HTTPS (reverse proxy)

BashQuest listens on plain HTTP (`http://127.0.0.1:3000` by default). Put a reverse
proxy in front of it to add HTTPS. This is strongly recommended for classrooms and
any shared deployment.

## What the app needs from the proxy

- Forward the original `Host` header.
- Send `X-Forwarded-Proto: https`. BashQuest uses this header to mark the session
  cookie as `Secure`. Without it, the cookie stays non-secure.
- Allow request bodies of about 2 MB (save codes and sandbox snapshots). Larger
  bodies are rejected by the app.
- Keep the app port closed to the public internet. Bind it to localhost or use a
  private Docker network.

Rate limits for login, class join and password reset requests are built into the
app. They work per client IP, taken from `X-Forwarded-For` when present, so set
that header in the proxy.

## nginx example

BashQuest runs on the same host on port 3000 (`ports: "127.0.0.1:3000:3000"`):

```nginx
server {
    listen 80;
    server_name bashquest.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name bashquest.example.com;

    ssl_certificate     /etc/letsencrypt/live/bashquest.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bashquest.example.com/privkey.pem;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

Then reload nginx: `sudo nginx -t && sudo systemctl reload nginx`.

## Caddy example

Caddy gets and renews TLS certificates automatically and sets
`X-Forwarded-Proto` itself.

```caddyfile
bashquest.example.com {
    reverse_proxy 127.0.0.1:3000
    request_body {
        max_size 2MB
    }
}
```

If BashQuest runs in Docker on the same Docker network as Caddy, use the service
name instead of localhost:

```caddyfile
bashquest.example.com {
    reverse_proxy bashquest:3000
}
```

In that case remove the `ports` block from `docker-compose.prod.yml` and put both
containers on a shared Docker network.

## Docker Compose port binding

To keep the app reachable only by a proxy on the same host:

```yaml
ports:
  - "127.0.0.1:3000:3000"
```

To expose the app directly without a proxy (for example on a trusted school
network), use `"3000:3000"` or `-p 3000:3000`.

## Backups and data

The SQLite database and its backups live in `/app/data` inside the container:

- `/app/data/bashquest.db` - the database
- `/app/data/backups/` - daily automatic backups and manual backups (last 10 kept)

Admins can download and restore backups from the Admin page. For off-server
copies, back up the whole `/app/data` volume with your normal server backup tool.
