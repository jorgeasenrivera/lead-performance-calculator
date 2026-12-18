// The two existing room writes are independently confirmed, never atomic across rooms.
const scopeKeys = ["account", "store", "date"];
const roomOrder = ["phone", "floor"];
const sameScope = (a, b) => scopeKeys.every(k => Boolean(a?.[k]) && a[k] === b?.[k]);
const sameVisit = (entry, joinedAt) => !!joinedAt && entry?.joinedAt === joinedAt;

export function canLeaveBoth(scope, rooms) {
  return sameScope(scope, scope) && roomOrder.every(room => {
    const state = rooms?.[room];
    return state?.enabled === true && !!state.entry?.joinedAt && state.entry.id === scope.account;
  });
}

export function beginBothDeparture(scope, rooms, at) {
  if (!canLeaveBoth(scope, rooms) || !at) return null;
  return {
    scope: { account: scope.account, store: scope.store, date: scope.date },
    at, visits: Object.fromEntries(roomOrder.map(key => [key, rooms[key].entry.joinedAt])), confirmed: {},
  };
}

// This also runs on each latest row that a version-checked writer retries.
// A salesperson who has rejoined since confirming must not be removed again.
export function matchesConfirmedVisit(operation, room, row) {
  const entry = row?.line?.find(x => x.id === operation.scope.account);
  return sameVisit(entry, operation.visits[room]);
}

export async function finishBothDeparture(operation, liveScope, actions) {
  if (!operation) return { outcome: "unavailable", operation };
  const op = { ...operation, confirmed: { ...operation.confirmed } };
  const result = (outcome, room) => ({ outcome, room, operation: op });
  const stillHere = () => sameScope(op.scope, liveScope());
  for (const room of roomOrder) {
    if (!stillHere()) return result("scope-changed", room);
    let evidence;
    const lane = actions[room];
    // Check the saved result before retrying a mutation whose reply may have been lost.
    try { evidence = await lane.read(op); } catch { return result("unconfirmed", room); }
    if (!stillHere()) return result("scope-changed", room);
    const isComplete = (state) => state?.member === false && state?.holdsDesk === false &&
      (room === "phone" ? state.exitAt === op.at : state.checkoutAt === op.at);
    if (!isComplete(evidence)) {
      if (op.confirmed[room] || evidence?.member !== true || !sameVisit(evidence?.entry, op.visits[room])) return result("visit-changed", room);
      // Floor, including the tracker entry, runs only after Phone Line is confirmed.
      try { await lane.apply(op, stillHere); } catch { /* an absent acknowledgement isn't a rejection */ }
      if (!stillHere()) return result("scope-changed", room);
      try { evidence = await lane.read(op); } catch { return result("unconfirmed", room); }
      if (!stillHere()) return result("scope-changed", room);
      if (!isComplete(evidence)) return result("unconfirmed", room);
    }
    op.confirmed[room] = true;
  }
  // Floor's write may have taken time. Do not play the send-off if Phone Line
  // acquired a new visit while that write was in flight.
  let phone;
  try { phone = await actions.phone.read(op); } catch { return result("unconfirmed", "phone"); }
  if (!stillHere()) return result("scope-changed", "phone");
  if (phone?.member !== false || phone?.holdsDesk !== false || phone.exitAt !== op.at) {
    delete op.confirmed.phone;
    return result("visit-changed", "phone");
  }
  return result("done");
}
