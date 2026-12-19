---
title: Shared Database Access (Supabase)
type: handover
status: active
tags: [MIU, database, supabase, backend]
---

# Shared Database Access (Supabase)

### Member 1 provider/policy follow-up

`20261219100000_notification_delivery_verification_policy` and
`20261219101000_verification_attempt_retention` were applied using guarded
`prisma migrate deploy` after local tests/browser checks. Checksums and the two
remote-only M3 finance migrations were preserved; no reset/seed was used.
Postchecks confirmed MIU_ID, both retention columns, email-queue RLS and no
direct browser grants. Initial connections exceeded the runtime five-second
budget; deployment used a dedicated 20-second connection budget. DIRECT_URL
must use verify-full and the same trusted Supabase CA as DATABASE_URL, rather
than a missing/disabled certificate check. See
[provider/policy handover](MEMBER1_PROVIDERS_AND_POLICY.md).

The backend uses one shared hosted PostgreSQL database (Supabase) through Prisma 7.

> **The database password is NOT stored in this repository.** Get it privately from
> the team member who administers the Supabase project (`caroladel`). Never commit it,
> paste it in a pull request or issue, or add it to any tracked file.

## 1. Connection details

| Item | Value |
| --- | --- |
| Provider | Supabase (PostgreSQL) |
| Host | `aws-1-ap-northeast-1.pooler.supabase.com` |
| Database / schema | `postgres` / `public` |
| User | `postgres.eyrgqilrkqmmkvnnezrb` |
| Password | Obtain privately (database password, not a Supabase account password or API key) |
| App port (transaction pooler) | `6543` |
| Migration port (session pooler) | `5432` |
| SSL | `verify-full` with the Supabase CA certificate |

## 2. Your local `backend/.env`

Create `backend/.env` (git-ignored). URL-encode special characters in the password
(for example `,` becomes `%2C` and `+` becomes `%2B`). Use forward slashes in the
certificate path.

```text
DATABASE_URL="postgresql://postgres.eyrgqilrkqmmkvnnezrb:<URL_ENCODED_PASSWORD>@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=verify-full&sslrootcert=<ABSOLUTE_PATH>/backend/certs/supabase-ca.crt"
DIRECT_URL="postgresql://postgres.eyrgqilrkqmmkvnnezrb:<URL_ENCODED_PASSWORD>@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=<ABSOLUTE_PATH>/backend/certs/supabase-ca.crt"
```

- `DATABASE_URL` is used by the running app. `DIRECT_URL` is used by the Prisma CLI.
- Keep your previous local settings privately (for example `.env.local.bak`, which is ignored).

## 3. SSL certificate

- Download: <https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt>
- Save as `backend/certs/supabase-ca.crt` (the `certs/` folder is git-ignored).
- Subject: Supabase Root 2021 CA. Expires 26 April 2031.
- SHA-256 fingerprint: `807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA`
- Never disable certificate validation.

## 4. Verify your setup (PowerShell, from `backend/`)

```powershell
npm ci
npm run db:generate
npm run db:check
npx prisma migrate status --config prisma7.config.ts
```

Expected: `Database connection successful.`

## 5. Rules for the shared database

- The database is shared. Coordinate with M1 before running `migrate deploy`.
- Never run `migrate reset`, `db push --force-reset` or anything that drops data.
- `npm run db:seed` refuses remote databases on purpose.
- `npm run test:db` uses only a local `miu_freelance_test` database, never Supabase.
- Use fictional data only. No real identities, ID images or payment details.

## 6. Migration state (checked 17 December 2026)

### Communication activation — checked 18 December 2026

`20261219090000_add_order_communication` was applied successfully after local
integration/browser validation. Guarded preflight confirmed it was the only
pending local migration, applied checksums matched and there were no unresolved
failed migrations. An older resolved rollback record was preserved. Postchecks
confirmed all four new tables, RLS, no direct browser-role grants and readable
Prisma models. No existing user/order was reset or seeded, connection settings
were unchanged and M3's two remote-only finance migrations were preserved.
Those finance files still need synchronizing into this checkout through normal
team integration; their history was not removed or resolved by this deployment.

### Verification activation — checked 18 December 2026

`20261218220000_add_verification_cases` was applied successfully to the shared
database after explicit user authorization. Preflight verified that it was the
only pending local migration, matched applied checksums were unchanged and no
migration had failed. Post-deploy checks confirmed the new table/indexes, RLS
and revoked direct browser-role SELECT access. Existing user data was not
reset/seeded and local connection settings were not changed.

The shared database also has `20261218220000_escrow_funding_and_fee` and
`20261218230000_escrow_actions`, which were absent from this checkout and left
unchanged. Synchronize the team's migration files before future schema work;
do not remove/resolve those history entries to make a checkout match. The table
below is the earlier 17 December snapshot, not the current full migration list.

| Migration | In `main` | Applied on Supabase |
| --- | --- | --- |
| `20261217150219_init_users` | yes | yes |
| `20261217190000_add_sessions` | no (M1 auth, unmerged) | yes |
| `20261217200000_protect_auth_tables` | no (M1 auth, unmerged) | yes |
| `20261217201000_restrict_auth_table_grants` | no (M1 auth, unmerged) | yes |
| `20261218090000_add_taxonomy` (M2) | yes | **pending** |

Open items: confirm with M1 before applying the taxonomy migration, and decide how to
insert the initial categories and skills (the seed refuses remote databases). This table
ages quickly; re-run `migrate status` before relying on it.

## 7. Ownership

- Supabase project setup: `caroladel`. Schema and migration order: M1.
- Taxonomy, projects, proposals, services and orders: M2.
- See also the Supabase sections in [backend/README.md](../../backend/README.md).
