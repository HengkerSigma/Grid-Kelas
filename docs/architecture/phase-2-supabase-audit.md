# Phase 2 — Audit Supabase

Status: **static repository audit complete; live-project verification pending**  
Scope: schema migrations, database access paths, RLS posture, RPCs, Storage, and compatibility constraints for the Grid Kelas remake.  
Baseline: `main` at the time this audit branch was created.  
Runtime changes: **none**.

## 1. Executive summary

Grid Kelas currently uses Supabase as a server-mediated persistence layer, not as a browser-connected Supabase application:

- The browser calls the same-origin API through `public/db.js`.
- `server.js` creates the Supabase client with `SUPABASE_SERVICE_KEY` and performs database and Storage operations.
- The browser's `window.claude` adapter exposes document/collection-like operations and upload helpers. It does not expose the Supabase service key.
- Authentication and roles are implemented by Grid Kelas server sessions and application logic. The repository does not show a browser-side Supabase Auth flow.
- The legacy data model includes `app_data` key/value JSON records and relational tables such as `courses` and `course_updates`.
- Separate relational tables persist Mentari grade and activity synchronization.

**Remake implication:** React must consume stable Grid Kelas API/service contracts. Do not connect React directly to Supabase with a privileged key, and do not replace the existing session/auth model as part of frontend migration.

## 2. Current architecture and trust boundaries

| Layer | Current responsibility | Compatibility requirement |
|---|---|---|
| React / existing browser UI | UI and user interactions | No Supabase service key; use same-origin API |
| `public/db.js` | `window.claude.use('db'/'user'/'assets')` adapter | Preserve document, collection, snapshot, auth and upload contracts during extraction |
| `server.js` | Session checks, role checks, validation, database and Storage access | Keep server as authorization boundary while routes are gradually extracted |
| Supabase Postgres | `app_data`, courses, tasks, Mentari sync and related records | Preserve existing keys, constraints, relationships and JSON formats |
| Supabase Storage | uploads, certificates, attendance, media | Preserve bucket names, object IDs and URL behavior |

The server uses `@supabase/supabase-js` and the environment variable `SUPABASE_SERVICE_KEY`. The key bypasses RLS and must remain server-only. The repository's `.env.example` lists the buckets `uploads`, `certificates`, `attendance`, and `media`.

## 3. Database inventory visible in migrations

### Existing / assumed tables

| Table | Evidence and role | Audit note |
|---|---|---|
| `app_data` | Referenced by server CRUD and Mentari import RPCs; stores generic `key` / `content` records | Its creation, full columns, indexes, grants and RLS policy are not defined in the checked-in migrations |
| `courses` | Referenced by course CRUD and as the foreign-key target for `course_updates.course_code` | Pre-existing schema; full definition and policies are not present in this migration directory |
| `course_updates` | Relational course/meeting updates and task persistence | Created by the 2026-10-31 migration and extended by subsequent migrations |

### Tables created for Mentari grade synchronization

Migration: `20261123000100_mentari_personal_grade_recap.sql`.

- `quiz_import_batches`: preview/commit batch metadata and payload hash.
- `quiz_activities`: one course/meeting/pre-test or post-test activity.
- `quiz_activity_versions`: captured external activity versions.
- `quiz_import_staging`: staged student rows before commit.
- `quiz_results`: current student results.
- `quiz_result_history`: grade/status change history.
- `quiz_sync_logs`: import audit events.

The migration enables and forces RLS on these tables, revokes table privileges from `PUBLIC`, `anon`, and `authenticated`, and grants table operations to `service_role`. The commit RPC `mentari_commit_grade_import(UUID, INTEGER)` is revoked from public client roles and granted to `service_role`.

The grade commit routine checks batch state/expiry/ownership, recomputes the staged payload hash, verifies that each NIM still maps to the expected Grid Kelas account in `app_data`, and writes result history when a grade changes. A missing record does not erase a previously stored graded result.

### Tables created for Mentari activity participation

Migration: `20261128000100_mentari_activity_participation_sync.sql`.

- `mentari_activity_import_batches`: activity import payload, preview/commit state, summary and warnings.
- `mentari_activities`: activity metadata and roster participation counts.
- `mentari_activity_participants`: per-account participation state and reply/attempt metadata.

These tables also have RLS enabled and forced, with table privileges revoked from `PUBLIC`, `anon`, and `authenticated`, and granted to `service_role`. The RPC `mentari_commit_activity_import(UUID, INTEGER)` is restricted to `service_role`.

The activity commit routine locks and checks the batch, checks its owner, upserts activity rows, replaces participant rows, and verifies each NIM/account mapping against `app_data`.

## 4. Migration history and compatibility constraints

| Migration | Change | Remake constraint |
|---|---|---|
| `20261031_create_course_updates.sql` | Creates `course_updates`, unique course/meeting and course-meeting index; enables RLS | Preserve primary key, course FK and unique meeting semantics |
| `20261101_integrate_tasks_into_course_updates.sql` | Adds task fields and migrates legacy `app_data` task records into `course_updates`; removes matched legacy task records | Do not assume task records still live in `app_data`; preserve task JSON fields and task ID mapping |
| `20261107_add_task_attachments.sql` | Adds `task_attachments` JSONB array | Preserve attachment metadata format |
| `20261114_add_mentari_quiz_sync_persistence.sql` | Adds quiz persistence and `mentari_sync_quiz_submission` RPC | Preserve quiz submission idempotency and review metadata |
| `20261123000100_mentari_personal_grade_recap.sql` | Adds grade import/result/history schema and commit RPC | Preserve staging, history, ownership and NIM mapping checks |
| `20261123000200_mentari_fis_meetings_21.sql` | Allows FIS meetings 1–21 while other quiz courses remain 1–16 | Preserve the FIS exception in quiz tables |
| `20261128000100_mentari_activity_participation_sync.sql` | Adds activity import, activity and participant tables and commit RPC | Preserve three-state participation counts and account mapping |

**Important migration caution:** the task migration contains a data transformation and deletes legacy `app_data` task rows after matching them to `course_updates`. Treat it as historical, already-applied migration logic; do not rerun or rewrite it as part of the frontend remake.

## 5. Row-level security and authorization findings

### Confirmed from repository source

1. `course_updates` has RLS enabled by its initial migration. That migration does not define an explicit policy, explicit role grants/revokes, or `FORCE ROW LEVEL SECURITY`.
2. The Mentari grade tables and Mentari activity tables explicitly enable and force RLS, revoke access from public client roles, and grant access to `service_role`.
3. The server's Supabase client uses the service-role key for database and Storage access. This means RLS is not the primary authorization layer for server requests.
4. Mentari commit endpoints perform server-side session/admin checks before invoking the service-role RPCs.
5. The generic document API and other write paths therefore depend on correct server-side session, role, path and payload validation.

### Not verifiable from this repository

- Live grants and RLS policies for `app_data`, `courses`, and `course_updates`.
- Whether the live project has additional policies created manually in the Supabase Dashboard.
- Whether all four Storage buckets exist, whether they are public/private, and their live policies, size limits and MIME restrictions.
- Whether production has every migration in this directory applied in the intended order.
- Current row counts, orphan records, duplicate data, indexes and actual constraints in production.

No claim about live Supabase security or schema state should be made from this static audit alone.

## 6. Storage audit

The server configures four bucket adapters from environment variables:

- `UPLOAD_BUCKET` → `uploads`
- `CERTIFICATE_BUCKET` → `certificates`
- `ATTENDANCE_BUCKET` → `attendance`
- `MEDIA_BUCKET` → `media`

The browser asks the same-origin API to initialize an upload. The server validates the request and creates a signed upload URL using its Storage client; the browser uploads directly to that signed URL. The server records upload metadata and returns an internal URL or a public media URL depending on the bucket.

There are no Storage bucket creation or Storage policy migrations in the checked-in `supabase/migrations` directory. Bucket configuration is therefore an external deployment dependency and must be inspected in the live project before any migration or bucket cleanup.

## 7. Findings and recommended actions

| Priority | Finding | Recommended action |
|---|---|---|
| High | The backend uses a service-role key that bypasses RLS | Keep all privileged Supabase access server-side; audit every write route for session, role, path and payload validation |
| High | The foundational `app_data` and `courses` schema is assumed, not reproducibly defined in this repository | Capture the live schema, grants, policies and indexes before designing new repositories or migrations |
| High | Live migration application state is unknown | Compare production schema against all checked-in migrations before applying anything; never blindly replay historical migrations |
| Medium | `course_updates` has RLS enabled but no explicit policy/grant definition in its migration | Inspect effective live grants and policies; document intended access. Do not add policies until the service-role and any direct-client use cases are confirmed |
| Medium | Storage buckets and policies are configured outside checked-in migrations | Verify bucket visibility, allowed MIME types, file-size limits, signed URL expiry and object ownership |
| Medium | Activity import batch payload does not use the same explicit row-hash/staging immutability design as grade import | Review the preview-to-commit trust boundary and decide whether payload integrity/immutability should be strengthened in a separate backend change |
| Medium | `mentari_activities.meeting_number` permits 1–21 for all listed courses, while the quiz schema has a FIS-only 21-meeting exception | Confirm the intended activity meeting rules and align validation/database constraints in a separately reviewed migration if needed |
| Low | Activity schema still accepts `QUESTIONNAIRE`, even though the current product flow has been narrowed to quiz and forum activity | Treat as a legacy database compatibility value; confirm no active UI/collector/API emits it before considering a data/schema cleanup |

## 8. Recommended read-only verification in Supabase

Run these checks in the Supabase SQL Editor for the actual project before changing schema. They are read-only catalog queries; review the returned names and results before sharing them.

### 8.1 Tables, columns and primary/foreign/unique/check constraints

```sql
SELECT
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'app_data', 'courses', 'course_updates',
    'quiz_import_batches', 'quiz_activities',
    'quiz_activity_versions', 'quiz_import_staging',
    'quiz_results', 'quiz_result_history', 'quiz_sync_logs',
    'mentari_activity_import_batches',
    'mentari_activities', 'mentari_activity_participants'
  )
ORDER BY table_name, ordinal_position;
```

```sql
SELECT
  conrelid::regclass AS table_name,
  conname,
  contype,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid::regclass::text IN (
    'app_data', 'courses', 'course_updates',
    'quiz_import_batches', 'quiz_activities',
    'quiz_activity_versions', 'quiz_import_staging',
    'quiz_results', 'quiz_result_history', 'quiz_sync_logs',
    'mentari_activity_import_batches',
    'mentari_activities', 'mentari_activity_participants'
  )
ORDER BY table_name::text, conname;
```

### 8.2 RLS and policies

```sql
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;
```

```sql
SELECT
  schemaname, tablename, policyname,
  permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
```

### 8.3 Storage bucket metadata

```sql
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
ORDER BY name;
```

### 8.4 Migration history

If Supabase CLI migration history is used in this project, inspect its migration table and compare it to the repository migration filenames. Do not create, delete or mark migration rows manually as part of this audit.

## 9. Remake decisions

The following decisions are safe to carry into the React architecture now:

1. Define a typed browser-facing API/service layer that calls same-origin Grid Kelas endpoints.
2. Keep Supabase SDK and service-role credentials in the server layer only.
3. Model the existing `app_data` document API as a legacy compatibility adapter while new feature repositories are introduced gradually.
4. Preserve the existing collection/document key paths, `course_updates` fields, upload bucket mapping, Mentari RPC contracts and session semantics.
5. Keep server authorization authoritative. UI route guards are convenience, not security controls.
6. Add a second, explicit schema versioning/verification track before introducing new tables or changing existing constraints.

### Do not do yet

- Do not connect React directly to Supabase using a service key.
- Do not rename or delete `app_data`, `courses`, `course_updates`, or Storage buckets.
- Do not replay the task migration or other historical migrations blindly.
- Do not change RLS policies, bucket visibility, RPC signatures or existing data formats in a frontend-remake PR.
- Do not infer that a migration is applied in production merely because its SQL file exists in GitHub.

## 10. Exit criteria

This static audit is complete. The operational Supabase audit remains open until the read-only checks above confirm:

- live schema and migration history,
- effective grants and RLS policies,
- Storage bucket configuration,
- key indexes and constraints,
- row counts and basic referential integrity for the active feature tables.

After those results are reviewed, the next architecture task is the feature/integration inventory and then the final React/server/service boundaries. No runtime change is required to merge this audit document.
