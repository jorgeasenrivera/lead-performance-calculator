import { norm } from "../api/_report-parsers.mjs";
import { shortLabel } from "../api/_store-keys.mjs";

export function salesHomeMonthScope(store, month, account) {
  return JSON.stringify([store, month, account]);
}

export function linkedSalesFullName(people, account) {
  const ownNames = new Set(people.filter(person => person.id === account).map(person => norm(person.name)));
  if (ownNames.size !== 1) return null;
  const [full] = ownNames;
  if (people.some(person => person.id !== account && norm(person.name) === full)) return null;
  return full;
}

function resolveReportKey(people, account, full, keys) {
  const peers = people.filter(person => person.id !== account);

  // Resolve one published key for the entire screen, including goals and the
  // rank lookup. Similar-looking keys belonging to another ID never fill gaps.
  const exact = keys.filter(key => norm(key) === full);
  let reportKey = exact.length === 1 ? exact[0] : null;
  if (!exact.length) {
    const alias = norm(shortLabel(full));
    const matchesAlias = name => norm(name) === alias || norm(shortLabel(name)) === alias;
    const aliases = keys.filter(matchesAlias);
    if (!peers.some(person => matchesAlias(person.name)) && aliases.length === 1 && norm(aliases[0]) === alias)
      reportKey = aliases[0];
  }
  return reportKey;
}

export function salesHomeMonthSnapshot(board, store, month, account) {
  if (!account || board?.storeId !== store || board.ym !== month) return null;
  const stats = board.months?.[month]?.stats ?? null;
  const goals = board.goals ?? null;
  const people = [board.roster, board.people].flatMap(list => Array.isArray(list) ? list : [])
    .filter(person => person?.id && typeof person.name === "string" && norm(person.name));
  const full = linkedSalesFullName(people, account);
  if (!full) return null;
  const keys = [...new Set([...Object.keys(stats ?? {}), ...Object.keys(goals ?? {})])];
  const reportKey = resolveReportKey(people, account, full, keys);
  const reportPeople = new Map();
  const ambiguousKeys = new Set();
  for (const id of new Set(people.map(person => person.id))) {
    const name = linkedSalesFullName(people, id);
    const key = name && resolveReportKey(people, id, name, keys);
    if (!key || ambiguousKeys.has(key)) continue;
    if (reportPeople.has(key)) {
      reportPeople.delete(key);
      ambiguousKeys.add(key);
    } else reportPeople.set(key, id);
  }
  return { scope: salesHomeMonthScope(store, month, account), month, reportKey, stats, goals, linkedFullName: full,
    reportPeople, thresholds: board.thresholds ?? null };
}

export function currentSalesHomeMonth(snapshot, scope, account, associate) {
  return account && account === associate && snapshot?.scope === scope ? snapshot : null;
}
