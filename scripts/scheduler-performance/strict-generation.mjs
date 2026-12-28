import {isDeepStrictEqual} from 'node:util';
import {generateProposal} from './generation.mjs';
import {monthDays} from './month-model.mjs';
import {addDays, ruleFor, weekday} from '../scheduler-proposal/model.mjs';
import {coverageSegments, employmentProblem, shiftProblem, stableLocalDate, validDate} from './shift-intervals.mjs';
import {dayDemand} from './demand-context.mjs';
import {plainJsonProblem} from './persistence/validate.mjs';

const week = day => addDays(day, -((weekday(day) + 6) % 7));
const requireInput = (condition, message) => { if (!condition) throw Error(message); };
const revision = value => Number.isSafeInteger(value) && value > 0;
const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;

const plainObject = value => value != null && Object.getPrototypeOf(value) === Object.prototype;
// Match the absence kinds accepted by month-model's week validation.
const absenceKinds = new Set(['off', 'legacy-off', 'vacation', 'unavailable']);

function exactCoverageGaps(rule, shifts, policy) {
  const eligible = shifts.filter(shift => policy.people[shift.personId]?.eligible === true);
  const gaps = [];
  const count = (minimum, role, group) => {
    const ids = [...new Set(group.map(shift => shift.personId))];
    for (const {start, end, count} of coverageSegments(rule, {shifts: group}, ids, {strictHours: true})) {
      if (count < minimum) gaps.push({start, end, role, missing: minimum - count});
    }
  };
  count(rule.minimum, null, eligible);
  for (const [role, minimum] of Object.entries(policy.requiredRoles)) {
    count(minimum, role, eligible.filter(shift => shift.role === role));
  }
  return gaps;
}

// The caller supplies a trusted, authorized capture. Keeps proposals local to
// this instance so an incoming request cannot substitute records or bindings.
export function createStrictGeneration() {
  const proposals = new WeakMap();
  return {
    generate(source) {
      requireInput(source?.enabled === true, 'Generation disabled.');
      const {month, storeId, epoch, months, policy, history} = structuredClone(source);
      requireInput(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && revision(epoch), 'Invalid source binding.');
      const dates = monthDays(month);
      const stores = {}, records = {}, caps = new Map(), minutes = new Map();
      requireInput(policy?.confirmed === true && policy.people, 'Unconfirmed planning policy.');
      requireInput(plainObject(policy.requiredRoles) && !plainJsonProblem(policy.requiredRoles) &&
        Object.keys(policy.requiredRoles).length <= 3 &&
        Object.entries(policy.requiredRoles).every(([role, minimum]) =>
          role.trim() && Number.isInteger(minimum) && range(minimum, 0, 100)),
      'Invalid role minimums.');
      requireInput(typeof storeId === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(storeId), 'Invalid store.');
      requireInput(Array.isArray(history) && history.length <= 10000 &&
        new Set(history.map(row => row.day)).size === history.length &&
        history.every(row => validDate(row.day) && row.day < dates[0] &&
          (row.state === 'known' ? Number.isSafeInteger(row.units) && row.units >= 0 :
            ['unknown', 'closed'].includes(row.state) && row.units === null)), 'Invalid sold history.');

      const end = addDays(week(dates.at(-1)), 6);
      for (let day = week(dates[0]); day <= end; day = addDays(day, 1)) {
        const key = day.slice(0, 7), entry = months?.[key], store = entry?.store;
        requireInput(revision(entry?.rev) && store?.id === storeId && store.timezone &&
          stableLocalDate(day, store.timezone) && store.timezone === months[month]?.store?.timezone,
        'Missing boundary revision or unsupported timezone.');
        requireInput(Array.isArray(store.people) && store.people.length <= 100 &&
          new Set(store.people.map(p => p.id)).size === store.people.length, 'Invalid roster.');
        const people = new Map(store.people.map(p => [p.id, p]));
        for (const p of people.values()) {
          requireInput(typeof p.id === 'string' && p.id && Array.isArray(p.off) &&
            p.off.every(d => Number.isInteger(d) && range(d, 0, 6)) &&
            range(p.start, 0, 24) && range(p.end, 0, 24) && p.end > p.start &&
            range(p.maxHours, 0, 168) && [p.hiredAt, p.departedAt].every(d => d == null || validDate(d)),
          'Unknown availability or hours.');
          const cap = week(day) + ':' + p.id;
          caps.set(cap, Math.min(caps.get(cap) ?? Infinity, p.maxHours * 60));
          if (key === month) {
            const role = Object.hasOwn(policy.people, p.id) && policy.people[p.id];
            requireInput(typeof role?.eligible === 'boolean' && Array.isArray(role.roles) &&
              role.roles.every(r => typeof r === 'string' && r.trim()) &&
              (!role.eligible || role.roles.length), 'Unknown eligibility or roles.');
          }
        }
        const rule = ruleFor(store.rules, day);
        requireInput(rule && Array.isArray(rule.closedDays) && rule.holidays &&
          range(rule.open, 0, 23) && range(rule.close, 0, 1439 / 60) &&
          Number.isInteger(rule.open * 60) && Number.isInteger(rule.close * 60) && rule.close > rule.open &&
          Number.isInteger(rule.minimum) && range(rule.minimum, 0, 100), 'Unknown store hours or coverage.');
        const state = rule.holidays[day] ?? (rule.closedDays.includes(weekday(day)) ? 'closed' : 'open');
        requireInput(['open', 'closed'].includes(state), 'Unknown day state.');
        const saved = entry.overrides?.[day];
        requireInput(saved || key === month || state === 'closed', 'Missing boundary day.');
        const record = saved ?? {on: [], off: [], shifts: []};
        requireInput([record.on, record.off, record.shifts].every(Array.isArray) &&
          [...record.on, ...record.off].every(id => people.has(id)) &&
          record.on.every(id => record.shifts.some(s => s.personId === id)), 'Unknown assignment time.');
        if (Object.hasOwn(record, 'absences')) {
          requireInput(plainObject(record.absences) && !plainJsonProblem(record.absences) &&
            Object.entries(record.absences).every(([id, absence]) =>
              people.has(id) && plainObject(absence) && absenceKinds.has(absence.kind) &&
              record.off.includes(id) && !record.on.includes(id) &&
              !record.shifts.some(shift => shift.personId === id)), 'Invalid absence record.');
        }
        if (Object.hasOwn(record, 'unknownNotes')) {
          requireInput(plainObject(record.unknownNotes) && Object.entries(record.unknownNotes).every(([id, note]) =>
            people.has(id) && plainObject(note) && !record.on.includes(id) && !record.off.includes(id) &&
            !record.shifts.some(shift => shift.personId === id)), 'Invalid unknown note.');
        }
        requireInput(record.shifts.length <= 5000, 'Too many retained shifts.');
        if (key !== month && state === 'open') {
          for (const person of months[month].store.people) {
            const neighbor = people.get(person.id);
            requireInput(neighbor && (employmentProblem(neighbor, day) ||
              (!record.unknownNotes?.[person.id] && (record.off.includes(person.id) ||
              record.shifts.some(shift => shift.personId === person.id)))), 'Unknown boundary assignment.');
          }
        }
        const latest = new Map();
        for (const shift of [...record.shifts].sort((a, b) => a.startMinute - b.startMinute)) {
          const id = shift.personId, p = people.get(id);
          if (key === month && (shift.role || Object.values(policy.requiredRoles ?? {}).some(n => n > 0))) {
            requireInput(shift.role && policy.people[id]?.roles?.includes(shift.role), 'Unconfirmed retained shift role.');
          }
          requireInput(p && state === 'open' && !record.off.includes(id) && !p.off.includes(weekday(day)) &&
            !shiftProblem(shift, store, day, {strictHours: true}) &&
            shift.startMinute >= Math.max(rule.open, p.start) * 60 &&
            shift.endMinute <= Math.min(rule.close, p.end) * 60 &&
            shift.startMinute >= (latest.get(id) ?? 0), 'Invalid retained shift.');
          latest.set(id, shift.endMinute);
          const cap = week(day) + ':' + id;
          minutes.set(cap, (minutes.get(cap) ?? 0) + shift.endMinute - shift.startMinute);
        }
        records[day] = record;
        stores[key] ??= {...store, history, rules: store.rules.map(r => ({...r, useCapacity: false}))};
      }
      for (const [key, used] of minutes) requireInput(used <= caps.get(key), 'Existing week exceeds its cap.');
      // Use the strictest saved cap across the span for new work. This can
      // underfill a week when caps change, but cannot relax any boundary cap.
      stores[month].people = stores[month].people.map(p => ({
        ...p, maxHours: Math.min(p.maxHours, ...dates.map(day => caps.get(week(day) + ':' + p.id) / 60))
      }));
      stores[month].planningPolicy = {people: policy.people, requiredRoles: policy.requiredRoles};
      const result = generateProposal({month, storeId, stores, records, history,
        policy: {...policy, mode: 'individual', regenerate: false, useMarket: false}});
      const additions = {};
      for (const day of dates) {
        const original = records[day];
        const occupied = new Set([...original.on, ...original.off, ...original.shifts.map(s => s.personId),
          ...Object.keys(original.unknownNotes ?? {}), ...(original.generationLocks ?? [])]);
        const shifts = result.records[day].shifts.filter(s => !occupied.has(s.personId));
        if (shifts.length) additions[day] = shifts;
      }
      const proposalDays = result.days.map(day => {
        const shifts = additions[day.day] ?? [];
        const gaps = day.state === 'open'
          ? exactCoverageGaps(ruleFor(stores[month].rules, day.day), [...records[day.day].shifts, ...shifts], policy)
          : [];
        return {day: day.day, gaps, conflicts: day.conflicts, unknown: day.unknown,
          demand: dayDemand(history, day.day), shifts};
      });
      const status = result.status === 'covered' && proposalDays.every(day => !day.gaps.length)
        ? 'covered' : 'incomplete';
      const proposal = {month, storeId, status, days: proposalDays};
      proposals.set(proposal, {source: structuredClone(source), additions: structuredClone(additions), status});
      return proposal;
    },

    // Returns a draft patch only. The caller must compare the same capture
    // binding atomically when saving and separately authorize publication.
    prepareApply(proposal, current) {
      const saved = proposals.get(proposal);
      requireInput(saved && isDeepStrictEqual(saved.source, current), 'Generation source changed.');
      requireInput(saved.status === 'covered', 'Generation is incomplete.');
      const {month, storeId, epoch, months} = saved.source;
      const changes = {};
      for (const [day, shifts] of Object.entries(saved.additions)) {
        const original = months[month].overrides?.[day] ?? {on: [], off: [], shifts: []};
        changes[day] = {...original, on: [...original.on, ...shifts.map(s => s.personId)],
          shifts: [...original.shifts, ...shifts]};
      }
      return structuredClone({storeId, month, epoch,
        revisions: Object.fromEntries(Object.entries(months).map(([key, value]) => [key, value.rev])),
        changes});
    }
  };
}
