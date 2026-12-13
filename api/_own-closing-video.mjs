// Local qualification candidate. Only the verified account's link can select a
// roster identity. All broad records stay server-side.
const fields = ['bhVideoPct', 'engagedVideoPct', 'apptVideoDayPct'];
const cachePolicy = 'private, no-store';
const typedRange = (n, max) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max;
const norm = (name) => typeof name === 'string' ? name.trim().toLowerCase().replace(/\s+/g, ' ') : '';
const own = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : undefined;
const empty = () => Object.fromEntries(fields.map((key) => [key, null]));
const monthNow = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit',
});
function easternMonth(now) {
  const parts = Object.fromEntries(monthNow.formatToParts(now).map(({type, value}) => [type,value]));
  return parts.year + '-' + parts.month;
}

export function ownClosingVideoHandler(reader, clock = () => new Date()) {
  return async function read({method, authorization, query}) {
    const response = (status, body) => ({status, headers: {'Cache-Control': cachePolicy}, body});
    try {
      if (method !== 'GET') return response(405, {error: 'Read only'});
      const token = typeof authorization === 'string' && /^Bearer\x20([^\s,]+)$/.exec(authorization)?.[1];
      if (!token) return response(401, {error: 'Sign in first'});
      const userId = await reader.verifiedUserId(token);
      if (!userId) return response(401, {error: 'Sign in first'});
      const {storeId, month} = query || {};
      if (Object.keys(query || {}).some((k) => !['storeId', 'month'].includes(k))
        || typeof storeId !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(storeId)
        || typeof month !== 'string' || month !== easternMonth(clock())) {
        return response(400, {error: 'Choose a store and the current month'});
      }
      const profile = await reader.profile(userId);
      // A manager's floor link is the approval for a salesperson. The profile
      // can remain pending for Manager access, so match the existing floor door.
      const mayUseFloor = (p) => p?.active === true && p.role !== 'admin'
        && (p.pending === true || p.requestedRole === 'associate');
      if (!mayUseFloor(profile)) return response(403, {error: 'Not available'});
      const link = await reader.link(userId, storeId);
      if (!(typeof link?.personId === 'string' && link.personId && link.userId === userId && link.storeId === storeId)) {
        return response(403, {error: 'Not available'});
      }
      const data = await reader.store(storeId);
      const roster = Array.isArray(data?.roster) ? data.roster : [];
      const matches = roster.filter((a) => a?.id === link.personId);
      const person = matches[0];
      const key = norm(person?.name);
      if (matches.length !== 1 || !key || !person.roleId
        || roster.filter((a) => norm(a?.name) === key).length !== 1
        || (data.departed || []).some((a) => norm(a?.name) === key)
        || (data.excluded || []).some((name) => norm(name) === key)) {
        return response(403, {error: 'Not available'});
      }
      const row = own(own(data.months, month)?.stats, key);
      const rates = empty(), goals = empty();
      for (const field of fields) {
        const value = own(row, field);
        if (typedRange(value, 1)) rates[field] = value;
      }
      const settings = await reader.standards(storeId, person.roleId);
      const tiers = Array.isArray(settings?.tiers)
        ? settings.tiers.filter((tier) => typeof tier?.cap === 'number' && !Number.isNaN(tier.cap)).sort((a,b) => a.cap - b.cap)
        : [];
      const tier = tiers.find((item) => (row?.opps ?? 0) <= item.cap) ?? tiers.at(-1);
      for (const req of Array.isArray(tier?.requirements) ? tier.requirements : []) {
        if (fields.includes(req?.metric) && typedRange(req.min, 100)) goals[req.metric] = req.min;
      }
      // Do not return a now-stale identity after the server finishes gathering data.
      const [confirmed, currentProfile] = await Promise.all([reader.link(userId, storeId), reader.profile(userId)]);
      if (!mayUseFloor(currentProfile)) return response(403, {error: 'Not available'});
      if (confirmed?.personId !== link.personId || confirmed?.storeId !== storeId || confirmed?.userId !== userId
        || month !== easternMonth(clock())) return response(409, {error: 'Please reopen Closing rates'});
      return response(200, {storeId, associateId: link.personId, month, rates, goals});
    } catch {
      return response(503, {error: 'Could not load video rates'});
    }
  };
}
