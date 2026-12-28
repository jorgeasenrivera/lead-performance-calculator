# Protected integration boundary

Reviewed against 06b5f132cc83641161bde44d65482aeb71cf3a1e. Keep this
candidate outside deployment and migration discovery.

## Existing boundaries

- `api/queue-action.mjs` verifies the bearer and looks up a store-local
  associate with `limit(1)`. This lookup does not establish uniqueness or
  recheck profile status inside the write. Its per-room update compares
  `updated_at`. The lot-pass path has its own authority.
- `api/floor-row.mjs` uses `staffMayUse` for its staff access decision.
  Reuse the current profile and store policy in the service adapter, then
  require exactly one current link for the operation. Resolve the current
  station gate for exact claims and fence mutable inputs in the commit.
- The baseline records row-level Floor and Phone webhooks. The existing
  `api/queue-changed.mjs` uses the callback's after-row with a separate read
  of the other room, and dispatches directly to the providers. Those sends
  do not consult the proposed scope revision or reservation ledger.

## Smallest ordering change to qualify separately

1. Inventory every writer and trigger for the two room rows and the device
   destinations. In an isolated database, prove the current permission and
   row-write paths using synthetic identities. Keep the existing checkout,
   assist alerts and other legacy notification decisions in their current
   lanes.
2. For a protected store and business day, serialize the linked command
   and all writes represented in its device projection. Commit a scope
   revision, one durable projection event and the private operation receipt
   with the state. Exact claims additionally fence the reviewed offer and
   deadline. Keep the receipt scoped to the original actor and command.
3. Route every callback that can emit the same device state through the
   ordered projection boundary, or suppress its device-state send for that
   scope before enabling the new producer. Keep unrelated alerts and
   checkout behavior explicit. Both streams sending independently leaves
   a stale callback able to reintroduce Lunch after Return. A revision
   checked only by the new worker cannot fix this.
4. Prove the route with the real legacy writer and trigger adapter, a
   disposable database, and a stub transport. Hold a legacy Lunch callback,
   commit Return, deliver Return, then release Lunch. Require coherent
   Floor and Phone state and zero stale sends on merged iOS and both
   Android lanes. Repeat with reversed commit attempts, rollback, replay,
   link revocation, and ambiguous provider acknowledgement. Verify that an
   ambiguous older send cannot advance the same destination until it is
   reconciled. Device-observed ordering is a separate release check.

No runnable protected schema or gateway is proposed here. Creating a
second fixture that replaces the legacy callback with a stub projection
would leave the fact in step 3 untested. This worktree has no installed
PostgreSQL server. The existing fixture remains independent evidence for
its synthetic transactions.
