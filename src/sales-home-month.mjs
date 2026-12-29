import { useEffect, useState } from "react";

export function useSalesHomeMonth({ store, month, account, associate, active, read }) {
  const scope = JSON.stringify([store, month, account, associate]);
  const eligible = Boolean(store && month && associate && (!account || account === associate));
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    if (!eligible || !active) return;
    let closed = false;
    let timer;
    const refresh = async () => {
      let board;
      try { board = await read(store); } catch { /* Leave the current month unavailable until a read succeeds. */ }
      if (closed) return;
      const matches = board?.storeId === store && board.ym === month;
      if (matches) {
        const named = [board.roster, board.people].flatMap(list => Array.isArray(list) ? list : [])
          .find(person => person?.id === associate && person.name);
        setSnapshot({
          scope, month, associateName: named?.name, stats: board.months?.[month]?.stats ?? null,
          goals: board.goals ?? null, thresholds: board.thresholds ?? null,
        });
      }
      timer = setTimeout(refresh, matches && Object.keys(board.months?.[month]?.stats ?? {}).length ? 120000 : 5000);
    };
    refresh();
    return () => { closed = true; clearTimeout(timer); };
  }, [active, associate, eligible, month, read, scope, store]);

  return eligible && snapshot?.scope === scope ? snapshot : null;
}
