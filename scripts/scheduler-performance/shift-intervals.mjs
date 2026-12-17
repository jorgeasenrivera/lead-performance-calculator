// Local wall-clock minutes. This bounded preview rejects overnight and DST-change dates.
export const STORE_TIMEZONE = 'America/New_York';
export const storeTimezone = store => store.timezone || STORE_TIMEZONE;
export function validDate(day) {
  return typeof day === 'string' && /^(20\d{2}|2100)-(0[1-9]|1[0-2])-\d{2}$/.test(day) && day >= '2014-01-01' && day <= '2100-12-31' && Number.isFinite(new Date(day + 'T12:00:00Z').getTime()) && new Date(day + 'T12:00:00Z').toISOString().slice(0,10) === day;
}
// Same inclusive calendar-day bounds as Sage's servedOn rule. Optional legacy
// bounds remain absent; malformed supplied dates must not authorize work.
export function employmentProblem(person, day) {
  const bounds=['hiredAt','departedAt'].map(key=>person?.[key]);
  const dates=bounds.map(value=>value==null||value===''?null:typeof value==='string'?value.slice(0,10):false);
  const calendarDate=value=>typeof value==='string'&&/^(?!0000)\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
  if(!validDate(day)||dates.some(value=>value!==null&&!calendarDate(value))||(dates[0]&&dates[1]&&dates[1]<dates[0]))return 'Employment dates need review.';
  if(dates[0]&&day<dates[0])return 'Before employment start date.';
  if(dates[1]&&day>dates[1])return 'After employment end date.';
  return null;
}
export function minute(value) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h,m] = value.split(':').map(Number); return h*60+m;
}
// Add shift opens at the store's confirmed opening and ends eight hours later, or at closing on a shorter day
// (Jorge, 17 Dec). A closed day, unknown hours, or hours off the minute get no guess: both fields stay empty.
export function newShiftDefault(row) {
  const rule = row?.state === 'open' ? row.rule : null, open = rule?.open * 60, close = rule?.close * 60;
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || close <= open) return null;
  const end = Math.min(open + 480, close);
  return end < 1440 ? { startMinute: open, endMinute: end } : null;
}
export const timeLabel = value => `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
// Display only; timeLabel remains the 24-hour representation for machine inputs.
export const displayTime = value => {
  if (!Number.isInteger(value) || value < 0 || value > 1440) return 'Unknown';
  const hour = Math.floor(value / 60) % 24, minute = String(value % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}${value === 1440 ? ' next day' : ''}`;
};
export function stableLocalDate(day, timezone) {
  if (!validDate(day) || timezone !== STORE_TIMEZONE) return false;
  const format = new Intl.DateTimeFormat('en-US',{timeZone:timezone,timeZoneName:'longOffset'});
  const offset = date => format.formatToParts(date).find(p=>p.type==='timeZoneName').value;
  return offset(new Date(day+'T05:00:00Z')) === offset(new Date(new Date(day+'T05:00:00Z').getTime()+24*3600000));
}
export function shiftProblem(shift, store, day, { strictHours = false } = {}) {
  if (strictHours && !store?.timezone) return 'Store timezone unknown.';
  if (shift.storeId !== store.id) return 'Store identity does not match.';
  if (shift.date !== day || !validDate(day) || !validDate(shift.endDate)) return 'Use a real date with a four-digit year.';
  const employment=employmentProblem(store?.people?.find(p=>p.id===shift.personId),day);if(employment)return employment;
  if (shift.timezone !== storeTimezone(store)) return 'Timezone does not match the store.';
  if (shift.endDate !== day) return 'Overnight shifts are not supported in this preview.';
  if (!stableLocalDate(day, shift.timezone)) return 'DST-change dates or this timezone are not supported.';
  if (!Number.isInteger(shift.startMinute) || !Number.isInteger(shift.endMinute) || shift.startMinute < 0 || shift.endMinute >= 1440 || shift.endMinute <= shift.startMinute) return 'Enter an increasing same-day HH:MM interval.';
  return null;
}
export function personIntervals(record, id, rule, { strictHours = false } = {}) {
  const shifts=(record?.shifts || []).filter(s=>s.personId===id);
  return shifts.length ? shifts.map(s=>[s.startMinute,s.endMinute]) : !strictHours && (record?.on || []).includes(id) && rule ? [[rule.open*60,rule.close*60]] : [];
}
export function unionMinutes(intervals) {
  let end=-Infinity,total=0;
  for(const [a,b] of [...intervals].sort((a,b)=>a[0]-b[0])) { if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){total+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);} }
  return total;
}
export function coverageSegments(rule, record, eligibleIds, { strictHours = false } = {}) {
  const start=rule.open*60,end=rule.close*60;
  const intervals=eligibleIds.flatMap(id=>personIntervals(record,id,rule,{strictHours}).map(([a,b])=>({id,start:Math.max(start,a),end:Math.min(end,b)}))).filter(s=>s.end>s.start);
  const points=[...new Set([start,end,...intervals.flatMap(s=>[s.start,s.end])])].sort((a,b)=>a-b);
  return points.slice(0,-1).map((a,i)=>({start:a,end:points[i+1],count:new Set(intervals.filter(s=>s.start<=a&&s.end>=points[i+1]).map(s=>s.id)).size}));
}
