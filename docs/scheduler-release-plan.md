# Scheduler release plan: publish and the generation inputs

The smallest way to turn on Publish for one store in production, and what has
to exist for it. Nothing here has been applied. Every SQL block is for Jorge to
run in the Supabase SQL editor when he decides to, in the order given, and each
stage has its own way back.

Written 16 Dec 2026 against PR #570 (head and base are in the pull request).

## Where production is today

Read from the live project (`dydfevdnpppvxgdptiwv`) and Vercel on 16 Dec,
read-only:

- The live database has the draft tables only: `scheduler_policy.draft_grants`
  (0 rows), `scheduler_policy.pilot_scope` (0 rows), `scheduler_private.heads`
  (1 row) and the audit, receipts and versions tables. It has no publication
  tables, no capture tables and no `publication_grants_v2`. The roles that exist
  are `scheduler_runtime` and `scheduler_executor`.
- `public.app_data` has one trigger of its own today.
- Production has `VITE_SCHEDULER_CALENDAR=1`, so the calendar entry is already
  in the build. The draft pilot switches (`VITE_SCHEDULER_DRAFT_PILOT`,
  `SCHEDULER_DRAFT_PILOT_ENABLED`) are `0` since 19 Nov, and the other planner
  variables from that demo are still there unused.
- `/api/scheduler-manual` answers 503 in production. Only a preview with
  `SCHEDULER_MANUAL_STAGING=1` pointed at the staging project gets a working
  composition (`api/_scheduler-manual-staging.mjs`), and that file refuses any
  other project.

## What stays off until it is turned on

| Piece | Off by | Turned on by |
| --- | --- | --- |
| The endpoint (load, save, review, publish, own read) | No production composition exists, so it answers 503 | Stage 2: a new flag and a new composition file |
| Save and Publish in the calendar | `VITE_SCHEDULER_DRAFT_PILOT=0` | Stage 3, one store |
| Who may save | `draft_grants` and `pilot_scope` have no rows | Stage 3 rows |
| Who may publish | `publication_grants_v2` does not exist yet, and once it does it has no rows | Stage 3 rows |
| Which stores salespeople read from | `publication_scope_v2` has no enabled row | Stage 3 row |
| Generate month | Two gates in code: the not-available message (`month-app-core.mjs`) and the strict-hours refusal (`generation.mjs`) | Not in this plan. It uses fictional eligibility, roles and demand today |

## Stage 1: merge #570 with nothing switched on

What changes for people:

- Salesperson phones ask `/api/scheduler-manual` for their own published month
  when the app opens and when it comes back to the front, because the calendar
  flag is already on. The endpoint answers 503, the read gives up, and the
  day-off card uses the board's days off as it does today. A slow answer holds
  the card back for at most 1.5 seconds. Cost: one function call per open per
  salesperson.
- The Schedule room's save also clears a Mark off on a day that is put back on
  (`src/schedule-room-save.mjs`). That is the only behaviour change in
  `src/Manager.jsx`.
- Managers see no Save or Publish: the pilot switch is `0`.

Check after merge: Vercel runtime logs for `/api/scheduler-manual` show 503s
and no 500s, and a salesperson's day-off card matches the board.

Way back: revert the merge.

## Stage 2: the tables and roles, still switched off

Run in this order, each as one paste:

1. `scripts/scheduler-delivery-relational/publication-v2.sql`. Adds the
   publication tables and three gateway functions. Only `scheduler_runtime`
   may call them. The publish function rechecks the publisher's grant row, so
   the server's own check is not the only one.
2. `scripts/scheduler-source-capture/capture.sql`. Adds `capture_inputs_v1`, the
   epoch table and the capture functions. Nobody may call those yet. It also
   adds statement triggers on `public.app_data`, the table every Sage screen
   writes. Each write to a store's `lpc:store:<id>:` keys bumps that store's
   epoch and clears its reviewed source; a write to an `lpc:config` key does
   that for every store that has been captured. Until a store is captured the
   triggers find nothing to clear. The cost is one small statement per write;
   it has not been measured on live.
3. One login role for capture, with exactly what staging's
   `scheduler_staging_capture` has and nothing more:

```sql
-- Live capture role. Same grants as staging's scheduler_staging_capture.
-- Jorge sets the password in the dashboard; it never goes in chat or the repo.
CREATE ROLE scheduler_capture LOGIN NOINHERIT;
GRANT USAGE ON SCHEMA scheduler_policy, scheduler_private TO scheduler_capture;
GRANT SELECT (id, role, stores, active, pending) ON public.profiles TO scheduler_capture;
GRANT SELECT (actor_id, store_id, enabled) ON scheduler_policy.publication_grants_v2 TO scheduler_capture;
GRANT SELECT (context_id, context_text) ON scheduler_private.publication_contexts_v2 TO scheduler_capture;
GRANT EXECUTE ON FUNCTION scheduler_private.capture_snapshot_v1(text, text),
  scheduler_private.register_capture_v1(jsonb, text) TO scheduler_capture;
```

4. Code, in its own small pull request: `api/_scheduler-manual-live.mjs`, a copy
   of the staging composition that runs only when `VERCEL_ENV=production`,
   `SCHEDULER_MANUAL_LIVE=1` and the URL is the live project, and adds
   `scheduler_capture` to the live entry in `TARGETS`
   (`api/_scheduler-pg-transport.mjs`). New Vercel variables for Production:
   `SCHEDULER_MANUAL_LIVE`, `SCHEDULER_CAPTURE_DATABASE_URL`. Copying the
   staging composition is the smallest change because staging is the one that
   has been run end to end, on a phone.

Check, read-only, before anything else: the four new tables are empty, the
gateway functions are executable by `scheduler_runtime` only, the capture
functions by `scheduler_capture` only, and a publish from any account answers
403.

Way back: `SCHEDULER_MANUAL_LIVE=0` and redeploy. The tables can stay; they are
empty and nothing reads them. Dropping the `app_data` triggers is the one step
that removes the write cost:

```sql
DROP TRIGGER capture_app_insert ON public.app_data;
DROP TRIGGER capture_app_update ON public.app_data;
DROP TRIGGER capture_app_delete ON public.app_data;
DROP TRIGGER capture_app_truncate ON public.app_data;
```

## Stage 3: one store, one manager

Rows for the pilot store and the one manager who may save and publish it:

```sql
-- Replace STORE and MANAGER before running.
INSERT INTO scheduler_policy.pilot_scope (singleton, actor_id, approved_store_ids, enabled)
  VALUES (true, 'MANAGER', ARRAY['STORE'], true);
INSERT INTO scheduler_policy.draft_grants (actor_id, store_id, permission, enabled)
  VALUES ('MANAGER', 'STORE', 'draft-read', true), ('MANAGER', 'STORE', 'draft-save', true);
INSERT INTO scheduler_policy.publication_scope_v2 (store_id, enabled) VALUES ('STORE', true);
INSERT INTO scheduler_policy.publication_grants_v2 (actor_id, store_id, enabled) VALUES ('MANAGER', 'STORE', true);
```

Then `VITE_SCHEDULER_DRAFT_PILOT=1` and `VITE_SCHEDULER_DRAFT_PILOT_STORE_ID`
for that store, and a redeploy.

### capture_inputs_v1, the generation inputs

Review refuses a month until the store has one `capture_inputs_v1` row: version
`scheduler-source-inputs/1`, the store's rules, time zone, people with their
days off and shift limits, the team state, and for each month its history and
planning policy. Staging has one, written by hand for `sage-demo`.

Two things it does that matter for a live store:

- Its people must match the store's roster for the month exactly, or review
  refuses with `SOURCE_ROSTER_MISMATCH`. A hire or a departure after the row is
  written stops Publish until the row is written again.
- Writing it bumps the store's epoch, so a review in flight is refused and the
  manager presses Publish again. Nothing is lost.

The smallest version: history empty and planning policy `null` for each month,
since manual Publish does not use either. Generate month would need both, so it
stays off.

Who writes the row is the open decision (see the end).

### Store isolation

- Save needs a `draft_grants` row for that actor and store, and the store must
  be in `pilot_scope`.
- Publish needs a `publication_grants_v2` row for that actor and store, checked
  by the server and again inside `publish_v2`.
- A salesperson reads only their own row, only for a store whose
  `publication_scope_v2` row is enabled, and only when `floor_people` links
  their account to a person at that store.
- The milestone (`scripts/scheduler-manual/milestone.mjs`, run in CI) shows the
  other store's manager and salesperson get 403 on every action.

### How to verify it safely

1. CI on the pull request: `npm test`, the milestone (30 checks, including
   Generate month through publish), and the staging run on a phone.
2. Before the rows, read-only: every salesperson at the pilot store has a
   `floor_people` row with their account linked. Anyone without one keeps the
   board's days off.
3. Treat the first pilot publish as staff-visible. With timed Sales Week
   enabled, a December week crossing into January can show the newly published
   January shifts before January 1. Use fictional accounts in the protected
   preview. For a pilot, confirm the store, staff, dates, and shifts before
   publishing. Check the Published label and the linked salesperson's calendar
   after foregrounding the app.
4. Verify withdrawal in the protected preview: turn the fictional store's
   publication scope off and foreground the phone. Timed shifts should clear;
   a temporary storage outage should keep the last verified schedule.

### Way back for stage 3

```sql
UPDATE scheduler_policy.publication_scope_v2 SET enabled = false WHERE store_id = 'STORE';
UPDATE scheduler_policy.publication_grants_v2 SET enabled = false WHERE store_id = 'STORE';
UPDATE scheduler_policy.draft_grants SET enabled = false WHERE store_id = 'STORE';
```

With the scope row off, the salesperson read is refused and the phones go back
to the board's days off. Published rows stay in place and unread. Setting
`VITE_SCHEDULER_DRAFT_PILOT=0` hides Save and Publish again. The old Schedule
room and its days off are untouched throughout.

## Decisions for Jorge

1. Which store and which manager account pilot it.
2. Who writes `capture_inputs_v1`: a SQL paste per store that is written again
   after every roster change (no code, and Publish stops on a roster change
   until it is), or a small server step that writes it from the saved draft
   right before review (one more pull request, and roster changes stop
   mattering). The paste is enough for one store for a few weeks.
3. Whether the `app_data` triggers are acceptable before their write cost is
   measured, or measured first on staging with a copy of a day's writes.
