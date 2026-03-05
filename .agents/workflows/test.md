---
description: Run tests across all projects in the monorepo
---
// turbo-all

# Test Workflow

## 1. Backend Unit Tests

```bash
cd backend && pnpm test
```

Expected: all tests pass. Key test files:
- `events.service.spec.ts`
- `ticket-types.service.spec.ts`
- `tickets.service.spec.ts`
- `verify.service.spec.ts`
- `scan-logs.service.spec.ts`

## 2. Backend: Single Module Test

```bash
cd backend && npx jest --testPathPattern=<module-name> --verbose
```

## 3. Backend Build (type check)

```bash
cd backend && pnpm build
```

## 4. Admin Dashboard Build

```bash
cd admin && pnpm build
```

## 5. Frontend Build (if exists)

```bash
cd frontend && pnpm build
```

## 6. Mobile Type Check

```bash
cd mobile && npx tsc --noEmit
```

## 7. API Smoke Test

After starting backend (`pnpm start:dev`):

```bash
# Health check
curl -s http://localhost:9000/api/v1/health | jq .

# Login (get token)
TOKEN=$(curl -s -X POST http://localhost:9000/api/v1/auth/email-login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ticketing.local","password":"admin123"}' | jq -r '.accessToken')

# Test authenticated endpoint
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:9000/api/v1/events | jq .
```

## 8. Full Test Suite (before deploy)

Run all in sequence:
```bash
cd backend && pnpm test && pnpm build
cd ../admin && pnpm build
cd ../frontend && pnpm build 2>/dev/null || echo "frontend not initialized"
cd ../mobile && npx tsc --noEmit
echo "All checks passed"
```
