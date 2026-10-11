# PPC security fixtures

## Phase 2A — local-only test grants

| File | Purpose |
|---|---|
| `apply-local-test-grants.sql` | GRANT SELECT/INSERT/UPDATE to `authenticated` on 23 non-finance tables. **Not a migration.** |
| `apply-local-test-grants.mjs` | Fail-closed runner: applies SQL via `supabase db query --local` only. |

### Apply (local only — do not run until approved)

```powershell
$env:PPC_ALLOW_TEST_GRANTS = 'local-only'
$env:SUPABASE_URL = 'http://127.0.0.1:54321'
pnpm test:security:grants:local
```

**Execution notes:**
- `supabase db query --local -f` rejects multi-statement files (prepared statements).
- The runner splits into individual `GRANT`s and runs each via
  `pnpm dlx supabase@latest db query --local "<full GRANT>"`.
- On Windows, Node requires `shell: true` to launch the `pnpm` shim; args with
  spaces are cmd-quoted so the GRANT stays one token (not split into
  `select` / `on` / `table` / …).
- Status preflight uses the same spawn helper and validates `API_URL` /
  `DB_URL` from `supabase status -o env` (loopback :54321 / :54322).
- Each GRANT auto-commits (CLI sessions are not shared).
- No `--linked` / `--project-ref` / `--db-url`.

The runner refuses unless:

1. `PPC_ALLOW_TEST_GRANTS=local-only`
2. `SUPABASE_URL` is exactly `http://127.0.0.1:54321` or `http://localhost:54321`
3. `supabase/config.toml` has `project_id = "ppc"`
4. Local `supabase status` reports API on loopback:54321 and DB on loopback:54322
5. No `--linked`, `--project-ref`, or `--db-url` arguments
6. Every statement in the SQL file is a `GRANT` (no finance / anon / DELETE)

### Explicitly excluded

- Finance: `fee_structures`, `invoices`, `payments`, `payment_transactions`, `receipts`
- Role `anon` (no grants)
- `DELETE` (no grants)
- Production migrations under `supabase/migrations/`

## Phase 2B — local Auth fixtures

| File | Purpose |
|---|---|
| `auth-fixture-spec.ts` | Deterministic IDs, emails, cleanup order, static validation (no I/O) |
| `service-role.ts` | Local-only service-role client loader + opt-in guards |
| `local-auth-fixtures.ts` | Auth Admin create/delete + minimum DB graph seed/cleanup |
| `apply-local-auth-fixtures.test.ts` | Gated Vitest entry (skipped unless opt-in) |

### Identities

| Actor | Email | Role |
|---|---|---|
| Student A | `rls-student-a@example.test` | student |
| Student B | `rls-student-b@example.test` | student |
| Instructor A | `rls-instructor-a@example.test` | instructor |
| Instructor B | `rls-instructor-b@example.test` | instructor |
| Admin | `rls-admin@example.test` | admin |

### Minimum graph (existing matrix only)

- Program `RLS1` → year → semester → Course A/`RLS101` + Course B/`RLS102`
- Offering A (Instructor A) + Offering B (Instructor B)
- Module on **Course B** (Student A not enrolled → E4 deny)
- Student A → Offering A only; Student B → Offering B only
- Published assignment + Student A submission on Offering A (S1 allow / S5 Instructor B deny)
- **No finance rows.** No production migration changes.

### Apply (local only — do not run until approved)

CLI `supabase status -o env` prints **`SERVICE_ROLE_KEY`** (quoted). The harness reads
**`SUPABASE_SERVICE_ROLE_KEY`**. Map the **unquoted** value only — do not keep the
surrounding `"` characters. Prefer the current local JWT from status (not a stale
`.env` value).

Vitest does **not** auto-populate `process.env` from non-`VITE_` keys. The harness
explicitly loads `.env` then `.env.local` via `tests/security/helpers/load-local-env.ts`
(and `vitest` `setupFiles`), resolving the project root from the helper module path
(not `process.cwd()`). Precedence: shell/CI wins → `.env.local` → `.env`.
Do **not** put `PPC_ALLOW_AUTH_FIXTURES` in those files.

Do **not** use `sb_secret_*` / `SECRET_KEY` as `SUPABASE_SERVICE_ROLE_KEY` for this
PostgREST client — use the legacy JWT `SERVICE_ROLE_KEY`.

```powershell
# Opt-in + fixture password: PowerShell session only — never put in .env / .env.local
$env:PPC_ALLOW_AUTH_FIXTURES = 'local-only'
$env:PPC_RLS_FIXTURE_PASSWORD = '<min-8-chars>'
# URL / keys may come from .env.local (gitignored) or the session:
# $env:SUPABASE_URL = 'http://127.0.0.1:54321'
# $env:SUPABASE_SERVICE_ROLE_KEY = '<unquoted value from status SERVICE_ROLE_KEY>'
pnpm test:security:fixtures:local
```

Cleanup only:

```powershell
$env:PPC_AUTH_FIXTURES_MODE = 'cleanup'
pnpm test:security:fixtures:local
```

If you see **PGRST301** / “No suitable key or wrong key type”, refresh the local
service-role JWT from `supabase status`, strip quotes, and ensure `.env` is not
supplying a key from another stack.

### Safety controls

1. `PPC_ALLOW_AUTH_FIXTURES=local-only` required for **every** mutating path:
   `loadServiceRoleEnv`, `createServiceRoleClient`, `cleanupLocalAuthFixtures`,
   `setupLocalAuthFixtures`, `teardownLocalAuthFixtures`
2. Keep that opt-in as a **PowerShell session variable only** (never commit / never
   persist in `.env.local`)
3. `SUPABASE_URL` must be exactly `http://127.0.0.1:54321` or `http://localhost:54321`
4. `supabase/config.toml` must have `project_id = "ppc"`
5. Service-role loader strips one pair of surrounding quotes, requires a 3-segment JWT
   with payload `role === "service_role"`, and remaps PGRST301 to a secret-free hint
6. `cleanupLocalAuthFixtures()` takes **no client argument** — always builds a verified
   local service-role client (no injection / URL-bypass path)
7. Public-row cleanup deletes by **deterministic FIXTURE_IDS only** (not by business code)
8. Auth cleanup deletes known fixture user IDs plus the five `rls-*@example.test` emails
   (bounded pagination); never unrelated users
9. Service-role key only in `fixtures/service-role.ts` — never in `helpers/clients.ts`
10. Client RLS tests use `createAuthenticatedClient(actor)` (anon key + user JWT)
11. Finance tables are not in the fixture write set

### Static checks (no DB writes)

```powershell
pnpm exec vitest run --config vitest.config.ts tests/security/auth-fixture-spec.test.ts
```

### L1/L2 authenticated RLS (read-only SELECT)

Requires: local Supabase, test GRANTs, seeded fixtures, and session password.

```powershell
$env:PPC_RLS_FIXTURE_PASSWORD = '<min-8-chars>'
pnpm exec vitest run --config vitest.config.ts tests/security/l1-rls-runtime.test.ts
```

Uses `createAuthenticatedClient` only (never service-role). Cases: I2, E4, S1, A1, F1.
Write cases (S5, I4, I3) remain deferred.
