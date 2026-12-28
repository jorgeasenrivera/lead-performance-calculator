import {rowAddress, sameSecret, staffMayUse} from "../../api/_floor-access.mjs";
import {createLinkedRoomProjection} from "./linked-room-projection.mjs";

// Call with the verified account and current database rows while holding
// the command's authorization fence. Never accept these from a request.
export function resolveRoomActor({accountId, store, profile, links} = {}) {
  if (typeof accountId !== "string" || !accountId || profile?.id !== accountId ||
      profile.active !== true || !Array.isArray(links)) return null;
  const scoped = links.filter(link => link?.user_id === accountId && link.store === store);
  if (scoped.length !== 1 || typeof scoped[0].person_id !== "string" || !scoped[0].person_id ||
      !staffMayUse({profile, linkedStores: [store]}, store)) return null;
  return {accountId, personId: scoped[0].person_id};
}

function legacyScope(body) {
  if (body?.schema !== "public" || !["INSERT", "UPDATE"].includes(body.type)) return null;
  const room = {floor_public: "floor", queue_public: "line"}[body.table];
  const match = typeof body.record?.id === "string" && /^([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(body.record.id);
  if (!room || !match || rowAddress(room, match[1], match[2])?.id !== body.record.id) return null;
  return {store: match[1], day: match[2]};
}

// Both producers share the same coordinator and reservation ledger. The
// storage implementation must commit the scope revision with each write to
// either room in the protected domain. Legacy payloads only wake that scope.
export function createProtectedRoomAdapter({legacySecret, linkedSecret, coordinate} = {}) {
  if (typeof legacySecret !== "string" || Buffer.byteLength(legacySecret) < 32 ||
      legacySecret === linkedSecret) throw new TypeError("separate room credentials required");
  const linked = createLinkedRoomProjection({secret: linkedSecret, coordinate});
  return {
    linked,
    async legacy({serviceSecret, body} = {}) {
      if (typeof serviceSecret !== "string" || !sameSecret(serviceSecret, legacySecret)) {
        return {state: "unauthorized"};
      }
      const scope = legacyScope(body);
      if (!scope) return {state: "ignored"};
      try {
        return await coordinate(scope, async port => {
          const snapshot = await port.read();
          if (!snapshot || snapshot.store !== scope.store || snapshot.day !== scope.day) {
            return {state: "unavailable"};
          }
          // Reuse the held scope lock and one coherent read. Bind methods to
          // their original port, which may be backed by a database client.
          const currentPort = Object.fromEntries(["pending", "acknowledged", "reserve",
            "dispatch", "advance", "release"].map(name => [name, port[name].bind(port)]));
          currentPort.read = async () => snapshot;
          const project = createLinkedRoomProjection({secret: linkedSecret,
            coordinate: async (_, apply) => apply(currentPort)});
          return project({serviceSecret: linkedSecret, event: {
            ...scope, type: "linked-room-committed", revision: snapshot.revision
          }});
        });
      } catch {
        return {state: "unavailable"};
      }
    }
  };
}
