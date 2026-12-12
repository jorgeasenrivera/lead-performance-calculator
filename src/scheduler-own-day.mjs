// What the salesperson phone needs from the published schedule: is today on or off for me?
// The phone keeps the old days off as the answer whenever the published month cannot say,
// so nothing changes for a store that has not published, for a day left Unknown, or while
// the endpoint is off. The draft never comes through here: the "own" read only returns the
// signed-in person's published days for one store and month.

const OFF = new Set(['off', 'vacation', 'unavailable', 'closed']);
const ANSWERED = new Set(['working', ...OFF]);
const STATUSES = new Set([...ANSWERED, 'unknown', 'unentered']);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// One key per store, account and month. A reply is used only while the phone still shows
// the same three, so a slow reply for another store or another sign-in can't land here.
export function ownReadKey({ storeId, accountId, month } = {}) {
  if (typeof storeId !== 'string' || !storeId || typeof accountId !== 'string' || !accountId || !MONTH.test(month || '')) return null;
  return JSON.stringify([storeId, accountId, month]);
}

// Anything the server sends that is not exactly a published month for this month counts as
// no answer, which leaves the old days off in charge.
export function validOwnMonth(body, month) {
  if (!body || typeof body !== 'object' || body.version !== 'scheduler-own/2') return false;
  if (!Number.isInteger(body.revision) || body.revision < 0 || !Array.isArray(body.days) || body.days.length > 31) return false;
  const seen = new Set();
  for (const day of body.days) {
    if (!day || typeof day !== 'object' || !DATE.test(day.date || '') || !day.date.startsWith(month + '-') || seen.has(day.date)) return false;
    if (!STATUSES.has(day.status) || !Array.isArray(day.intervals)) return false;
    if ((day.status === 'working') !== (day.intervals.length > 0)) return false;
    seen.add(day.date);
  }
  return true;
}

// request(body) resolves to { ok, status, body } and may throw. The snapshot always carries
// its key, and own is null when the read failed or the reply did not hold up.
export async function readOwnMonth({ storeId, accountId, month, request }) {
  const key = ownReadKey({ storeId, accountId, month });
  if (!key || typeof request !== 'function') return { key, own: null };
  try {
    const r = await request({ action: 'own', storeId, month });
    if (!r || r.ok !== true || !validOwnMonth(r.body, month)) return { key, own: null };
    return { key, own: r.body };
  } catch {
    return { key, own: null };
  }
}

// 'on', 'off', or null when the published month has nothing to say about this person today.
export function publishedDay(snapshot, { storeId, accountId, date } = {}) {
  if (!snapshot || !snapshot.own || !DATE.test(date || '')) return null;
  if (snapshot.key !== ownReadKey({ storeId, accountId, month: date.slice(0, 7) })) return null;
  if (snapshot.own.revision === 0) return null;
  const day = snapshot.own.days.find((d) => d.date === date);
  if (!day || !ANSWERED.has(day.status)) return null;
  return day.status === 'working' ? 'on' : 'off';
}

export function offTodayFor({ snapshot, storeId, accountId, date, legacyOff = [] } = {}) {
  const published = publishedDay(snapshot, { storeId, accountId, date });
  if (published === 'on') return false;
  if (published === 'off') return true;
  return Array.isArray(legacyOff) && legacyOff.includes(date);
}

// Which snapshot the phone keeps when a reply arrives. A reply for a store, account or month
// the phone has moved away from is dropped. For the same key, an older revision arriving late
// never replaces a newer one, and a failed read does not wipe a publish already seen.
export function keepOwnSnapshot(current, incoming, wantedKey) {
  if (!incoming || !wantedKey || incoming.key !== wantedKey) return current && current.key === wantedKey ? current : null;
  if (!current || current.key !== wantedKey || !current.own) return incoming;
  if (!incoming.own) return current;
  return incoming.own.revision < current.own.revision ? current : incoming;
}
