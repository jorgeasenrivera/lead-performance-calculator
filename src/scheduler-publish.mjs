import { validShortfallApproval } from '../scripts/scheduler-performance/staffing-policy.mjs';
import { validDate } from '../scripts/scheduler-performance/shift-intervals.mjs';
// Publish for one store and month: review the saved draft on the server, then
// publish that exact review. Success is reported only when the server confirms
// the new head; every other outcome leaves the draft and the team's schedule as
// they were, and says so.
import {copyDraftJson, revision} from './scheduler-draft-transport.mjs';

const fields = (v, names) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k));
const failed = (reason, extra = {}) => Object.freeze({ok: false, reason, ...extra});

export function createSchedulerPublisher({auth, fetchImpl, requestId, timeoutMs = 15000} = {}) {
  if (typeof auth?.getSnapshot !== 'function' || typeof auth?.getAccessToken !== 'function'
      || typeof fetchImpl !== 'function' || typeof requestId !== 'function'
      || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw Error('configuration');
  const id = () => { const value = requestId(); if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(value)) throw Error('request-id'); return value; };
  // One signed call to the manual endpoint, dropped if the signed-in person
  // changes while it is in flight.
  const session = expectedEpoch => {
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), timeoutMs);
    const current = () => !abort.signal.aborted && !auth.getSnapshot().disposed && auth.getSnapshot().principalEpoch === expectedEpoch;
    const call = async body => {
      const token = await auth.getAccessToken({expectedEpoch, signal: abort.signal});
      if (!current()) throw Error('stale');
      if (typeof token !== 'string' || !/^[A-Za-z0-9._~-]{1,8192}$/.test(token)) throw Error('unauthenticated');
      const response = await fetchImpl('/api/scheduler-manual', {method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
        mode: 'same-origin', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`}, body: JSON.stringify(body), signal: abort.signal});
      const payload = copyDraftJson(await response.json());
      if (!current()) throw Error('stale');
      return {status: response.status, payload};
    };
    return {call, end: () => { clearTimeout(timer); abort.abort(); }};
  };
  const head = h => fields(h, ['draftRev', 'publishedRev']) && revision(h.draftRev) && revision(h.publishedRev) && h.publishedRev >= 1;
  const statusOf = payload => {
    if (!fields(payload, ['version', 'draftRev', 'publishedRev', 'publishedAt', 'publishedDraftRev', 'attempt'])
        || payload.version !== 'scheduler-publication-status/1' || !revision(payload.draftRev) || !revision(payload.publishedRev)) return null;
    const published = payload.publishedRev > 0;
    if (published ? typeof payload.publishedAt !== 'string' || !Number.isFinite(Date.parse(payload.publishedAt)) || !revision(payload.publishedDraftRev)
      : payload.publishedAt !== null || payload.publishedDraftRev !== null) return null;
    return Object.freeze({draftRev: payload.draftRev, publishedRev: payload.publishedRev,
      published: published ? Object.freeze({rev: payload.publishedRev, at: payload.publishedAt, draftRev: payload.publishedDraftRev}) : null});
  };
  return Object.freeze({
    // expectedRev is the saved revision on screen. A review of any other
    // revision is not what the manager is looking at, so it is not published.
    async publish({storeId, month, expectedRev, expectedEpoch, staffingApproval}) {
      if (!revision(expectedRev) || expectedRev < 1 || !revision(expectedEpoch)) return failed('not-saved');
      const {call, end} = session(expectedEpoch);
      let attempt = null;
      try {
        const review = await call({action: 'review', storeId, month, requestId: id(), ...(staffingApproval ? { staffingApproval } : {})});
        if (review.status === 422) {
          if (review.payload?.error === 'staffing-review' && review.payload.draftRev === expectedRev &&
              revision(review.payload.sourceEpoch) && review.payload.sourceEpoch > 0 &&
              Array.isArray(review.payload.shortfalls) && review.payload.shortfalls.length > 0 &&
              review.payload.shortfalls.length <= 200 && review.payload.shortfalls.every(item => validShortfallApproval({...item,reason:'review'}, validDate))) {
            return failed('staffing-review', {draftRev:expectedRev, sourceEpoch:review.payload.sourceEpoch, shortfalls:review.payload.shortfalls});
          }
          const short = Array.isArray(review.payload?.short) ? [...new Set(review.payload.short.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort() : [];
          if (short.length && !review.payload?.missing) return failed('short-days', {short: Object.freeze(short)});
          const missing = Array.isArray(review.payload?.missing) ? review.payload.missing
            .filter(m => fields(m, ['personId', 'day']) && typeof m.personId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.day)) : [];
          return failed('missing-hours', {missing: Object.freeze(missing.map(m => Object.freeze({...m})))});
        }
        if (review.status !== 200 || !/^[0-9a-f]{64}$/.test(review.payload?.contextId || '')) return failed(review.payload?.error || 'review-failed');
        if (review.payload.draftRevision !== expectedRev) return failed('changed');
        attempt = Object.freeze({storeId, month, expectedRev, requestId: id()});
        const published = await call({action: 'publish', storeId, month, requestId: attempt.requestId, contextId: review.payload.contextId});
        const result = published.payload?.result?.head;
        if (published.status === 200 && fields(published.payload, ['result', 'replayed']) && head(result) && result.draftRev === expectedRev + 1)
          return Object.freeze({ok: true, reviewedRev: expectedRev, head: Object.freeze({draftRev: result.draftRev, publishedRev: result.publishedRev})});
        // A refusal is an answer: nothing went out. Anything else may have
        // committed before the answer was lost, so it is checked, never guessed.
        if ([400, 401, 403, 409, 422].includes(published.status)) return failed(published.status === 409 ? 'changed' : published.payload?.error || 'publish-failed');
        return failed('unconfirmed', {attempt});
      } catch {
        return attempt ? failed('unconfirmed', {attempt}) : failed('review-failed');
      } finally { end(); }
    },
    // Settles one unconfirmed publish on the server. published: true carries
    // the head that publish wrote; published: false means it never went out and
    // never will, since the server closes that attempt when it answers.
    async check({attempt, expectedEpoch}) {
      if (!fields(attempt, ['storeId', 'month', 'expectedRev', 'requestId']) || !revision(expectedEpoch)) return failed('check-failed');
      const {call, end} = session(expectedEpoch);
      try {
        const answer = await call({action: 'outcome', storeId: attempt.storeId, month: attempt.month, requestId: attempt.requestId});
        const status = answer.status === 200 ? statusOf(answer.payload) : null, a = answer.payload?.attempt;
        if (!status) return failed('check-failed');
        if (fields(a, ['published']) && a.published === false) return Object.freeze({ok: true, published: false, status});
        if (fields(a, ['published', 'head']) && a.published === true && head(a.head) && a.head.draftRev === attempt.expectedRev + 1)
          return Object.freeze({ok: true, published: true, reviewedRev: attempt.expectedRev, head: Object.freeze({draftRev: a.head.draftRev, publishedRev: a.head.publishedRev}), status});
        return failed('check-failed');
      } catch { return failed('check-failed'); } finally { end(); }
    },
    // What is published for the month now, read when the editor opens it.
    async status({storeId, month, expectedEpoch}) {
      if (!revision(expectedEpoch)) return failed('status-failed');
      const {call, end} = session(expectedEpoch);
      try {
        const answer = await call({action: 'status', storeId, month});
        if (answer.status === 403) return failed('status-forbidden');
        const status = answer.status === 200 && answer.payload?.attempt === null ? statusOf(answer.payload) : null;
        return status ? Object.freeze({ok: true, status}) : failed('status-failed');
      } catch { return failed('status-failed'); } finally { end(); }
    },
  });
}

const weekday = day => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {weekday: 'short', timeZone: 'UTC'});
const list = items => items.length < 3 ? items.join(' and ') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);

// "Add hours for Maya on Fri 11 and Theo on Sat 12 to publish." People keep the
// order the server sent; a long list is cut, since the calendar shows the rest.
export function missingHoursMessage(missing, people, month) {
  const name = id => people?.find?.(p => p.id === id)?.name || 'someone';
  const byPerson = new Map();
  for (const m of missing || []) {
    const days = byPerson.get(m.personId) || [];
    if (!days.includes(m.day)) days.push(m.day);
    byPerson.set(m.personId, days);
  }
  if (!byPerson.size) return `Add hours for every open day in ${monthName(month)} to publish.`;
  const shown = [...byPerson].slice(0, 3).map(([id, days]) => {
    const dates = days.slice(0, 3).map(day => weekday(day) + ' '
      + (day.slice(0, 7) === month ? '' : new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'}) + ' ') + Number(day.slice(-2)));
    return `${name(id)} on ${list(days.length > 3 ? [...dates.slice(0, 2), `${days.length - 2} more days`] : dates)}`;
  });
  const more = byPerson.size - shown.length;
  return `Add hours for ${list(more > 0 ? [...shown, `${more} more ${more === 1 ? 'person' : 'people'}`] : shown)} to publish.`;
}

// "Dec 8 doesn't have enough people on for the whole day, so December can't
// publish yet." Every hour is in, so the day to cover is what the manager needs.
export function shortDaysMessage(days, month) {
  const label = day => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const shown = (days || []).slice(0, 3).map(label);
  const named = list(days.length > 3 ? [...shown.slice(0, 2), `${days.length - 2} more days`] : shown);
  return `${named} ${days.length === 1 ? "doesn't" : "don't"} have enough people on for the whole day, so ${monthName(month)} can't publish yet.`;
}

export const monthName = month => new Date(month + '-01T12:00:00Z').toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
const timeText = at => new Date(at).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'});
const dateText = at => new Date(at).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'America/New_York'});

// What the top bar, the status line and the Publish button say, from the saved
// draft's view and what is known of the month's publication: read from the
// server when the month opens, or confirmed by a publish from this window.
export function publishView(draft, publish, people) {
  const month = draft?.month, name = month ? monthName(month) : 'This month';
  const published = publish?.published || null;
  const unchanged = Boolean(published && draft?.revision === published.draftRev && !draft.dirty && !draft.pending);
  // Blank while the server is read, and never Draft on a guess.
  const label = publish?.reading ? '' : published ? (unchanged ? `Published ${dateText(published.at)}, ${timeText(published.at)}` : 'Changed since published')
    : publish?.unknown ? 'Not sure if published' : 'Draft';
  const saved = ['ready', 'saved'].includes(draft?.phase) && revision(draft?.revision) && draft.revision > 0;
  const settled = saved && draft.active === true && draft.loaded === true && !draft.blocked && !draft.dirty && !draft.pending && !draft.busy && !draft.issue;
  const working = ['publishing', 'checking'].includes(publish?.status), unconfirmed = publish?.status === 'unconfirmed';
  let message = null, retry = false;
  if (publish?.status === 'publishing') message = `Publishing ${name}.`;
  else if (publish?.status === 'checking') message = `Publish not confirmed while Sage checks whether the team has ${name}.`;
  else if (unconfirmed) message = `Publish not confirmed, so check again before you publish ${name}.`;
  else if (publish?.status === 'missing-hours') message = missingHoursMessage(publish.missing, people, month);
  else if (publish?.status === 'staffing-review') message = 'Review each staffing shortfall before publishing.';
  else if (publish?.status === 'short-days' && publish.short?.length) message = shortDaysMessage(publish.short, month);
  else if (publish?.status === 'failed') { message = `${name} didn't publish, so the team still has the last schedule.`; retry = settled; }
  else if (draft?.pending) message = 'Finish or cancel the open form to save it.';
  else if (draft?.dirty) message = 'Saving your changes.';
  else if (unchanged) message = `The team has ${name} on their phones.`;
  else if (published && saved) message = `The team has the ${timeText(published.at)} schedule until you publish again.`;
  return Object.freeze({label, message, retry, check: unconfirmed, buttonText: `Publish ${name}`,
    canPublish: settled && !working && !unconfirmed && !unchanged && publish?.status !== 'staffing-review'});
}
