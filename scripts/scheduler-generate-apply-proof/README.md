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
