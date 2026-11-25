# Live Streaming Platform

A self-hosted, low-latency live streaming platform where streamers broadcast from the browser, invite other streamers on stage, and interact with viewers through chat, tips, polls, raffles and more.

Built by **Group 15** as the capstone project (總整) of the Department of Electronic and Computer Engineering, National Taiwan University of Science and Technology (NTUST), Fall 2026.

> **Note:** Our demo server has been shut down. This repository is published so that anyone can run their own copy. Follow [Deploy to a server](#deploy-to-a-server) to put it online, or [Run locally](#run-locally-for-development) to develop on your own computer.
>
> The user interface is in Traditional Chinese.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Run locally (for development)](#run-locally-for-development)
- [Deploy to a server](#deploy-to-a-server)
- [Operating the server](#operating-the-server)
- [Troubleshooting](#troubleshooting)
- [Team](#team)
- [License](#license)

---

## Features

**Core**

- **Browser streaming** — go live with a camera, a microphone or a shared screen; no software to install. OBS also works through its virtual camera.
- **Low latency** — media is relayed by a WebRTC SFU (LiveKit) instead of HLS. We measured about 200 ms glass-to-glass on our test setup.
- **Co-streaming** — the host invites other streamers on stage; viewers see everyone in one grid.
- **Real-time chat** with moderation (reports, bans, admin can end a stream).

**Interaction**

- **Tips with animations** using in-site virtual coins. Every account starts with 1,000 coins and can add more through a simulated top-up; no real money is involved.
- **Live polls** created by the streamer.
- **Audience statistics** — gender, age group and country distribution of a streamer's viewers (collected at sign-up).
- **Loyalty points** earned by watching, and **badges** for active viewers.

**Extensions**

- **Paid subscriptions** (with virtual coins) — subscriber badge, custom perks text, no ads, better raffle odds.
- **Video ads managed by the admin** — upload MP4/WebM ads in the admin panel; viewers see a pre-roll ad, and streamers can trigger a mid-roll break. Subscribers and the streamer skip ads; streamers earn coins for completed views.
- **Raffles** — viewers enter by typing a keyword in chat; subscribers get a weight multiplier that the streamer can adjust.

**Admin panel** — overview, live streams, users, reports, and ads.

---

## Architecture

![Architecture](docs/architecture.png)

- **Media** (video and audio) goes directly between browsers and **LiveKit**, the media server. The backend never touches media.
- The **backend** (Node.js) issues LiveKit access tokens, stores data in **MySQL**, and pushes real-time events (chat, tips, polls, ads, raffles) through **Socket.io**.
- **Caddy** is the single entry point. It serves the built frontend, forwards `/api` and `/socket.io` to the backend, forwards the LiveKit domain to LiveKit, and obtains HTTPS certificates automatically.
- Everything runs on **one Linux server** with **Docker Compose**.
- No domain name is needed: [sslip.io](https://sslip.io) turns an IP address into a hostname (`app.20-1-2-3.sslip.io` resolves to `20.1.2.3`), which is enough for HTTPS certificates.

---

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, Vite, React Router, `livekit-client`, `@livekit/components-react`, `socket.io-client`, Recharts |
| Backend | Node.js 24, Express 5, Socket.io, Prisma 6, Zod, JSON Web Tokens, `livekit-server-sdk`, Multer |
| Database | MySQL 8.4 |
| Media server | LiveKit (self-hosted, WebRTC SFU) |
| Web server | Caddy 2 (automatic HTTPS) |
| Infrastructure | Docker Compose on an Ubuntu 24.04 VM (we used Azure), GitHub Actions for deployment |

---

## Repository layout

```
.
├── frontend/                React app (Vite)
├── backend/                 Express + Socket.io API
│   ├── prisma/              Database schema, migrations, test data (seed.js)
│   └── src/                 routes/, socket/, lib/, jobs/ ...
├── infra/                   Everything for the server
│   ├── docker-compose.yml       Production: caddy, livekit, mysql, backend
│   ├── docker-compose.dev.yml   Local development: MySQL only
│   ├── Caddyfile
│   ├── deploy.sh                Pull, build the frontend, restart services
│   ├── backup.sh                Daily database + ad video backup
│   ├── *.example                Templates for the three secret config files
│   └── loadtest/                Chat load test script
└── .github/workflows/deploy.yml Auto-deploy when main changes
```

---

## Run locally (for development)

This runs the frontend and backend on your computer. To keep things simple, it uses the free tier of **LiveKit Cloud** as the media server instead of self-hosting LiveKit.

### Prerequisites

- [Node.js](https://nodejs.org/) 22 or newer (we used 24)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (only to run MySQL)
- Git
- A free [LiveKit Cloud](https://cloud.livekit.io/) account

### 1. Get the code

```bash
git clone https://github.com/ThomasHuangHsiang/live-streaming-platform.git
cd live-streaming-platform
```

### 2. Start MySQL

```bash
cd infra
docker compose -f docker-compose.dev.yml up -d
cd ..
```

This starts MySQL on `localhost:3306` with user `root`, password `devroot`, and a database named `live`. These credentials are for local use only.

### 3. Get LiveKit Cloud keys

In LiveKit Cloud, create a project, then create an API key in the project's settings. Note three values: the project URL (`wss://xxxx.livekit.cloud`), the API key, and the API secret.

### 4. Configure and start the backend

```bash
cd backend
cp .env.example .env        # Windows PowerShell: copy .env.example .env
```

Fill in `backend/.env`:

```ini
PORT=3000
DATABASE_URL=mysql://root:devroot@localhost:3306/live
JWT_SECRET=any-long-random-string
LIVEKIT_URL=wss://xxxx.livekit.cloud
LIVEKIT_API_URL=https://xxxx.livekit.cloud
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
```

Then install, create the tables, and start:

```bash
npm install
npx prisma migrate dev      # creates all tables
npx prisma db seed          # optional: test accounts, see below
npm run dev                 # http://localhost:3000/api/health should return {"ok":true}
```

> Always run `npx prisma ...` **inside `backend/`**. Run elsewhere, `npx` downloads the newest Prisma (7 or later), which this project does not support.

The seed creates test accounts `streamer1` and `viewer1` to `viewer7`, all with the password `123456`. **Never run the seed on a public server.**

### 5. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api` and `/socket.io` to the backend on port 3000.

To test streaming, open the site in two browser windows (for example, a normal window and a private window), log in as two different users, start a stream in one and watch it in the other.

### Limitations of local development

- LiveKit Cloud cannot send webhooks to `localhost`, so viewer sessions are not recorded and audience statistics stay empty. Everything else works.
- Phones cannot use the camera over plain `http://` on your LAN. To test with a phone, deploy to a server (HTTPS) as described below.

### Code style

The code is formatted with [Prettier](https://prettier.io/) using `.prettierrc.json`. Before committing, run this from the repository root:

```bash
npx prettier@3 --write .
```

---

## Deploy to a server

This puts the whole platform online with HTTPS on a single Linux VM. You do **not** need a domain name. Expect about one hour the first time.

### What you need

| Item | Requirement |
| --- | --- |
| Server | Ubuntu 24.04 (22.04 also works), **2 vCPU and 4 GB RAM** or more, a **static public IPv4 address**. We used an Azure `Standard_B2s`; any cloud provider works. |
| Firewall | Inbound ports listed in step 1 |
| Your computer | An SSH client (built into Windows 10/11, macOS and Linux) |

> Cloud VMs are billed while they run. Stop (deallocate) the VM when you are not using it, or set up auto-shutdown.

The commands below assume the Linux user is `azureuser` and the project lives in `/opt/live`. `deploy.sh`, `backup.sh` and the GitHub Actions workflow use the path `/opt/live`, so keep it unless you also edit those files.

### Step 1 — Create the VM and open ports

Create an Ubuntu VM with SSH key login. On Azure: **Create a resource → Virtual machine**, image *Ubuntu Server 24.04 LTS*, size *B2s*, authentication *SSH public key*, and allow inbound port 22.

Then open these inbound ports in the cloud firewall (on Azure: VM → **Networking → Add inbound port rule**):

| Port | Protocol | Used by |
| --- | --- | --- |
| 22 | TCP | SSH (ideally restricted to your own IP) |
| 80 | TCP | HTTP, needed to obtain HTTPS certificates |
| 443 | TCP | HTTPS: website, API, chat, LiveKit signaling |
| 7881 | TCP | LiveKit media fallback over TCP |
| 50000–60000 | UDP | LiveKit media (WebRTC) |

Leave Ubuntu's own firewall (`ufw`) disabled, which is the default on Azure, so there is only one firewall to manage.

Note the VM's **public IP**, for example `20.1.2.3`. Make sure it is static, because your HTTPS hostnames are derived from it.

### Step 2 — Install Docker

Connect to the VM:

```bash
ssh azureuser@20.1.2.3
```

Then run:

```bash
sudo apt update && sudo apt upgrade -y

# Docker Engine + Docker Compose (official install script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

# 2 GB swap, so building the frontend does not run out of memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

exit
```

Log in again with `ssh` so the `docker` group takes effect, then check that `docker run --rm hello-world` works without `sudo`.

### Step 3 — Get the code

```bash
sudo mkdir -p /opt/live && sudo chown $USER:$USER /opt/live
git clone https://github.com/ThomasHuangHsiang/live-streaming-platform.git /opt/live
```

If you forked the repository, clone your fork instead.

### Step 4 — Choose your hostnames

Take your public IP and replace the dots with dashes. For `20.1.2.3`:

| Purpose | Hostname |
| --- | --- |
| Website + API | `app.20-1-2-3.sslip.io` |
| LiveKit | `lk.20-1-2-3.sslip.io` |

If you own a domain, you can use it instead (for example `live.example.com` and `lk.example.com`); create two DNS `A` records pointing to the VM's IP.

### Step 5 — Generate secrets

Run these on the VM and keep the output somewhere safe:

```bash
# LiveKit API key and secret
docker run --rm livekit/livekit-server generate-keys

# JWT secret
openssl rand -hex 32

# MySQL root password
openssl rand -hex 24
```

### Step 6 — Create the three config files

All three files live in `infra/`, are listed in `.gitignore`, and must **never** be committed.

```bash
cd /opt/live/infra
cp .env.example .env
cp backend.env.example backend.env
cp livekit.yaml.example livekit.yaml
```

Edit each one with `nano <file>` (save with `Ctrl+O`, `Enter`, exit with `Ctrl+X`):

**`infra/.env`** — hostnames and database password

```ini
APP_DOMAIN=app.20-1-2-3.sslip.io
LK_DOMAIN=lk.20-1-2-3.sslip.io
MYSQL_ROOT_PASSWORD=<MySQL password from step 5>
```

**`infra/backend.env`** — backend settings

```ini
PORT=3000
JWT_SECRET=<JWT secret from step 5>
LIVEKIT_URL=wss://lk.20-1-2-3.sslip.io
LIVEKIT_API_URL=https://lk.20-1-2-3.sslip.io
LIVEKIT_API_KEY=<API key from step 5>
LIVEKIT_API_SECRET=<API secret from step 5>
```

Do not add `DATABASE_URL`; `docker-compose.yml` builds it from `MYSQL_ROOT_PASSWORD`.

**`infra/livekit.yaml`** — media server settings. Replace both `YOUR_API_KEY` placeholders and `YOUR_API_SECRET`:

```yaml
keys:
  APIxxxxxxxx: xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
webhook:
  api_key: APIxxxxxxxx
```

YAML is sensitive to indentation: use two spaces, never tabs.

### Step 7 — Build and start everything

```bash
bash /opt/live/infra/deploy.sh
```

The script pulls the latest code, builds the frontend inside a Node container, then builds and starts all four services. The first run takes several minutes. When the backend starts, it applies the database migrations automatically.

Check that all four services are running:

```bash
cd /opt/live/infra
docker compose ps
```

`caddy`, `livekit`, `mysql` and `backend` should all be `Up` (`mysql` also shows `healthy`).

### Step 8 — Verify

1. Watch Caddy obtain the certificates: `docker compose logs caddy | grep -i "certificate obtained"` should show one line for each hostname. This can take a minute after the first start.
2. Open `https://app.20-1-2-3.sslip.io/api/health` — it should show `{"ok":true}`.
3. Open `https://app.20-1-2-3.sslip.io`, register an account, and start a stream from the studio page.
4. On a second device (for example, a phone on mobile data), register another account and watch the stream. If you see video and can chat, everything works.

### Step 9 — Create an admin account

Register an account on the website as usual (for example `admin`, with a strong password), then promote it:

```bash
cd /opt/live/infra && source .env
docker compose exec mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" live \
  -e "UPDATE User SET role='ADMIN' WHERE username='admin';"
```

Log out and in again; the admin panel is at `/admin`. Upload ad videos there under the **Ads** tab.

### Step 10 (optional) — Auto-deploy with GitHub Actions

`.github/workflows/deploy.yml` connects to the VM over SSH and runs `deploy.sh` every time `main` changes. To use it in your fork:

1. On the VM, create a key that GitHub will use to log in:
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
   cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys
   cat ~/.ssh/github_deploy          # the private key, copy all of it
   ```
2. In your fork: **Settings → Secrets and variables → Actions → New repository secret**
   - `VM_HOST`: the VM's public IP
   - `VM_SSH_KEY`: the private key printed above, including the `BEGIN` and `END` lines
3. If your Linux user is not `azureuser`, change `username:` in `deploy.yml`.
4. Push to `main`, or run the workflow manually from the **Actions** tab.

### Step 11 (optional) — Daily backups

`backup.sh` dumps the database and archives uploaded ad videos into `/opt/backups`, keeping 7 days.

```bash
sudo mkdir -p /opt/backups && sudo chown $USER:$USER /opt/backups
crontab -e
```

Add this line (runs every day at 01:30 server time):

```
30 1 * * * bash /opt/live/infra/backup.sh >> /opt/backups/backup.log 2>&1
```

Test it once with `bash /opt/live/infra/backup.sh` and check that files appear in `/opt/backups`.

To restore a database backup:

```bash
cd /opt/live/infra && source .env
gunzip -c /opt/backups/live-YYYY-MM-DD.sql.gz | docker compose exec -T mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" live
```

---

## Operating the server

Run these on the VM inside `/opt/live/infra`:

```bash
docker compose ps                            # are all services running?
docker compose logs -f --tail 100 backend    # live backend logs (Ctrl+C to leave)
docker compose logs -f --tail 100 livekit    # live LiveKit logs
docker compose restart backend               # restart one service
docker stats                                 # CPU and memory usage
bash /opt/live/infra/deploy.sh               # update to the latest code
```

If the public IP changes, update the hostnames in `infra/.env` and `infra/backend.env`, then run `docker compose up -d --force-recreate`.

### Load test

`infra/loadtest/chat-load.js` opens many guest connections to one stream and measures chat delivery delay:

```bash
cd infra/loadtest
npm install
node chat-load.js https://app.20-1-2-3.sslip.io 100 <streamId> [login token]
```

---

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| The site does not open, or the browser shows a certificate error | Ports 80/443 are not open, or the IP in `APP_DOMAIN` / `LK_DOMAIN` is wrong. Check `docker compose logs caddy`. |
| Caddy logs show many requests for random paths | Normal internet scanners. Ignore them. |
| `502 Bad Gateway` on `/api/...` | The backend is not running. Check `docker compose logs backend`; usually a wrong value in `backend.env`. |
| `502` on the LiveKit hostname, LiveKit logs `api_key is required to use webhooks` | `livekit.yaml` has a wrong key or indentation. The key under `webhook:` must exactly match one under `keys:`. |
| The page loads and chat works, but video stays black or never connects | UDP 50000–60000 or TCP 7881 is blocked in the cloud firewall. |
| `no configuration file provided` | Run `docker compose` commands inside `/opt/live/infra`. |
| Locally, Prisma complains about `url` in `schema.prisma` or `prisma.config.ts` | Prisma 7+ was installed. Run `npm i prisma@6 @prisma/client@6` in `backend/` and delete any `prisma.config.ts`. |
| `git pull` on the VM refuses because of local changes | Files were edited directly on the server. Run `git status`, move or revert those files, and make changes through Git instead. |

---

## Security notes

- Never commit `infra/.env`, `infra/backend.env`, `infra/livekit.yaml` or `backend/.env`. They are already in `.gitignore`.
- Never run `npx prisma db seed` on a public server; it creates accounts with the password `123456`.
- Virtual coins are for demonstration only. The platform does not process real payments.

---

## Team

| Member | Area | GitHub |
| --- | --- | --- |
| 黃偉翔 | Infrastructure & deployment (Azure, Docker, Caddy, LiveKit, CI/CD); extension features | [@ThomasHuangHsiang](https://github.com/ThomasHuangHsiang) |
| 廖英富 | Backend (API, Socket.io, database) | [@Elton0615](https://github.com/Elton0615) |
| 顏廷安 | Frontend (React UI) | [@Andy-Yen](https://github.com/Andy-Yen) |

---

## License

[MIT](LICENSE)
