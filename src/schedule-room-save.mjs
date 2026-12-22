/* What the Schedule room writes when a manager presses Save for one month.

   The room edits days off for the people it shows. Mark off on the Dashboard
   writes the same day into two lists: daysOff, and forcedOff, the manager's own
   mark that outranks any evidence they came in (see isOff). The room only ever
   rewrote daysOff, so a day put back on in the room kept its forcedOff mark.
   isOff then still read that person as off, and the new Scheduler, which treats
   a forcedOff day missing from daysOff as a conflict, refused to read that day
   at all. Saving the room now takes the mark off a day the room put back on,
   and leaves every mark on a day that is still off, in another month, or on a
   person the room does not show. */
export function scheduleRoomSave({ data, roster, month, draft, saved, stamp }) {
  const inMonth = (d) => String(d).slice(0, 7) === month;
  const next = JSON.parse(JSON.stringify(data));
  next.daysOff = next.daysOff || {};
  next.daysOffAt = next.daysOffAt || {};
  for (const a of roster) {
    const other = (next.daysOff[a.id] || []).filter((d) => !inMonth(d));
    const mine = [...(draft[a.id] || [])];
    next.daysOff[a.id] = [...other, ...mine].sort();
    if (((saved[a.id] && saved[a.id].size) || 0) !== mine.length
      || mine.some((d) => !(saved[a.id] || new Set()).has(d))) next.daysOffAt[a.id] = stamp;
    const forced = next.forcedOff && next.forcedOff[a.id];
    if (Array.isArray(forced)) {
      const off = new Set(mine);
      const kept = forced.filter((d) => !inMonth(d) || off.has(d));
      if (kept.length !== forced.length) next.forcedOff[a.id] = kept;
    }
  }
  return next;
}
