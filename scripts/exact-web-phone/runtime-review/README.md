# Phone offer runtime proposal

**Independent source review only. Activation is unapproved.** This directory contains nine ordered inert unified diffs, optional inert browser probes, and review manifests. Neither CI nor the existing local harness applies these diffs. The draft has no new routes, Manager changes, database installation, credentials, flags or qualification changes. The normal app preview cannot exercise this proposal.

## Reproduction in an isolated local checkout

Use a disposable working tree with both exact source commits available. Start with #620 at `44cf9e2a90235e221e3d95a85fb1b183af0b2adb`. Overlay only `scripts/exact-web-phone/` from #623 at `c0873ad602770ce416444ed9eae6f842a7810dba`. Keep this review directory separate. The original Manager file, shared business modules and package.json matched the corresponding #623 inputs. For exact tree reproduction, overlay the original proof files ending in .mjs, .sh or .sql. Keep the older stand-alone Manager patch and its notes outside the candidate tree.

Apply in numeric order. Verify each SHA-256 from this directory before using a diff.

```text
0941b89f9939041ae61ec4512079a7eb72bb8427a4791b9126d69134bfd51fda  01-runtime.proposed.diff
20de33f4b19c14ec9a6196b50a934eaf5e492d0a27c3b53a101edaf314f49f58  02-manager-tick.proposed.diff
9ea2c8dd0b04047187677bccc69579c3ec370c22f9e6ea88e0a676c4c7eaf72a  03-inverse.proposed.diff
38b1f52048300760584f197f88bbe1a81a21c6c4fbd1ecaa2e0b1b3c24a31b5d  04-rehearsal.proposed.diff
b79fde1c222b8da9329472d4f43010a2da3e09007e09ff9578cfad7907e6fee1  05-line.proposed.diff
77e38385cb0a3727fdf9c87c0fd11c78d25109956e9357b8b97d2f0410ff39de  06-leave.proposed.diff
d8ddb312305bf983ddfa5146627116ebdc7e6c9bc5e4dcecb9adc44f602cf9b4  07-actual-app-wiring.proposed.diff
09aec6277b0277fd1ed76da50f3b54ac54baf8d23b0d8d44c306a809a0a2846e  08-shared-mutation-barrier.proposed.diff
c92cbd45f99880456463e6d88157058bff88a14d32ca8d9067aeafdb58b99481  09-confirmed-departure-cradle.proposed.diff
```

1. **Runtime** adds `api/_phone-command.mjs`, `api/_phone-issuer.mjs`, `api/_phone-preview.mjs`, `api/_phone-runtime.mjs`, `api/roll-phone-offers.mjs`, `api/web-phone-offer.mjs`, `src/phone-attempt.mjs` and `src/phone-demo.mjs`.
2. **Manager tick** inserts one import and the gated automatic rotation branch in `src/Manager.jsx`. Do not apply the older stand-alone Manager.proposed.diff as well. The two proposals cover the same location.
3. **Historical inverse** adds a test-only adapter to `scripts/scheduler-performance/schedule-room-save-preview-input.mjs`. It requires exact Manager SHA-256 `c00fbf780e7f8d2307e0a4aa91a4d06d11cba1555f1496bf74f582b26643351e` and restores `56e9d148d98bc028e4b1ed92505078dcb612b4ffb3c0ade14bf4b9ed7c5514a8` before the existing inverse chain. No frozen manifest, threshold or assertion changes.
4. **Local rehearsal** adapts `attempt.test.mjs`, `manager-fixture.mjs` and `run.local.mjs`, and adds `runtime-fixture.mjs` under `scripts/exact-web-phone/`. Git's suppressBlankEmpty formatting removes three blank context prefixes from this diff. Its SHA differs from the original local rehearsal diff. The applied source is byte-identical.
5. **Phone Line controls** applies only after 01 through 04. These four original diffs are unchanged from `82c5fe612274bbb732825f250774941ccb6e096a`. The fifth diff adds `api/web-phone-line.mjs` and adjusts `api/_phone-command.mjs`, `api/_phone-runtime.mjs`, `src/phone-demo.mjs` and the local harness files `rights.proof.sql`, `rehearse.local.sh`, `runtime-fixture.mjs` and `run.local.mjs` under `scripts/exact-web-phone/`. The eight paths are inside the proposal only.
6. **Leave Phone Line** applies after 01–05, unchanged from `e0827d3108318cb2716d0cc9979aa75dca527b72`. The proposal extends `api/_phone-command.mjs`, `src/phone-demo.mjs`, `scripts/exact-web-phone/rights.proof.sql` and `scripts/exact-web-phone/run.local.mjs` only in the disposable checkout. It uses the existing proposed phone_line role without additional grants.

7. **Actual app wiring** uses the reviewed Phone Line commands from the real Sales entry point. It attaches the signed-in account, store and day to actions, holds controls after uncertain results until a successful scoped read, and excludes dual-room checkout from the fictional fixture. It retains the null preview pin and the existing real-store and native paths. The historical inverse restores exact #620 bytes before continuing down the existing chain.

8. **Shared mutation barrier** holds the same scoped lock for line changes and desk acceptance. A lost claim response leaves only the original receipt check available. Competing Phone Line mutations stay blocked until a definitive result and authoritative room refresh. Superseded authentication scopes discard the old lock and receipt state. The backend and grants are byte-identical to 01–07.

9. **Confirmed departure cradle** invokes the existing Phone handset-turn and cradle cue only when an authoritative read confirms full self-departure at the reviewed history position. A matching acknowledgement timestamp is also required when available. This leaves the shared mutation barrier intact and preserves desk-only release, refused and cancelled actions, reduced motion and the default-off path. There is no additional backend or animation CSS.

With dependencies installed and PostgreSQL 17 tools on PATH, run as a non-root user in the disposable tree. Use only fictional local build settings and no cloud database environment.

```bash
set -e
for patch in "$REVIEW_DIR"/0{1,2,3,4,5,6,7,8,9}-*.proposed.diff; do
  git apply --check "$patch"
  git apply "$patch"
done
bash scripts/exact-web-phone/rehearse.local.sh
npm test
npm run build
```

## Local evidence

The six applied diffs passed 2,092 tests with zero failures or skips and a production-mode build. A fresh replay reproduced the tested files byte for byte and passed five client tests and all 19 PostgreSQL 17.8 scenario groups. The Supabase SDK used stubbed Auth HTTP. Hosted checks on this draft exercise the unchanged app. This earlier rehearsal covered the backend through stubbed Auth. The actual-app browser evidence for patch 07 is recorded below.

<details>
<summary>Disposable rehearsal results</summary>

```text
✔ Cancel never sends. Two taps send once. An account switch discards delayed success. (1.981764ms)
✔ Lost transport only allows a read-only check and one matching acknowledgement (0.977437ms)
✔ Changed desk, store, day, timestamps, operation, revision or an expired acknowledgement never confirms (2.315438ms)
✔ only pre-confirm requires a live offer, receipt retains operation and scope after consumption (0.387735ms)
✔ receipt recovery closes permanently on session change, even if original account returns (0.238651ms)
ℹ tests 5
ℹ pass 5
ℹ fail 0
PASS preview host, store, project, publish target, origin, private TLS destination and DSN role guards
PASS 17.8 legacy columns + unique links + private ACL
PASS default-off routes, dedicated peer sessions, private function boundaries, linked staff reads, demo write denial including BYPASSRLS, other store legacy update
PASS wrong identity/store/day/desk/issue, abort rollback, cancellation, same tuple reissued, identical legacy re-save
PASS revoked, manager-only and ambiguous identity refused
PASS locked role, relink and below-standard changes, disabled/free, waiting and seat fences
PASS concurrent lunch replaced previously reviewed waiting status
PASS expiry during PostgreSQL lock wait
PASS deferred COMMIT cutoff rolled back seat and receipt
PASS two-session race, one sit, exact duplicate, no public receipt, lost COMMIT reply, no retry, untouched Floor and other store
PASS reproduced reused updated_at + identical tuple on new row version, no old acceptance or adoption
PASS actual proposed Manager effect, concurrent ticks and one atomic issue, quiet repeat, no fallback, auth/lock fences and rollback
PASS Phone-only leave vs exact LPC helper, active reservation withdrawn, paused and seated exits, stale visit/status/offer/seat denied, one exit after response loss, previous receipt valid, no checkout or Floor write
PASS Phone controls through SDK auth stub and actual handler, double press, lost return reply, readback, session change
PASS web join race, rotation, pause invalidation, return, reissue, real accept, atomic lunch, original receipt, seat return, stale seat, revoke, other room/store untouched
PASS two concurrent desks, stale review refused, other offer retains original deadline and requires new confirmation
PASS Manager authority revoked during lock wait, no cross-room changes
PASS receipt-only identity after lost COMMIT and offer removal, one dispatch, revalidated identity and exact fields, no current report dependency
PASS real optional Phone adapter, no prop while off, cancel zero writes, changed token, stale rev, double-tap single ack, lost reply, exact receipt, generation exit
```
</details>

## Integration and release boundaries

Keep the optional `phoneOffer` state in the authenticated rotation screen above the transient offer card. Call `phoneReviewer` with store, account UUID, Eastern day, session generation, current scope getter, session getter and a live eligibility check. Only the returned review action may initiate review. Do not provide the test seam in app code. The reviewed object exposes reviewed, confirm, cancel and checkReceipt. Cancel sends nothing. Confirm once. After an uncertain response use only explicit receipt lookup with the same operation ID, store, day, desk, offer ID, issue time and deadline. Discard attempts on account, generation, store or day changes. The public room remains authoritative for occupancy. There is no LPC patch here.

The proposed project pin is null. Production, wrong-project requests, wrong origins and other stores cannot enable this preview. Require independent approval for a dedicated isolated project, any cost, private SQL and privileges, host/project pins, credentials, routes, UI integration and rollback. Review [the separate demo plan](../plan.md). The current proof does not establish deployment protection, rate limits, real session revocation, cloud privileges, trusted certificates or database connectivity. No fallback to elevated credentials or shared Scheduler staging.

The fifth proposal adds an optional `phoneLineControl` for an authenticated fixture rotation. It uses a separate proposed `phone_line` role and `PHONE_LINE_DSN` for join, Lunch, Away, return and desk release. No direct table writes or offer acceptance privileges are granted to that role. Pause invalidates the actor’s reservation. Keep the original member and seat snapshot for confirmation. On response loss refresh the authoritative room before accepting another action. Never automatically retry a write. Line status actions have no durable receipt. Leave-line, checkout and linked-room operations remain outside this proposal.

Before any hosted test, independently approve this fourth connection and the isolated project's cost. Check verified direct TLS and IPv4 reachability for every role, confirm fictional accounts without SMTP, and test genuine session revocation. No weaker TLS, shared staging or automatic IPv4 purchase.

### Phone-only departure

For the isolated demo explicitly enable Phone rotation and disable Floor. Offer **Leave Phone Line** and **Cancel** only. Confirm with `control("leave-line", member, seatOrNull, reviewedRow)` from the original review snapshot. Cancel sends nothing. Rejoin with `control("join-line", null, null, latestRow)`. A lost response requires authoritative readback before claiming success. Never auto-retry. The rehearsal compares the actual #620 single-room exit helper, including release of a held seat and a single left event. The proposal also withdraws the departing member’s reservation.

“Leave the Phone Line? You can rejoin later. Floor and end-of-day checkout aren’t available in this demo.”

Keep both-lines and day-end checkout unavailable. They require separate Floor tracker evidence. Never imply checkout credit. This change leaves linked rooms, native actions and providers untouched.

## Actual app browser proof for 07

Verify all delivered files with `(cd "$REVIEW_DIR" && sha256sum -c proposal-files.sha256)`. The ordered 01–07 product tree was `3c1e55b4e0c9b53b7d05a7e4b2ee67995d6d5edd`. Proposal 08 produced `d2350802a6f139692f8d0638845ecc0d424b8c74`. After proposal 09, the exact product tree is `ed2b95bbdaf4c427eee88fbafbd0addf9e148da6`. Verify touched bytes from the disposable repo root with `sha256sum -c "$REVIEW_DIR/actual-app-candidate-files.sha256"`. The existing frozen Sales inverse produces `46dba0a0815e90e154f6833506494d9cd06eeab5a6cf4c7c986ad3540ac0719d`, the same output as frozen #620. Verify the product tree before applying the optional test harness.

Apply `local-browser-proof.proposed.diff` only in the disposable checkout. With local Playwright browsers and PostgreSQL 17 tools installed, start the following three processes from the repo root:

```sh
SALESPERSON=1 node scripts/phone-app-auth.local.mjs
bash scripts/exact-web-phone/mounted-http.local.sh
LOCAL_PHONE_DEMO=1 VITE_SUPABASE_URL=http://127.0.0.1:5889 VITE_SUPABASE_ANON_KEY=fictional-local npm run dev -- --strictPort --port 5889 --config vite-phone-app.local.mjs
```

Run `node scripts/exact-web-phone/phone-app-browser.local.mjs` with Chromium and again with `ENGINE=webkit`. Run `node scripts/exact-web-phone/floor-no-wipe-browser.local.mjs` with each engine to verify Grab. For the default-off control, start the same dev server on 5893 with the matching local Supabase URL and without `LOCAL_PHONE_DEMO`, then run the Phone probe with `OFF=1 WIDTH=393`. The browser proof uses a loopback dev transform for the fictional demo, a local Auth substitute and a disposable PostgreSQL cluster. That transform is excluded from the product tree.

The mounted app passed at 320, 390 and 393 px in Chromium and WebKit. It exercised Join, Lunch/Away, Return, offer acceptance, release, seated Lunch, and Phone-only departure. A dropped response kept controls blocked across refresh failure and one successful room read, with no duplicate write. Both engines passed the default-off dispatch. Floor Grab produced no curtain and measured a 62 px waiting rail and 40 px guest rail. WebKit booted with reduced motion for the successful Grab probe and returned to normal motion before the action. The full suite passed 2,092 tests plus the build. No physical iPhone or hosted security pass is claimed. The fictional demo supports Phone-only departure and excludes dual-room checkout.

## Shared mutation barrier proof for 08

After verifying the 01–08 product tree, apply both optional proof patches. Start the same loopback development services, then run `node scripts/exact-web-phone/claim-barrier-browser.local.mjs` in Chromium and again with `ENGINE=webkit`. The browser holds and drops the response after PostgreSQL commits acceptance, verifies Lunch, Away and Leave dispatch nothing during acceptance and receipt recovery, verifies the receipt request uses the original operation ID and offer fields, and holds the authoritative room read before allowing another action. Auth and PostgreSQL are disposable local fixtures. The demo still supports only Phone Line departure and excludes dual-room checkout.

Chromium and WebKit passed the held and dropped acceptance, explicit receipt, held authoritative read, and deliberate desk release. Both passed signing out while a second committed acceptance response was held, then signing back in with an authoritative occupied desk and no leaked lock or receipt. The full suite passed 2,092 tests and the build. The frozen inverse digest still matches the value above.

## Confirmed departure cradle proof for 09

Verify the product tree first, then apply the existing local-browser proof and `departure-cradle-browser-proof.proposed.diff`. With the same loopback services, run `node scripts/exact-web-phone/confirmed-departure-cradle-browser.local.mjs` and repeat with `ENGINE=webkit`. The probe samples live receiver translation and the 3D handset face turn at 16 ms intervals at 393 px for successful full departure (including lost-response recovery). It asserts that ordinary desk release returns to waiting, refusal and cancellation show no cue, reduced motion hides the animated art, and no authenticated full-screen curtain mounts.

Both engines passed the 393 px probe. The existing 1460 ms cue progressed from an elevated receiver at -43 px through an intermediate 3D turn to the reversed face seated near +9 px. Chromium recorded 83 samples for direct acknowledgement and 72 for lost-response recovery. WebKit recorded 74 and 67 respectively. Headless WebKit's requestAnimationFrame-only recorder missed intermediates, so the published probe samples live computed transforms at 16 ms without changing the cue or weakening position assertions. Desk release, cancellation and refusal produced zero cue runs. Reduced motion retained the confirmation text and hid the animated art. The demo notice no longer intercepts the next room gesture after a refusal. All 2,092 tests and the build passed. The manifest verifies all 27 touched candidate files against the exact replay tree. No paired private-v108 or physical iPhone comparison is asserted.
