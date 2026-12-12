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
  return Object.freeze({
    // expectedRev is the saved revision on screen. A review of any other
    // revision is not what the manager is looking at, so it is not published.
    async publish({storeId, month, expectedRev, expectedEpoch}) {
      if (!revision(expectedRev) || expectedRev < 1 || !revision(expectedEpoch)) return failed('not-saved');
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
      let stage = 'review';
      try {
        const review = await call({action: 'review', storeId, month, requestId: id()});
        if (review.status === 422) {
          const missing = Array.isArray(review.payload?.missing) ? review.payload.missing
            .filter(m => fields(m, ['personId', 'day']) && typeof m.personId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.day)) : [];
          return failed('missing-hours', {missing: Object.freeze(missing.map(m => Object.freeze({...m})))});
        }
        if (review.status !== 200 || !/^[0-9a-f]{64}$/.test(review.payload?.contextId || '')) return failed(review.payload?.error || 'review-failed');
        if (review.payload.draftRevision !== expectedRev) return failed('changed');
        stage = 'publish';
        const published = await call({action: 'publish', storeId, month, requestId: id(), contextId: review.payload.contextId});
        const head = published.payload?.result?.head;
        if (published.status !== 200 || !fields(published.payload, ['result', 'replayed']) || !fields(head, ['draftRev', 'publishedRev'])
            || !revision(head.draftRev) || !revision(head.publishedRev) || head.publishedRev < 1 || head.draftRev !== expectedRev + 1)
          return failed(published.status === 409 ? 'changed' : published.payload?.error || 'publish-failed', {uncertain: published.status >= 500});
        return Object.freeze({ok: true, reviewedRev: expectedRev, head: Object.freeze({draftRev: head.draftRev, publishedRev: head.publishedRev})});
      } catch {
        // A lost publish response may still have committed. It is reported as not
        // published; trying again is refused as changed rather than doubled.
        return failed(stage === 'publish' ? 'publish-unknown' : 'review-failed', {uncertain: stage === 'publish'});
      } finally { clearTimeout(timer); abort.abort(); }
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

export const monthName = month => new Date(month + '-01T12:00:00Z').toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
const timeText = at => new Date(at).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'});
const dateText = at => new Date(at).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'America/New_York'});

// What the top bar, the status line and the Publish button say, from the saved
// draft's view and this window's last publish for the month. Publication is only
// known after this window confirms one; a reopened month reads Draft.
export function publishView(draft, publish, people) {
  const month = draft?.month, name = month ? monthName(month) : 'This month';
  const published = publish?.published || null;
  const unchanged = Boolean(published && draft?.revision === published.draftRev && !draft.dirty && !draft.pending);
  const label = published ? (unchanged ? `Published ${dateText(published.at)}, ${timeText(published.at)}` : 'Changed since published') : 'Draft';
  const saved = ['ready', 'saved'].includes(draft?.phase) && revision(draft?.revision) && draft.revision > 0;
  const settled = saved && draft.active === true && draft.loaded === true && !draft.blocked && !draft.dirty && !draft.pending && !draft.busy && !draft.issue;
  const working = publish?.status === 'publishing';
  let message = null, retry = false;
  if (working) message = `Publishing ${name}.`;
  else if (publish?.status === 'missing-hours') message = missingHoursMessage(publish.missing, people, month);
  else if (publish?.status === 'failed') { message = `${name} didn't publish, so the team still has the last schedule.`; retry = settled; }
  else if (draft?.dirty || draft?.pending) message = 'Save before you publish.';
  else if (unchanged) message = `The team has ${name} on their phones.`;
  else if (published && saved) message = `The team has the ${timeText(published.at)} schedule until you publish again.`;
  return Object.freeze({label, message, retry, buttonText: `Publish ${name}`, canPublish: settled && !working && !unchanged});
}
