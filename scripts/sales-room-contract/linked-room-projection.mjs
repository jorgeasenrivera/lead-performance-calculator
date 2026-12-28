import { isDeepStrictEqual } from "node:util";
import { rowAddress, sameSecret } from "../../api/_floor-access.mjs";
import { liveEnvelope } from "../../api/_live-standing.mjs";
import { roomsOf } from "../../api/_rooms.mjs";

const validRevision = (value) => typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value);
const keyPart = (value) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);

/**
 * Dormant linked-room notification worker. No request handler imports it.
 * The separate service secret is never a staff, wall, lot or legacy hook key.
 * The coordinator owns a durable, cross-worker scope lock, a coherent primary
 * read of both rooms, and a per-destination delivery ledger. Reserve must be
 * durable before dispatch; indeterminate reservations require reconciliation.
 */
export function createLinkedRoomProjection({ secret, coordinate }) {
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32 || typeof coordinate !== "function") {
    throw new TypeError("linked-room service configuration required");
  }
  return async function project({ serviceSecret, event } = {}) {
    if (typeof serviceSecret !== "string" || !sameSecret(serviceSecret, secret)) return { state: "unauthorized" };
    if (event?.type !== "linked-room-committed") return { state: "ignored" };
    const { store, day, revision } = event;
    if (!keyPart(store) || typeof day !== "string" || !rowAddress("floor", store, day) ||
        !validRevision(revision)) return { state: "invalid" };
    try {
      return await coordinate({ store, day }, async (port) => {
        const snapshot = await port.read();
        if (!snapshot || snapshot.store !== store || snapshot.day !== day ||
            !validRevision(snapshot.revision) || !Array.isArray(snapshot.destinations)) return { state: "unavailable" };
        const current = BigInt(snapshot.revision);
        if (BigInt(revision) > current) return { state: "unavailable" };
        if (BigInt(revision) < current) return { state: "stale" };
        if (!snapshot.config?.stores?.some((entry) => entry?.id === store) ||
            !roomsOf(snapshot.config, store).floor || !roomsOf(snapshot.config, store).line) return { state: "refused" };
        if (!Array.isArray(snapshot.floor?.line) || !Array.isArray(snapshot.phone?.line)) return { state: "unavailable" };
        const at = Date.parse(snapshot.at);
        if (!Number.isFinite(at)) return { state: "unavailable" };

        let blocked = false;
        for (const target of snapshot.destinations) {
          const channel = target.platform === "ios" ? "merged" : target.room;
          if (target.store !== store || !keyPart(target.id) || !keyPart(target.personId) ||
              !((target.platform === "ios" && channel === "merged") ||
                (target.platform === "android" && ["floor", "line"].includes(channel)))) continue;
          const id = `${target.platform}:${target.id}:${target.personId}:${channel}`;
          const env = liveEnvelope({ config: snapshot.config, store, date: day, meId: target.personId,
            floorRow: snapshot.floor, queueRow: snapshot.phone, now: at });
          const { updatedAt, ...merged } = env;
          const activeState = channel === "merged" ? merged : channel === "floor" ? env.floor : env.phone;
          const absent = !activeState || activeState.status === "gone";
          const state = absent ? { status: "gone" } : activeState;
          if (await port.pending(id)) {
            blocked = true;
            continue;
          }
          const ack = await port.acknowledged(id);
          if (ack && BigInt(ack.revision) >= current) continue;
          // An absent lane only terminates a previously acknowledged display.
          // A merged envelope is absent exactly when neither room is present.
          if (absent && !ack?.state) continue;
          if (ack && isDeepStrictEqual(ack.state, state)) continue;
          const delivery = { id, revision: snapshot.revision, state, channel, target,
            kind: absent ? "end" : "update" };
          if (!await port.reserve(delivery)) {
            blocked = true;
            continue;
          }
          let result;
          try {
            result = await port.dispatch(delivery);
          } catch {
            return { state: "uncertain" };
          }
          if (result === "acknowledged") await port.advance(id, snapshot.revision, state);
          else if (result === "not-sent") {
            await port.release(delivery);
            return { state: "unavailable" };
          } else return { state: "uncertain" };
        }
        return { state: blocked ? "uncertain" : "processed" };
      });
    } catch {
      return { state: "unavailable" };
    }
  };
}
