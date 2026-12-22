# Release dev to main

Runs only on the founder's go. Migrations are never applied by the deploy.

## Before the merge

1. `git fetch` and `git diff --stat origin/main...origin/dev -- supabase/migrations`.
2. Duplicate migration: main has `20261222120000_close_brand_invite_by_email.sql`, dev has the same file as `20261222121000_close_brand_invite_by_email.sql`. The main copy shares its version with `20261222120000_app_events.sql`.
   - Keep dev's file, delete main's `20261222120000_close_brand_invite_by_email.sql` in the merge commit.
   - Neither copy is applied in production. The `brand_invites invitee read` policy is already gone there.
3. `npm run test:unit -- src/lib/server/db/migration-versions.test.ts` passes on the merge result.
4. `node scripts/schema-drift-check.mjs` (read-only) before and after.
