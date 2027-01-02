import { validStaffingPolicy, validWeeklyPolicy } from './staffing-policy.mjs';
import { minute, timeLabel, validDate } from './shift-intervals.mjs';

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const option = (value, label, current) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`;
const options = (items, current) => items.map(([value, label]) => option(value, label, current)).join('');
const time = value => Number.isInteger(value) ? timeLabel(value) : '';
const basisFields = [
  ['breaks', 'Break treatment', 'scheduled-intervals', 'Count entered shift duration'],
  ['leave', 'Vacation credit', 'dated-vacation-credit', 'Count confirmed dated credit'],
  ['partialWeek', 'Partial employment week', 'manual-review', 'Require separate review'],
  ['shortfall', 'Weekly shortfall', 'no-exception', 'Require the full target'],
];

export function staffSettings(rule, date, month, escape) {
  const policy = rule?.staffingPolicy;
  const windows = (name, value) => `<label>Staff from<input type="time" name="${name}-start" value="${time(value?.[0])}"></label><label>Staff until<input type="time" name="${name}-end" value="${time(value?.[1])}"></label>`;
  const holidays = Object.entries(rule?.holidays || {}).filter(([day, state]) => day >= date && state === 'open');
  return `<label>Effective from<input type="date" name="effective" min="${month}-01" max="${month}-31" value="${date}"></label>
    <p>Public hours and closed dates stay in Store hours. Set staff hours and distinct scheduled-person minima here. A blank value needs review.</p>
    <label class="check"><input type="checkbox" name="staff-enabled" ${policy ? 'checked' : ''}>Use staff scheduling policy</label>
    <fieldset data-staff-fields ${policy ? '' : 'disabled'}><legend>Staff hours and headcount</legend>
    ${days.map((day, i) => {
      const required = policy?.dailyHeadcount[i];
      return `<fieldset><legend>${day}</legend><div class="fields">${windows('weekday-' + i, policy?.staffWindows[i])}
      <label>Daily minimum<input type="number" name="headcount-${i}" min="1" max="500" value="${Number.isInteger(required) ? required : ''}"></label>
      <label class="check"><input type="checkbox" name="exempt-${i}" ${required === 'exempt' ? 'checked' : ''}>Exempt</label></div></fieldset>`;
    }).join('')}
    <label>Daily shortfall<select name="headcount-shortfall">${options([['','Needs confirmation'],['no-exception','Require the full headcount'],['manager-review','Allow a reviewed day-specific shortfall']], policy?.headcountShortfall ?? '')}</select></label>
    <label>Concurrent coverage<select name="concurrent" required>${options([['','Choose'],['yes','Also require minimum coverage throughout public hours'],['no','Use daily headcount only']], policy ? policy.concurrentCoverage ? 'yes' : 'no' : '')}</select></label>
    ${holidays.map(([day]) => `<fieldset><legend>Open special day ${escape(day)}</legend><div class="fields">${windows('holiday-' + escape(day), policy?.holidayWindows[day])}</div></fieldset>`).join('')}
    </fieldset>`;
}

function windowFrom(form, name) {
  const start = form.get(name + '-start'), end = form.get(name + '-end');
  if (!start && !end) return null;
  const from = minute(start), to = minute(end);
  if (from === null || to === null || to <= from) throw Error('Enter both staff times, with the end after the start.');
  return [from, to];
}

export function staffRuleFromSettings(form, rule, date) {
  if (!rule) throw Error('Set the public hours before adding staff hours.');
  const next = structuredClone(rule);
  next.effective = date;
  next.holidays = Object.fromEntries(Object.entries(next.holidays).filter(([day]) => day >= date));
  if (form.has('staff-enabled')) {
    const concurrent = form.get('concurrent');
    if (!['yes', 'no'].includes(concurrent)) throw Error('Choose whether concurrent coverage is required.');
    const holidayWindows = Object.fromEntries(Object.entries(next.holidays)
      .filter(([, state]) => state === 'open').map(([day]) => [day, windowFrom(form, 'holiday-' + day)]));
    next.staffingPolicy = {
      version: 1, holidayWindows, concurrentCoverage: concurrent === 'yes', headcountShortfall: form.get('headcount-shortfall') || null,
      staffWindows: days.map((_, i) => windowFrom(form, 'weekday-' + i)),
      dailyHeadcount: days.map((_, i) => {
        const value = form.get('headcount-' + i);
        if (form.has('exempt-' + i)) {
          if (value) throw Error('Clear the minimum before marking a day exempt.');
          return 'exempt';
        }
        return value ? Number(value) : null;
      }),
    };
    if (!validStaffingPolicy(next.staffingPolicy, next, validDate, 500)) throw Error('Review the staff policy values.');
  } else delete next.staffingPolicy;
  return next;
}

export function personPolicySettings(person, date, record, escape) {
  const policy = person.weeklyPolicy;
  const vacation = record?.absences?.[person.id]?.kind === 'vacation';
  const off = (record?.off || []).includes(person.id) || Boolean(record?.absences?.[person.id]);
  return `<label>Scheduler-only exclusion reason for ${escape(date.slice(0,7))}<input name="schedule-exclusion" maxlength="200" value="${escape(person.scheduleExclusions?.[date.slice(0,7)] ?? '')}"></label>
    <p>Leave blank for normal scheduling. This does not change the roster, role, or prior months.</p>
    <label class="check"><input type="checkbox" name="weekly-enabled" ${policy ? 'checked' : ''}>Use weekly hours policy for this person</label>
    <fieldset data-weekly-fields ${policy ? '' : 'disabled'}><legend>Weekly hours</legend><div class="fields">
    <label>Weekly maximum<select name="maximum">${options([['unknown','Unknown'],['uncapped','No maximum'],['capped','Set a maximum']], policy?.maximum ?? (Number.isFinite(person.maxHours) ? 'capped' : 'unknown'))}</select></label>
    <label>Maximum hours<input type="number" name="cap" min="0" max="168" step="any" value="${person.maxHours ?? ''}"></label>
    <label>Minimum hours<input type="number" name="minimum" min="0" max="168" step="any" value="${policy?.minimumMinutes == null ? '' : policy.minimumMinutes / 60}"></label>
    </div><details><summary>Weekly target rules</summary><div class="fields">${basisFields.map(([key, label, value, text]) => `<label>${label}<select name="${key}">${options([['','Needs confirmation'],[value,text], ...(key === 'shortfall' ? [['manager-review','Allow a reviewed person/week shortfall']] : [])], policy?.minimumBasis?.[key] ?? '')}</select></label>`).join('')}</div></details>
    <label>Default vacation credit in minutes<input type="number" name="vacation-default" min="0" max="1440" value="${policy?.vacationDefaultMinutes ?? ''}"></label>
    <fieldset><legend>Assignment date ${escape(date)}</legend>
    ${vacation ? `<label>Paid vacation credit in minutes<input type="number" name="vacation" min="0" max="1440" value="${policy?.vacationMinutes[date] ?? ''}"></label><p>Credit counts toward the weekly target. It adds no scheduled work or staffing.</p>` : '<p>Vacation credit requires a recorded vacation day.</p>'}
    ${!off ? `<label>Approval reason to work on a recurring day off<input name="off-exception" maxlength="200" value="${escape(policy?.recurringOffExceptions[date] ?? '')}"></label>` : '<p>Resolve the recorded absence before requesting a recurring-day-off exception.</p>'}
    </fieldset></fieldset>`;
}

export function weeklyPersonFromSettings(form, person, date) {
  const next = structuredClone(person);
  const reason = String(form.get('schedule-exclusion') || '').trim();
  const month = date.slice(0, 7);
  if (reason) next.scheduleExclusions = { ...next.scheduleExclusions, [month]: reason };
  else if (next.scheduleExclusions) {
    delete next.scheduleExclusions[month];
    if (!Object.keys(next.scheduleExclusions).length) delete next.scheduleExclusions;
  }
  if (!form.has('weekly-enabled')) {
    if (person.weeklyPolicy) throw Error('An existing weekly policy requires an explicit replacement.');
    return next;
  }
  const maximum = form.get('maximum'), cap = form.get('cap'), minimum = form.get('minimum');
  const minimumMinutes = minimum ? Math.round(Number(minimum) * 60) : null;
  if (minimum && (minimumMinutes < 1 || Math.abs(minimumMinutes / 60 - Number(minimum)) > 0.000001))
    throw Error('Enter a positive weekly minimum to whole-minute precision.');
  if (maximum === 'capped' && !cap) throw Error('Enter the weekly maximum.');
  next.maxHours = maximum === 'capped' ? Number(cap) : null;
  if (maximum === 'capped') next.maxHoursSource = 'manager-confirmed';
  else delete next.maxHoursSource;
  const vacationMinutes = { ...person.weeklyPolicy?.vacationMinutes };
  const recurringOffExceptions = { ...person.weeklyPolicy?.recurringOffExceptions };
  if (form.has('vacation')) {
    const value = form.get('vacation');
    if (value === '') delete vacationMinutes[date];
    else vacationMinutes[date] = Number(value);
  }
  if (form.has('off-exception')) {
    const reason = form.get('off-exception').trim();
    if (reason) recurringOffExceptions[date] = reason;
    else delete recurringOffExceptions[date];
  }
  next.weeklyPolicy = {
    version: 1, maximum, minimumMinutes, vacationMinutes, recurringOffExceptions,
    vacationDefaultMinutes: form.get('vacation-default') ? Number(form.get('vacation-default')) : null,
    minimumBasis: minimumMinutes !== null ? Object.fromEntries(basisFields.map(([key]) => [key, form.get(key) || null])) : null,
  };
  if (!validWeeklyPolicy(next)) throw Error('Review the weekly policy values.');
  return next;
}
