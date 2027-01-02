import { useCallback, useEffect, useRef, useState } from 'react';
import { badgeColors, badgeIcons, localBadgeIsAbsent } from './sales-badge-choice.mjs';

export const sharedSalesBadges = import.meta.env.VITE_SALES_SHARED_BADGES === '1';
const validChoice = part => part && Object.hasOwn(badgeColors, part.color) && badgeIcons.includes(part.icon);

// One claim attempt per authenticated account in this browser runtime.
// Across sessions the private account row is the durable idempotency key.
const initializationAttempted = new Set();

export function useSharedSalesBadges(accountId, store, request, initialize = false) {
  const scope = sharedSalesBadges && request && accountId && store ? JSON.stringify([accountId,store]) : null;
  const [snapshot, setSnapshot] = useState(null);
  const generation = useRef(0);
  const active = useRef(null);
  const refresh = useCallback(async () => {
    const owner = active.current;
    if (!owner || owner.scope !== scope) return false;
    const attempt = ++generation.current;
    const response = await request(store, null, owner.signal).catch(() => null);
    if (active.current !== owner || generation.current !== attempt) return false;
    if (!response?.ok) {
      setSnapshot(null);
      return false;
    }
    const data = await response.json().catch(() => null);
    if (active.current !== owner || generation.current !== attempt) return false;
    if (!Array.isArray(data?.badges)) { setSnapshot(null); return false; }
    if (initialize && data.canInitialize === true && data.own === null &&
        !initializationAttempted.has(accountId) && localBadgeIsAbsent(accountId)) {
      initializationAttempted.add(accountId);
      const claim = await request(store, {action:'initialize'}, owner.signal).catch(() => null);
      const confirmed = await claim?.json().catch(() => null);
      if (active.current !== owner || generation.current !== attempt) return false;
      if (claim?.status === 401 || claim?.status === 403) {
        setSnapshot(null);
        return false;
      }
      if (claim?.ok && confirmed?.status === 'initialized' && validChoice(confirmed.own) &&
          Number.isSafeInteger(confirmed.own.revision)) data.own = confirmed.own;
    }
    const roster = new Map();
    for (const badge of data.badges) if (typeof badge?.person === 'string' && validChoice(badge)) roster.set(badge.person,badge);
    setSnapshot({scope, roster, own: validChoice(data.own) && Number.isSafeInteger(data.own.revision) ? data.own : null});
    return true;
  }, [scope, store, request, accountId, initialize]);
  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    active.current = {scope,signal:controller.signal};
    const visibleRefresh = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    document.addEventListener('visibilitychange', visibleRefresh);
    window.addEventListener('focus', visibleRefresh);
    const interval = setInterval(visibleRefresh, 15000);
    return () => {
      active.current = null;
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', visibleRefresh);
      window.removeEventListener('focus', visibleRefresh);
    };
  }, [scope, refresh]);
  const save = async input => {
    const owner = active.current;
    if (!owner || owner.scope !== scope) return 'unavailable';
    const response = await request(store,input,owner.signal).catch(() => null);
    if (active.current !== owner) return 'unavailable';
    const body = await response?.json().catch(() => null);
    if (active.current !== owner) return 'unavailable';
    if (response?.ok && ['saved','replay'].includes(body?.status)) {
      await refresh();
      return active.current === owner ? 'saved' : 'unavailable';
    }
    if (response?.status === 409 || response?.status === 401 || response?.status === 403) await refresh();
    return response?.status === 409 ? 'conflict' : 'unavailable';
  };
  return {enabled:!!scope, snapshot:snapshot?.scope === scope ? snapshot : null, save};
}
