import { localClock, roomsOf } from "../../api/_rooms.mjs";
import { offerOf, seatsOf, stationOf, stationModeOf, stationPlanOf, takeOffer, waitingFor } from "../../api/_stations.mjs";

const key = (value) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(value);
const instant = (value) => typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const refused = (why) => ({ state: "refused", why });
const receiptLimit = 512;

/**
 * Dormant server contract. read must authenticate the session and read the
 * exact active profile, unique store link, room/config, gate and scoped row
 * on each attempt. Browser data must never supply that snapshot.
 * compareAndSwap must check the revision and trusted scope fences, and
 * commit row + receipt together only before the supplied deadline. A
 * read supplies an opaque receiptKey bound to actor/store/day/operation. A
 * sealReceipt/verifyReceipt authenticate the binding across existing row writers. A
 * definitive fence loss returns "conflict". An indeterminate write throws.
 */
export async function acceptExactPhoneOffer({ session, command, read, compareAndSwap, sealReceipt, verifyReceipt, now = Date.now }) {
  const { room, store, day, desk, offeredAt, until, operationId } = command || {};
  if (room !== "line" || !key(store) || !key(desk) || !key(operationId) ||
      typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !instant(offeredAt) || !instant(until) || offeredAt >= until) {
    return refused("invalid-command");
  }
  if (!session) return refused("unauthorized");

  let initiator;
  for (let attempt = 0; attempt < 3; attempt++) {
    let snapshot;
    try {
      snapshot = await read({ session, store, day, room, operationId });
    } catch {
      return { state: "unavailable" };
    }
    const { actor, config, row, revision, gate, roomOpen, receiptKey } = snapshot || {};
    const time = now();
    if (localClock(new Date(time)).day !== day) return refused("wrong-day");
    if (!actor || actor.active !== true || actor.store !== store || !key(actor.userId) || !key(actor.personId)) {
      return refused("unauthorized");
    }
    const identity = [actor.userId, actor.personId];
    if (initiator && initiator.some((part, i) => part !== identity[i])) return refused("actor-changed");
    initiator = identity;
    if (snapshot.store !== store || snapshot.day !== day || snapshot.room !== room ||
        !config?.stores?.some((item) => item?.id === store) || !roomsOf(config, store).line ||
        roomOpen !== true || stationModeOf(config, store) !== "rotation") return refused("room-unavailable");
    if (!row || !Array.isArray(row.line) || typeof revision !== "string" || !revision || !key(receiptKey)) {
      return { state: "unavailable" };
    }

    const receipts = row.exactOfferReceipts ?? [];
    if (!Array.isArray(receipts)) return { state: "unavailable" };
    const prior = receipts.find((entry) => entry?.key === receiptKey);
    if (prior) {
      if (verifyReceipt({ store, day, receipt: prior }) !== true) return { state: "unavailable" };
      if (prior.personId !== actor.personId || prior.desk !== desk ||
          prior.offeredAt !== offeredAt || prior.until !== until) return refused("operation-reused");
      return { state: "accepted", desk, replay: true };
    }

    if (!seatsOf(stationPlanOf(config, store)).some((seat) => String(seat?.n) === desk)) return refused("desk-unavailable");
    const offer = offerOf(row, desk);
    if (offer?.id !== actor.personId || offer.at !== offeredAt || offer.until !== until ||
        time < Date.parse(offeredAt) || time >= Date.parse(until)) return refused("offer-changed");
    if (stationOf(row, actor.personId) != null) return refused("already-seated");
    const person = waitingFor(row).find((entry) => entry.id === actor.personId);
    if (!person) return refused("not-waiting");
    if (!gate || typeof gate.ok !== "boolean") return { state: "unavailable" };
    if (!gate.ok) return refused("below-standard");
    if (receipts.length >= receiptLimit) return { state: "unavailable" };

    const at = new Date(time).toISOString();
    const claim = takeOffer(row, desk, person, at);
    if (!claim.changed) return refused("desk-unavailable");
    const receipt = { key: receiptKey, personId: actor.personId, desk, offeredAt, until, at };
    const seal = sealReceipt({ store, day, receipt });
    if (typeof seal !== "string" || !seal) return { state: "unavailable" };
    claim.row.exactOfferReceipts = [...receipts, { ...receipt, seal }];
    try {
      const result = await compareAndSwap({ snapshot, row: claim.row, before: until });
      if (result === "committed") return { state: "accepted", desk, replay: false };
      if (result !== "conflict") return { state: "unknown" };
    } catch {
      return { state: "unknown" };
    }
  }
  return refused("line-busy");
}
