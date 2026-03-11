# Deployment

Production deployment via Docker Compose.

## Quick Start

```bash
cd devops

# 1. Create env file
cp .env.example .env
# Edit .env — fill in all CHANGE_ME values

# 2. Create certs directory (for HTTPS)
mkdir -p certs
# Place your SSL certificates here:
#   certs/events.wizico.tech.pem
#   certs/events.wizico.tech-key.pem
#   certs/admin-events.wizico.tech.pem
#   certs/admin-events.wizico.tech-key.pem

# 3. Build and start
docker compose up -d --build

# 4. Check status
docker compose ps
docker compose logs -f backend
```

## Services

| Service    | Internal Port | Description                |
| ---------- | ------------- | -------------------------- |
| postgres   | 5432          | PostgreSQL 16              |
| redis      | 6379          | Redis 7 (cache + BullMQ)   |
| minio      | 9000 / 9001   | S3-compatible storage      |
| backend    | 9000          | NestJS API                 |
| frontend   | 3000          | Public site (Next.js)      |
| admin      | 3000          | Admin dashboard (Next.js)  |
| nginx      | 80 / 443      | Reverse proxy              |

## Domains

- `events.wizico.tech` → frontend + backend API
- `admin-events.wizico.tech` → admin + backend API

## Files

- `docker-compose.yml` — all services
- `.env.example` — template for secrets
- `nginx.conf` — reverse proxy routing
