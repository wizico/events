---
description: Safe Prisma migration workflow
---

# Prisma Migration Workflow

Use this workflow whenever the Prisma schema is modified.

## 1. Before Modifying Schema

Check current migration status:
```bash
cd backend && npx prisma migrate status
```

Verify no pending migrations before adding new changes.

## 2. Modify Schema

Edit `backend/prisma/schema.prisma`.

Rules:
- UUID for all primary keys (`@id @default(uuid())`)
- `@db.Timestamptz()` for all DateTime fields
- `@map("snake_case")` for all field names
- `@@map("table_name")` for all models
- Add indexes for foreign keys and frequently queried fields
- Use String (not enum) for status fields — more flexible for migrations
- Nullable fields for new columns on existing tables (avoids data loss)

## 3. Create Migration

```bash
cd backend && npx prisma migrate dev --name <descriptive-name>
```

Naming convention: `<action>_<what>`
Examples:
- `add_venues_and_event_seats`
- `add_order_fees`
- `add_public_event_fields`

## 4. Verify Migration SQL

Check the generated SQL:
```bash
cat backend/prisma/migrations/*_<name>/migration.sql
```

Look for:
- No `DROP TABLE` or `DROP COLUMN` (unless intentional)
- `ALTER TABLE ... ADD COLUMN` with DEFAULT where needed
- Indexes created
- Foreign keys with correct ON DELETE behavior

## 5. Update Seed (if needed)

If new tables were added, update `backend/prisma/seed.ts`:
```bash
cd backend && npx prisma db seed
```

## 6. Regenerate Client

This happens automatically during `migrate dev`, but if needed:
```bash
cd backend && npx prisma generate
```

## 7. Build Check

```bash
cd backend && pnpm build
```

## 8. Recovery: Reset (DEV ONLY)

If migration state is broken (never in production!):
```bash
cd backend && npx prisma migrate reset --force
```

This will:
1. Drop the database
2. Recreate it
3. Apply all migrations
4. Run seed

## Common Mistakes to Avoid

- **DO NOT** rename columns — add new, migrate data, drop old
- **DO NOT** change column types without a data migration plan
- **DO NOT** add NOT NULL columns without DEFAULT on existing tables
- **DO NOT** modify migration files after they've been applied
- **ALWAYS** check `migrate status` before creating new migrations
