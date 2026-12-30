# Phone offer runtime proposal

**Independent source review only. Activation is unapproved.** This directory contains four inert unified diffs and this document. Neither CI nor the existing local harness applies these diffs. The draft has no new routes, Manager changes, database installation, credentials, flags or qualification changes. The normal app preview cannot exercise this proposal.

## Reproduction in an isolated local checkout

Use a disposable working tree with both exact source commits available. Start with #620 at `44cf9e2a90235e221e3d95a85fb1b183af0b2adb`. Overlay only `scripts/exact-web-phone/` from #623 at `c0873ad602770ce416444ed9eae6f842a7810dba`. Keep this review directory separate. The original Manager file, shared business modules and package.json matched the corresponding #623 inputs. This proof is independent of newer UI work.

Apply in numeric order. Verify each SHA-256 from this directory before using a diff.

```text
0941b89f9939041ae61ec4512079a7eb72bb8427a4791b9126d69134bfd51fda  01-runtime.proposed.diff
20de33f4b19c14ec9a6196b50a934eaf5e492d0a27c3b53a101edaf314f49f58  02-manager-tick.proposed.diff
9ea2c8dd0b04047187677bccc69579c3ec370c22f9e6ea88e0a676c4c7eaf72a  03-inverse.proposed.diff
38b1f52048300760584f197f88bbe1a81a21c6c4fbd1ecaa2e0b1b3c24a31b5d  04-rehearsal.proposed.diff
```

1. **Runtime** adds `api/_phone-command.mjs`, `api/_phone-issuer.mjs`, `api/_phone-preview.mjs`, `api/_phone-runtime.mjs`, `api/roll-phone-offers.mjs`, `api/web-phone-offer.mjs`, `src/phone-attempt.mjs` and `src/phone-demo.mjs`.
2. **Manager tick** inserts one import and the gated automatic rotation branch in `src/Manager.jsx`. Do not apply the older stand-alone Manager.proposed.diff as well. The two proposals cover the same location.
3. **Historical inverse** adds a test-only adapter to `scripts/scheduler-performance/schedule-room-save-preview-input.mjs`. It requires exact Manager SHA-256 `c00fbf780e7f8d2307e0a4aa91a4d06d11cba1555f1496bf74f582b26643351e` and restores `56e9d148d98bc028e4b1ed92505078dcb612b4ffb3c0ade14bf4b9ed7c5514a8` before the existing inverse chain. No frozen manifest, threshold or assertion changes.
4. **Local rehearsal** adapts `attempt.test.mjs`, `manager-fixture.mjs` and `run.local.mjs`, and adds `runtime-fixture.mjs` under `scripts/exact-web-phone/`. Git's suppressBlankEmpty formatting removes three blank context prefixes from this diff. Its SHA differs from the original local rehearsal diff. The applied source is byte-identical.

With dependencies installed and PostgreSQL 17 tools on PATH, run as a non-root user in the disposable tree. Use only fictional local build settings and no cloud database environment.

```bash
set -e
for patch in "$REVIEW_DIR"/0{1,2,3,4}-*.proposed.diff; do
  git apply --check "$patch"
  git apply "$patch"
done
bash scripts/exact-web-phone/rehearse.local.sh
npm test
npm run build
```

## Local evidence

The applied candidate passed 2,092 tests and a production-mode build. The isolated PostgreSQL 17.8 exercise passed five client tests and 16 scenario groups, including the Supabase client with stubbed Auth HTTP, two claimants, Manager ticks, legacy rewrites, expiry while waiting for a lock, deferred commit rejection and explicit receipt recovery. Reapplying the proposals reproduced all fourteen tested files byte for byte. No protected deployment, real Auth or mounted UI was tested. Hosted checks on this draft run against its own unchanged app.

## Integration and release boundaries

Keep the optional `phoneOffer` state in the authenticated rotation screen above the transient offer card. Call `phoneReviewer` with store, account UUID, Eastern day, session generation, current scope getter, session getter and a live eligibility check. Only the returned review action may initiate review. Do not provide the test seam in app code. The reviewed object exposes reviewed, confirm, cancel and checkReceipt. Cancel sends nothing. Confirm once. After an uncertain response use only explicit receipt lookup with the same operation ID, store, day, desk, offer ID, issue time and deadline. Discard attempts on account, generation, store or day changes. The public room remains authoritative for occupancy. There is no LPC patch here.

The proposed project pin is null. Production, wrong-project requests, wrong origins and other stores cannot enable this preview. Require independent approval for a dedicated isolated project, any cost, private SQL and privileges, host/project pins, credentials, routes, UI integration and rollback. Review [the separate demo plan](../plan.md). The current proof does not establish deployment protection, rate limits, real session revocation, cloud privileges, trusted certificates or database connectivity. No fallback to elevated credentials or shared Scheduler staging.
