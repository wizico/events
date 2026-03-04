---
description: Initialize a new module in the backend (NestJS)
---
// turbo-all

# Create Backend Module

Follow these steps to create a new NestJS module:

1. Read the relevant documentation first:
```bash
cat docs/02-architecture.md
cat docs/03-data-model.md
cat docs/04-api-reference.md
```

2. Generate the NestJS module scaffold:
```bash
cd backend && npx nest g module modules/<module-name> --no-spec
npx nest g controller modules/<module-name> --no-spec
npx nest g service modules/<module-name> --no-spec
```

3. Create the DTO directory and files:
```bash
mkdir -p backend/src/modules/<module-name>/dto
```

4. Create DTOs based on the API reference (docs/04-api-reference.md):
- Use `class-validator` decorators for validation
- Use `class-transformer` for transformation
- All DTOs must have strict TypeScript types (no `any`)

5. Implement the service with Prisma:
- Inject `PrismaService`
- Use `$transaction()` for atomic operations
- Handle errors with NestJS `HttpException`

6. Write unit tests:
```bash
cd backend && npx jest --testPathPattern=<module-name>
```

7. Verify the module compiles:
```bash
cd backend && npm run build
```
