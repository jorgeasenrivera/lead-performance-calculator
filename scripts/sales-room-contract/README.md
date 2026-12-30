# Sales room contract qualification

Local proposal based on main f6559684c17b1f813b3e78171572e5d52df0bf52. The exact
offer helper has no route or imports from existing entry points. The proof
SQL uses a new synthetic schema in an in-memory PostgreSQL instance.

## Exact offer

Authenticate with the existing bearer session and derive the active profile
and unique store-specific associate link server-side. Never accept actor,
gate verdict, or room rows from the request. The helper checks current
Eastern day, the requested Phone Line scope, room enabled/open, desk in the
plan, rotation, exact recipient, offer issue and expiry, waiting and unseated
status, and existing gate verdict. A known unrated result follows existing
station policy. A failed or ambiguous gate read is unavailable.

The storage adapter contract uses a single Phone row revision and requires
monotonic revisions, a commit-time deadline and mutable authorization/config
fences. A CAS loss permits a fresh read. A write with an unknown result does
not automatically retry. A later explicit retry with the same operation can
recover a sealed receipt, including after offer expiry on the same day.
The original account and scope still have to be authorized.

The in-row receipt uses a server-derived opaque operation key scoped to the
account, store and date, and a server-authenticated binding over all receipt
fields. Do not put user IDs, session identifiers, or raw idempotency keys
into the shared Phone row. The dormant helper delegates this sealing and
verification to the future adapter. Receipt retention is capped without
eviction. Check that every writer preserves the field and review the row
size budget before using this design. If guaranteed retention is unavailable,
use a private transactionally written receipt or keep unknown outcomes
unacknowledged until they can be reconciled. A timestamp predicate alone
does not enforce the deadline, link and config at commit time. Verify a
guarded single-row DB adapter under a separate claim before any route is
enabled. Keep Native and Manager action names and fallbacks unchanged.

## Linked pause and Return

Start with stores with both rooms enabled. Reuse existing single-room
actions elsewhere. Add one service-only command per operation, with store,
business day, origin room, both reviewed revisions and opaque operation ID.
For Return include the original pause ID. Revalidate active profile, unique
link, room policy, business day and store configuration in the database
transaction. Use a private receipt keyed by account/store/day/operation.
Use server time. Lock Floor first and Phone second. Use exact row revisions
for this initial design. An unrelated write can require a fresh review,
which is preferable to rebasing a confirmation over an unseen event.

A known absent secondary membership stays absent. Failure to read an
enabled row or an unknown membership refuses the complete operation. Only
existing waiting members are paused. Preserve line ordering, station
assignment, open sit and explicit release paths. End the affected phone
offer without recording a pass. Return only the lane set recorded by
the original receipt, with matching markers, status timestamps and held
assignment identity. Protect intervening checkout, release, manager action
and native actions. Known late response recovery uses a receipt and cannot
start a new confirmation in a different client scope.

The proof exercises fixed lock order, revision checks, same-key replay and
payload collision, held seat and open sit preservation, refusal, and forced
second-write rollback in PostgreSQL. PGlite serializes calls on the one
connection. The competing-request test proves the stale revision outcome,
with concurrent independent sessions, lock waits and deadlocks still to
test on an isolated server. Tests use fixture tables and do not execute
application table triggers or permissions. Before drafting runnable hosted
SQL, confirm production row fields for current Phone calls and legacy
status timestamp updates, exact Floor history/move stamping, JSON field
retention through all legacy writers, triggers, and bounded receipt
retention. Explicitly test paused held-seat call eligibility with the
approved product rule. Neither the prototype nor its tests establish
notification order or the deployed iOS/Android behavior.

## Rerun

Use node --test test/exact-phone-offer.test.mjs from the checkout.
For the SQL proof, copy both atomic-pause.proof files into a disposable
directory with @electric-sql/pglite installed next to them and run
node atomic-pause.proof.mjs. No database URL or credentials are expected.

## Independent-session qualification at 35a6037

The follow-up fixture uses a dedicated PostgreSQL cluster on a workspace
Unix socket with TCP disabled. It creates a fresh fixture database per run.
The test opens three independent connections and observes actual PostgreSQL
lock waits before allowing the winning request to commit. It never needs
production credentials, URLs, tables or triggers.

- A duplicate pause waits, then replays the one committed receipt. Return
  and a competing pause serialize, with the stale request rejected. A
  concurrent legacy Floor guest write wins by revision and leaves Phone
  untouched. The earlier PGlite proof covers forced failure of the second
  room write and retry with the same key.
- A concurrent revocation that acquires the authorization lock first defeats
  a linked pause. A Phone gate change between read and compare-and-swap
  defeats the exact claim. The privileged fixture role can call only the
  two guarded ports. The simulated staff role has neither guarded execute
  nor private receipt or room write access. Existing production grants
  were neither applied nor verified by this fixture.
- A real transaction keeps pending writes and receipts invisible on other
  sessions and the adapter does not report success until COMMIT. A
  deferred deadline check rolls back a claim held past expiry. Pre-commit
  failure permits a fresh same-key attempt. Post-commit response loss
  is recovered from a private receipt even after the current Native
  leave-desk helper rewrites the Phone row. The replay is historical and
  does not re-seat the associate or assert current desk ownership.
- Current merged Live Activity projection preserves the desk while paused
  and shows it again on Return. The two Android message tags remain
  distinct. The test invokes current projection, notification decision
  and FCM payload builders. It makes no APNs, FCM or native calls.
- A delayed Floor callback reusing the old Floor after-row and reading
  the newer Phone row reproduces a mixed Lunch/returned projection.
  Atomic room writes alone cannot order existing row callbacks. This is
  a release gate for linked pause/Return, including Android lanes.

The guarded fixture stores exact-offer receipts in a private table in the
same transaction. It hydrates only the matching receipt into the dormant
helper and strips the helper's receipt field before writing the Phone row.
Prefer this to retaining identity or receipts in mutable room JSON.

### Proposed authorization boundary

Approve separately before moving from a local proof to a protected fixture:
an authenticated, service-only adapter and narrow schema for private receipts
and the two guarded transactions. Derive account and associate from the
session; treat the adapter's JSON as trusted service input only. Production
needs real profile/link/config/gate/day fences and bounded receipt retention.
The fixture authorization row represents those fences together, and does
not prove real Supabase access or session revocation. Also review owner and
schema isolation for SECURITY DEFINER, dependency locking order, and
Supabase error-to-outcome mapping. A disabled-by-default route and hosted
migration each need explicit approval.

Before enabling both-room pause, prove a snapshot/revision policy that
prevents late callbacks from delivering stale or mixed room state, test
the actual trigger and device paths in a protected environment, and confirm
held-seat call eligibility with product. Keep Native and Manager actions
and permissions as they are. Broader provider delivery and physical device
verification remain outside this local proof.

### Independent rerun

Start a fresh unprivileged PostgreSQL instance with its Unix socket in
`/workspace/scratch/room-contract-pg`, port 54279, no TCP listeners, and
a local disposable postgres login. From the checkout run
`node scripts/sales-room-contract/independent-sessions.proof.mjs /workspace/scratch/room-contract-pg`.
The scripts are fixtures and must not be installed as migrations.

## Dormant revision-fenced delivery proposal

The linked-room worker has a separate constant-time service-secret check
before it touches the coordinator. It handles only the committed linked
room event type. A staff session, TV key, lot pass or legacy webhook is not
a linked-room notification credential. Existing webhook and Native code
has no dependency on the worker and follows its existing path.

The committed revision is the notification source. Payloads from webhook
rows cannot enter the projection. The worker uses one coherent current
snapshot under the same scope fence as linked pause/Return, refuses a
future revision or unknown row, and drops an older revision with no sends.
The scope is store and business day. Receipt and delivery storage is
private. iOS is one merged state per registration. Android keeps separate
Floor and Phone states and acknowledgements for each registration. Equality
suppresses redundant output; a linked operation cannot end an absent lane.
There are no alert or Native transport calls in this worker.

The disposable proof uses real PostgreSQL with durable reservations and
acknowledgements and synthetic registrations. Its revision comes from the
committed linked-operation count in the disposable store. The proposed
production scope counter has explicit monotonic revision storage and would
advance on the writes admitted to this notification domain. The sink
acknowledges synchronously in the proof. Real push-provider acceptance does
not prove that a device has adopted the revision.

### Protected integration steps requiring separate approval

1. Provision isolated database tables and dedicated service credentials
   with narrowly granted operations. Verify real active session/link/store
   and gate checks for the command adapter and reject untrusted hook
   traffic before storage access. Do not reuse the legacy hook secret.
2. Atomically write scope revision and a durable linked notification event.
   Use one primary read for revision, both rooms and scoped destinations.
   Share the scope fence with every writer that can change state represented
   in that delivery domain. A durable outbox or scheduler must retry a
   committed newest event on failure; stale events never stand in for it.
3. Integrate durable reservation, conditional acknowledgement, recovery
   and retention. Distinguish definite no-send from ambiguous delivery.
   For ambiguity, reconcile with a version-aware sink before advancing
   that destination. Legacy webhook traffic sharing the same device
   surfaces must be version-aware or fenced into the same ordering domain.
   The opt-in worker alone cannot prevent a late legacy push from arriving.
4. Exercise both real triggers, duplicate and inverted callbacks, provider
   outage, token retirement and device-visible ordering in a protected
   environment. Verify one merged iOS activity, distinct Android lanes,
   ordinary legacy alerts/checkout, held desk and suppressed duplicate
   acknowledgements. Obtain release approval before any wider wiring.

SQL under this proof directory is intentionally outside Supabase migration
discovery. Applying any part of it to a hosted environment is outside this
proposal.
