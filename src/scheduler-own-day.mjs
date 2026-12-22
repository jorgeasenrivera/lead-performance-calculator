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
// its key, and own is null when the read failed or the reply did not hold up. A 401 or 403 is
// the server saying no, which is how a rollback reaches a phone that is already open, so it
// is marked refused; anything else that fails is an outage. seq is the order the reads were
// asked in, so a reply that comes back late can be told apart from a newer one.
let readSeq = 0;
export async function readOwnMonth({ storeId, accountId, month, request }) {
  const key = ownReadKey({ storeId, accountId, month });
  const seq = ++readSeq;
  if (!key || typeof request !== 'function') return { key, own: null, seq };
  try {
    const r = await request({ action: 'own', storeId, month });
    if (r && (r.status === 401 || r.status === 403)) return { key, own: null, seq, refused: true };
    if (!r || r.ok !== true || !validOwnMonth(r.body, month)) return { key, own: null, seq };
    return { key, own: r.body, seq };
  } catch {
    return { key, own: null, seq };
  }
}

// 'on', 'off', 'closed', or null when the published month has nothing to say about this
// person on that day. A closed store is its own answer: it counts as a day off for staffing,
// but it is the store's closure, not the person's day off.
function publishedMonth(snapshot, { storeId, accountId, month } = {}) {
  if (!snapshot || !snapshot.own || !MONTH.test(month || '')) return null;
  if (snapshot.key !== ownReadKey({ storeId, accountId, month })) return null;
  if (snapshot.own.revision === 0) return null;
  return snapshot.own;
}
const answerOf = (day) => !day || !ANSWERED.has(day.status) ? null : day.status === 'working' ? 'on' : day.status === 'closed' ? 'closed' : 'off';

export function publishedDay(snapshot, { storeId, accountId, date } = {}) {
  if (!DATE.test(date || '')) return null;
  const own = publishedMonth(snapshot, { storeId, accountId, month: date.slice(0, 7) });
  return own ? answerOf(own.days.find((d) => d.date === date)) : null;
}

// Whether today's day-off card shows. A published day on or off decides it. A store closure
// leaves the card where the old days off put it, so a closure never newly asks "I'm in today".
export function offTodayFor({ snapshot, storeId, accountId, date, legacyOff = [] } = {}) {
  const published = publishedDay(snapshot, { storeId, accountId, date });
  if (published === 'on') return false;
  if (published === 'off') return true;
  return Array.isArray(legacyOff) && legacyOff.includes(date);
}

// The days off the phone counts for this month, a closure included: the old list, less the
// days the published month has me working, plus the days it has me off or the store closed.
// Days it leaves Unknown, and every other month, stay as the old list has them.
export function ownDaysOff({ snapshot, storeId, accountId, month, legacyOff = [] } = {}) {
  const legacy = Array.isArray(legacyOff) ? legacyOff : [];
  const own = publishedMonth(snapshot, { storeId, accountId, month });
  if (!own) return legacy;
  const out = new Set(legacy);
  for (const day of own.days) {
    const answer = answerOf(day);
    if (answer === 'on') out.delete(day.date);
    else if (answer) out.add(day.date);
  }
  return [...out].sort();
}

// The request readOwnMonth takes, for the phone: the signed-in session's token, a POST to the
// scheduler endpoint, and the reply kept only when it is a 200 with JSON. A refusal or an
// outage comes back as no answer, never as an error report, since the endpoint is off in
// production and the old days off carry on.
export function ownMonthRequest({ getToken, fetchImpl = globalThis.fetch } = {}) {
  return async (body) => {
    const token = await getToken();
    if (!token) return { ok: false, status: 401, body: null };
    const r = await fetchImpl('/api/scheduler-manual', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { ok: false, status: r.status, body: null };
    return { ok: true, status: r.status, body: await r.json().catch(() => null) };
  };
}

// Which snapshot the phone keeps when a reply arrives. A reply for a store, account or month
// the phone has moved away from is dropped. A reply to a read asked before the one already
// kept is dropped too, so a slow answer from before a rollback can't bring the schedule back.
// A refusal clears the publish the phone was showing, and the board's days off take over. For
// the same key, an older revision arriving late never replaces a newer one, and an outage does
// not wipe a publish already seen.
export function keepOwnSnapshot(current, incoming, wantedKey) {
  if (!incoming || !wantedKey || incoming.key !== wantedKey) return current && current.key === wantedKey ? current : null;
  const mine = current && current.key === wantedKey ? current : null;
  if (mine && Number.isInteger(mine.seq) && Number.isInteger(incoming.seq) && incoming.seq < mine.seq) return mine;
  if (incoming.refused) return incoming;
  if (!current || current.key !== wantedKey || !current.own) return incoming;
  if (!incoming.own) return current;
  return incoming.own.revision < current.own.revision ? current : incoming;
}
