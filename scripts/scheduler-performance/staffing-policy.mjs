import { weekday } from '../scheduler-proposal/model.mjs';
import { validDate as validScheduleDate } from './shift-intervals.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fields = (value, names) => object(value) && Object.keys(value).length === names.length &&
  names.every(name => Object.hasOwn(value, name));
const minutes = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
const window = value => Array.isArray(value) && value.length === 2 && value.every(n => minutes(n, 1440)) && value[0] < value[1];

export function validWeeklyPolicy(person, validDate = validScheduleDate) {
  const policy = person.weeklyPolicy;
  return fields(policy, ['version', 'maximum', 'minimumMinutes', 'minimumBasis', 'vacationMinutes', 'recurringOffExceptions', ...(Object.hasOwn(policy ?? {}, 'vacationDefaultMinutes') ? ['vacationDefaultMinutes'] : [])]) &&
    policy.version === 1 &&
    (policy.vacationDefaultMinutes == null || minutes(policy.vacationDefaultMinutes, 1440)) &&
    object(policy.recurringOffExceptions) && Object.keys(policy.recurringOffExceptions).length <= 366 &&
    Object.entries(policy.recurringOffExceptions).every(([day, reason]) =>
      validDate(day) && typeof reason === 'string' && reason.trim().length > 0 && reason.length <= 200) &&
    object(policy.vacationMinutes) && Object.keys(policy.vacationMinutes).length <= 366 &&
    Object.entries(policy.vacationMinutes).every(([day, value]) => validDate(day) && (value === null || minutes(value, 1440))) &&
    (policy.maximum === 'uncapped' && person.maxHours === null ||
      policy.maximum === 'capped' && Number.isFinite(person.maxHours) && person.maxHours >= 0 && person.maxHours <= 168 ||
      policy.maximum === 'unknown' && person.maxHours === null) &&
    (policy.minimumMinutes === null || minutes(policy.minimumMinutes, 10080) && policy.minimumMinutes > 0) &&
    (policy.minimumBasis === null || policy.minimumMinutes !== null &&
      fields(policy.minimumBasis, ['breaks', 'leave', 'partialWeek', 'shortfall']) &&
      [null, 'scheduled-intervals'].includes(policy.minimumBasis.breaks) &&
      [null, 'dated-vacation-credit'].includes(policy.minimumBasis.leave) &&
      [null, 'manual-review'].includes(policy.minimumBasis.partialWeek) &&
      [null, 'no-exception', 'manager-review'].includes(policy.minimumBasis.shortfall));
}

export function weeklyCapMinutes(person) {
  if (person?.weeklyPolicy && !validWeeklyPolicy(person)) return null;
  if (person?.weeklyPolicy?.maximum === 'uncapped') return Infinity;
  return Number.isFinite(person?.maxHours) ? person.maxHours * 60 : null;
}

export function validStaffingPolicy(policy, rule, validDate, maxPeople) {
  return fields(policy, ['version', 'staffWindows', 'holidayWindows', 'dailyHeadcount', 'concurrentCoverage', ...(Object.hasOwn(policy ?? {}, 'headcountShortfall') ? ['headcountShortfall'] : [])]) &&
    policy.version === 1 &&
    Array.isArray(policy.staffWindows) && policy.staffWindows.length === 7 &&
    policy.staffWindows.every(value => value === null || window(value)) &&
    object(policy.holidayWindows) && Object.keys(policy.holidayWindows).length <= 366 &&
    Object.entries(policy.holidayWindows).every(([day, value]) => validDate(day) && day >= rule.effective &&
      Object.hasOwn(rule.holidays || {}, day) && (value === null || window(value))) &&
    Array.isArray(policy.dailyHeadcount) && policy.dailyHeadcount.length === 7 &&
    policy.dailyHeadcount.every(value => value === 'exempt' || value === null || minutes(value, maxPeople) && value > 0) &&
    [true, false].includes(policy.concurrentCoverage) && [undefined, null, 'no-exception', 'manager-review'].includes(policy.headcountShortfall);
}

export function staffWindow(rule, day) {
  if (!rule?.staffingPolicy) return [rule?.open * 60, rule?.close * 60];
  const policy = rule.staffingPolicy;
  if (Object.hasOwn(rule.holidays || {}, day)) return policy.holidayWindows[day] ?? null;
  return policy.staffWindows[weekday(day)];
}

// Only an explicit timed assignment can use a captured date exception.
export function recurringOffApplies(person, day, hasTimedWork) {
  return person?.off?.includes(weekday(day)) &&
    !(hasTimedWork && person.weeklyPolicy && validWeeklyPolicy(person) &&
      Object.hasOwn(person.weeklyPolicy.recurringOffExceptions, day));
}

export const shortfallKey = ({ kind, day, personId, actual, target }) =>
  JSON.stringify([kind, day, personId, actual, target]);

export function validShortfallApproval(value, validDate) {
  return fields(value, ['kind', 'day', 'personId', 'actual', 'target', 'reason']) &&
    ['daily', 'weekly'].includes(value.kind) && validDate(value.day) &&
    (value.kind === 'daily' ? value.personId === null : typeof value.personId === 'string' && /^[A-Za-z0-9.:_-]{1,80}$/.test(value.personId)) &&
    minutes(value.actual, 10080) && minutes(value.target, 10080) && value.actual < value.target &&
    typeof value.reason === 'string' && value.reason.trim().length > 0 && value.reason.length <= 200;
}

// Scheduler-only scope. A month key has no effect on employment or access.
export function validScheduleExclusions(value) {
  return object(value) && Object.keys(value).length <= 36 &&
    Object.entries(value).every(([month, reason]) => /^(20\d\d|2100)-(0[1-9]|1[0-2])$/.test(month) &&
      typeof reason === 'string' && reason.trim().length > 0 && reason.length <= 200);
}

export function excludedFromSchedule(person, day) {
  return Boolean(person?.scheduleExclusions?.[day.slice(0, 7)]);
}
