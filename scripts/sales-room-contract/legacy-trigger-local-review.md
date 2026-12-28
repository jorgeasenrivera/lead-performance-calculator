# Disposable legacy writer and callback review

Exact base e0a9045863bb2853648fb567215d80d26c2f4ee2.
Run with PostgreSQL 17 and Node 24:

    SCHEDULER_PG_BIN=/path/to/postgresql/17/bin node scripts/sales-room-contract/legacy-writer-trigger.local.mjs

The probe runs the unmodified queue-action and queue-changed modules. The
Supabase HTTP and REST boundaries are replaced by local payload capture and
SQL-backed synthetic responses. It installs the exact checked-in baseline
trigger declarations, with only Supabase's HTTP trigger function replaced by
local event capture. The APNs and FCM send functions are stubbed; the original
payload builders run. There is no network connection or device delivery.

The current handler emits a stale Lunch projection after Return. The dormant
adapter consumes the actual captured payloads and produces only the current
merged iOS state and two Android lanes, with no duplicate dispatch. Its test
coordinator reads both rooms in one SQL statement. A test-only trigger
sequence and in-memory sink ledger prove the sequence, not durable dispatch
or cross-worker locking.

The adjacent proposed diff is intentionally unapplied. It illustrates the
queue-changed callback takeover seam with an unchanged default handler.
Do not mount the seam until all room writers update the scope revision and
transactional outbox, the production coordinator holds the shared fence, and
the ancillary alert-only port is reviewed for deduplication. The command and
webhook authorities must remain separate. During takeover, existing checkout,
assists and other alerts must be exercised in the protected scope. Verify
provider and device ordering before release. No flags or live wiring are part
of this proposal.
