---
description: Code review checklist after implementing a feature
---

# Code Review Workflow

Run this after completing any feature (playbook session).

## 1. Build Check (all affected projects)

```bash
# Backend
cd backend && pnpm build

# Admin Dashboard
cd admin && pnpm build

# Frontend Public (if exists)
cd frontend && pnpm build

# Mobile (type check only)
cd mobile && npx tsc --noEmit
```

## 2. Lint & Format

```bash
cd backend && pnpm lint
cd admin && pnpm lint
```

## 3. Test

```bash
cd backend && pnpm test
```

## 4. Code Review Checklist

Review ALL created/modified files and check:

### Critical
- [ ] No race conditions (verify, seat locking, order creation)
- [ ] No N+1 queries (use `include` / `select` in Prisma)
- [ ] No memory leaks (intervals cleared in `onModuleDestroy`)
- [ ] All DB operations in transactions where needed (`$transaction`)
- [ ] No hardcoded secrets (must be ENV vars)
- [ ] No `any` in TypeScript

### Security
- [ ] JWT guards on protected endpoints (`@UseGuards(JwtAuthGuard)`)
- [ ] `@Roles()` decorator where needed
- [ ] Input validation (class-validator DTOs)
- [ ] Rate limiting on public endpoints
- [ ] Webhook signature verification

### Quality
- [ ] Error handling: NotFoundException, ConflictException, BadRequestException
- [ ] Logger usage: `this.logger.log/warn/error` (not console.log)
- [ ] DTO for every request/response
- [ ] Prisma migration created (if schema changed)
- [ ] Seed updated (if new tables added)

### Frontend
- [ ] CSS Modules + CSS Variables (no inline styles, no Tailwind)
- [ ] Dark mode works
- [ ] Responsive: 375px / 768px / 1280px
- [ ] Loading, error, empty states
- [ ] generateMetadata() for SEO

## 5. Visual Check

Open in browser and verify:
- Happy path works end-to-end
- Edge cases: empty data, invalid input, missing data
- Mobile view (375px width)

## 6. Suggest Commit

After review passes, suggest a conventional commit:
```
feat(<scope>): <short description>
```
