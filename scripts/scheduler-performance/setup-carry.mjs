import { ruleFor } from "../scheduler-proposal/model.mjs";
import { monthDays } from "./month-model.mjs";

// Fix 3: store hours and each person's hours are entered once and carried into later months until they change.
// Only what a manager entered is carried. A person with nothing entered stays blank in every month after.
const personBlank = p => !Number.isFinite(p?.start) && !Number.isFinite(p?.end) && !Number.isFinite(p?.maxHours) && !Array.isArray(p?.off);
const rulesBlank = (rules, month) => !(rules || []).some(r => r.effective <= monthDays(month).at(-1));

export function setupBlank(store, month) {
  return { rules: rulesBlank(store?.rules, month), people: (store?.people || []).filter(personBlank).map(p => p.id) };
}

// What the target month takes from an earlier month, or null when the earlier month has nothing to give it.
// The store rule is the one in force on the earlier month's last day, dated from the target's first day. Special
// days belong to their own month and are not carried.
export function carriedSetup(from, fromMonth, to, month) {
  if (!(fromMonth < month)) return null;
  const blank = setupBlank(to, month), out = {};
  if (blank.rules) {
    const rule = ruleFor(from?.rules || [], monthDays(fromMonth).at(-1));
    if (rule) out.rules = [{ ...structuredClone(rule), effective: month + "-01", holidays: {} }];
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
