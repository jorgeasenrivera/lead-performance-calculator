# Dormant Generate Month Apply proof

Base f6559684c17b1f813b3e78171572e5d52df0bf52. Run the model with
`node --test scripts/scheduler-generate-apply-proof/conditional-apply.test.mjs`.

The server must produce the proposal from an authorized capture using the
strict-generation adapter, merge its additive overrides into the existing
target draft, then derive and validate the normal C113 draft-save plan and
result. Persist that exact plan, its expected target head, actor, store, month,
capture epoch and adjacent draft revisions under a server-generated proposal
ID. The caller supplies only that ID and a request ID. Registration is an
installer-only fixture seam here. Release requires a narrowly authorized
server writer, bounded retention, and independent validation of that seam.
No client-supplied plan can enter Apply.

The SQL assumes READ COMMITTED and authorization before the shared store lock,
matching the draft writer. It reads no source tables after taking the lock.
Source capture itself takes ACCESS SHARE table locks before the advisory lock.
Apply instead reads the epoch and heads under the advisory lock, so a source
write whose statement trigger is waiting for that lock cannot commit ahead of
it. Adjacent saves use the same advisory lock. Replay is checked after current
authorization and before proposal lookup and freshness, so a matching receipt
can survive proposal retention and later source or draft changes. A differently
bound proposal using the same request key conflicts.

The SQL only delegates to the existing draft writer after the fences pass.
It adds no execute grant, no publication path and no app wiring.

## Reproduce the disposable PostgreSQL proof

Install dependencies for this checkout, then run as a non-root user with local
PostgreSQL server binaries. The harness owns a fresh cluster directory under
the checkout, disables TCP, uses a private Unix socket, and tears down
the cluster when finished.

```sh
SCHEDULER_PG_BIN=/path/to/postgresql/17/bin node scripts/scheduler-generate-apply-proof/postgres-proof.mjs
```

The harness installs the exact reference draft, publication and capture schema
and the candidate SQL. It uses the real #595 output and C113 serializer and
draft-save plan. It verifies the stock runtime and capture logins cannot call
Apply, then grants only the fixture caller Execute and denies it table reads.
Independent connections prove source and both adjacent saves win before Apply,
and that an Apply holding the store lock commits before a waiting source write.
A forced receipt insert failure rolls back all draft writes. Replay works after
source changes and proposal deletion, while revocation still refuses replay.

Release still requires an authenticated registration path, bound proposal
retention, exact integration review, protected verification and explicit rollout
approval. Historical workbook qualification and pilot activation are separate.

## Independent registration and retention follow-up

This local follow-up is based on exact draft #602
dd0c1dc72f7d4a028b9061a461615d2e3c076996. Run the same
`postgres-proof.mjs` command above. The fixture authenticator maps one
fictional session to an account. The server checks the existing live-shaped
draft-save permission before reading the capture; registration checks the
same authorization again under row locks before taking the exact SQL
capture. It rejects changed source rows, epochs, supplements and heads by
whole-snapshot equality. The synthetic supplement carries policy/history.
The three drafts are actually decoded from their canonical C113 stored
bytes and exact captured revisions. The caller can name only store and
month; the server recomputes the additive strict generation and canonical
C113 save plan and validates the serialized draft. The SQL fixture accepts
only a trusted registrar's plan with the exact target binding, actor and
captured heads. It records the snapshot digest and does not expose reads or
registration to runtime/capture/apply roles, or reads to the registrar.
This SQL proof runs the registrar function as the disposable installer.
A dedicated no-login definer with only requisite capabilities and an
authenticated runtime composition still need separate review.

The PostgreSQL proof seeds a canonical published revision and binding.
It verifies the exact published revision, bytes and binding survive Apply.
A competing target save, both adjacent saves and changed source win under
the shared store lock; only the competing draft save may add a version,
audit entry and receipt. A forced receipt failure still rolls back Apply.

The fixture caps registered proposals at eight unexpired per store and
expires them after 15 minutes. An Apply stores scoped replay metadata
atomically, limited to 64 unexpired entries per store, with a 24-hour
reconciliation window. Current draft-save authorization is checked before
every replay. Replay survives proposal deletion during the window, and an
expired key cannot be used to write. Registration prunes expired proposals
and expired Generate replay metadata under the same store lock.
The canonical C113 receipt table is immutable. This proof leaves those
receipts intact, so it bounds replay and auxiliary metadata rather than
claiming a physical retention cap for canonical receipts. Physical bounds
require an approved archival/retention design and independent proof that
expired or retired keys cannot regain write authority.

Workbook decisions remain open. The fixture does not identify the
historical workbook/edition or establish imported policy, role eligibility,
adjacent caps, absences or usable demand history for an eligible pilot
store. Resolve those data inputs with their owner before any production
Generate or Apply wiring. No workbook access or activation is required to
run this synthetic proof.
