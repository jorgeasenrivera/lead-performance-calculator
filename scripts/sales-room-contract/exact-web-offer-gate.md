# Exact offered Phone acceptance

Proposed product boundary: additive authenticated web-only command in
`api/queue-action.mjs` beside its Phone dispatch, and the signed-in offered
state of `SfLineLive` and its caller in `src/LeadPerformanceCalculator.jsx`.
Keep native `take-desk`, Manager seating, free desks, wall/NFC and Settings
on their current paths. No dependency on linked Floor writes or push changes.

The exact-offer helper in `scripts/sales-room-contract/exact-phone-offer.mjs`
already models the server contract and requires an atomic cutoff from its CAS
port. Existing PostgREST PATCH filters only on room ID and updated_at. That
proves the same row version, not that the offer is still before its deadline
after PostgreSQL waits for the row lock. A timestamp checked in Node, even
immediately before PATCH, cannot close that window. The narrow missing
primitive is a scoped SQL write that locks the Phone row, checks the current
DB clock after lock acquisition, checks the exact revision and auth/gate
fences, and conditionally writes that row alone. A new receipt is optional
if UX treats indeterminate writes as unknown and never automatically retries
them. Do not store actor/operation identifiers in shared public row JSON
without a reviewed data contract.

Offer identity available today is the desk, actor, issued-at and expiry
tuple. Qualification must establish that writers cannot recreate the same
tuple across genuinely distinct issuances, or add a server-issued ID. The
browser sends only the reviewed tuple. Server derives the actor and current
store/business day and refuses if already seated anywhere. A definitive CAS
conflict rereads all fences and rechecks the same tuple. Transport ambiguity
permits read-only reconciliation, not another acceptance. A mere read that
shows a desk is current seating evidence, not proof the attempt caused it.
Display confirmed success only for a matching acknowledgement in the same
live UI attempt/scope, and use the current row to render seating.

## Disposable proof

Run `node scripts/sales-room-contract/exact-web-review.local.mjs /workspace/scratch/room-contract-pg`
against a disposable PostgreSQL 17 cluster on that Unix socket and port
54279, with a local synthetic `postgres` administrator. The probe creates an
isolated database. Never point this probe at a persistent cluster.

`guarded-adapter.proof.sql` is the tested service-only shape with private
receipts, a row-lock deadline check and a deferred receipt cutoff. It uses
synthetic permission, Phone and receipt tables. Its schema-wide revoke is
only for this throwaway database. The production migration is still gated
on review of real gateway authorization, role grants, live authorization
and eligibility fences, offer identity and receipt retention. Treat the
legacy-style UPDATE accepting an expired offer after its lock wait as a
positive reproduction of the release blocker.
