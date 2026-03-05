---
description: Git conventions for the crypto-ticketing monorepo
---

# Git Workflow

## Repository Structure (Monorepo)

```
crypto-ticketing/         ← git root
  docs/                   ← documentation (no separate package)
  backend/                ← NestJS backend
  admin/                  ← Next.js dashboard
  frontend/               ← Next.js public site (афиша, покупка, /my/*)
  mobile/                 ← Expo React Native scanner
```

## Branch Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Stable, deployable code |
| `dev` | Integration branch for features |
| `feat/<scope>/<short-name>` | Feature branches |
| `fix/<scope>/<short-name>` | Bug fixes |
| `chore/<scope>/<short-name>` | Maintenance, deps, CI |

**Scopes:** `backend`, `admin`, `frontend`, `mobile`, `docs`, `infra`, `all`

Examples:
```
feat/backend/auth-jwt
feat/admin/event-dashboard
fix/backend/verify-race-condition
chore/all/update-deps
```

## Commit Convention (Conventional Commits)

```
<type>(<scope>): <short description>

[optional body]
```

**Types:** `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `perf`
**Scopes:** `backend`, `admin`, `frontend`, `mobile`, `docs`, `prisma`, `solana`, `infra`

Examples:
```
feat(backend): add JWT authentication with wallet signature
feat(prisma): create initial schema with 10 tables
fix(backend): prevent race condition in verify endpoint
chore(backend): update @solana/web3.js to 1.95
docs: add API reference for marketplace endpoints
```

## Rules for AI Agent

1. **Never commit directly** — only propose commits, let the user review and run `git commit`.
2. **After completing a logical unit of work** — suggest a commit message to the user.
3. **Keep commits atomic** — one logical change per commit.
4. **Do not create branches** — the user manages branches manually.
5. **Ignore `.gemini/` and `.agents/`** — already in `.gitignore`.

## Initial Commit Sequence

After initializing each package, suggest commits in this order:

```bash
# 1. After monorepo setup
git add .gitignore docs/ .agents/
git commit -m "chore: init monorepo with docs and agent workflows"

# 2. After backend scaffold
git add backend/
git commit -m "feat(backend): scaffold NestJS project with Prisma and modules"

# 3. After admin scaffold
git add admin/
git commit -m "feat(admin): scaffold Next.js dashboard"

# 4. After mobile scaffold
git add mobile/
git commit -m "feat(mobile): scaffold Expo scanner app"

# 5. After frontend scaffold
git add frontend/
git commit -m "feat(frontend): scaffold public Next.js site"
```
