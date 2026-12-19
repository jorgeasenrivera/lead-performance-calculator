import { ruleFor } from "../scheduler-proposal/model.mjs";
import { monthDays } from "./month-model.mjs";

// Fix 3: store hours and each person's hours are entered once and carried into later months until they change.
// Only what a manager entered is carried. A person with nothing entered stays blank in every month after.
const personBlank = p => !Number.isFinite(p?.start) && !Number.isFinite(p?.end) && !Number.isFinite(p?.maxHours) && !Array.isArray(p?.off);
const rulesBlank = (rules, month) => !(rules || []).some(r => r.effective <= monthDays(month).at(-1));

export function setupBlank(store, month) {
  return { rules: rulesBlank(store?.rules, month), people: (store?.people || []).filter(personBlank).map(p => p.id) };
}

// The parts of a store rule that set the hours and who has to be in. Special days are left out: they never carry.
const HOURS = ["open", "close", "minimum", "capacity", "useCapacity", "closedDays"];
const sameHours = (a, b) => HOURS.every(k => JSON.stringify(a?.[k] ?? null) === JSON.stringify(b?.[k] ?? null));
const dayBefore = day => { const t = new Date(day + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
const asCarried = (rule, month) => ({ ...structuredClone(rule), effective: month + "-01", holidays: {} });

// What the target month takes from an earlier month, or null when the earlier month has nothing to give it.
// The store rule is the one in force on the earlier month's last day, dated from the target's first day. Special
// days belong to their own month and are not carried.
//
// A dated rule cannot say yet whether it was for one day, like a Dec 31 early close, or for good. So when the hours
// changed during the earlier month, nothing is carried for the store: out.ask holds both versions and the manager
// picks which one the new month uses. Hours that did not change during the month carry without the question.
export function carriedSetup(from, fromMonth, to, month) {
  if (!(fromMonth < month)) return null;
  const blank = setupBlank(to, month), out = {};
  if (blank.rules) {
    const rules = from?.rules || [];
    const rule = ruleFor(rules, monthDays(fromMonth).at(-1));
    const earlier = rule && rule.effective >= fromMonth + "-01" ? ruleFor(rules, dayBefore(rule.effective)) : null;
    if (rule && earlier && !sameHours(rule, earlier)) {
      out.ask = { since: rule.effective, changed: asCarried(rule, month), earlier: asCarried(earlier, month) };
    } else if (rule) out.rules = [asCarried(rule, month)];
  }
  const source = new Map((from?.people || []).map(p => [p.id, p]));
  const people = {};
  for (const id of blank.people) {
    const p = source.get(id);
    if (!p || personBlank(p)) continue;
    people[id] = {
      start: Number.isFinite(p.start) ? p.start : null,
      end: Number.isFinite(p.end) ? p.end : null,
      maxHours: Number.isFinite(p.maxHours) ? p.maxHours : null,
      off: Array.isArray(p.off) ? [...p.off] : null,
      ...(p.maxHoursSource ? { maxHoursSource: p.maxHoursSource } : {}),
    };
  }
  if (Object.keys(people).length) out.people = people;
  return Object.keys(out).length ? out : null;
}
