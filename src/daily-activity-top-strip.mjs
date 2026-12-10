// A phone summary only. The caller owns store, date, roster and grading.
// Each eligible item pairs a Sage roster ID with its already-normalized report key.
const REQUIRED_FIELDS = ['calls', 'video', 'apptScheduled'];
const WITH_OUTREACH = ['calls', 'text', 'video', 'apptScheduled'];
const REPORT_FIELDS = ['calls', 'text', 'video', 'apptScheduled', 'apptConfirmed', 'apptCreated', 'apptShow', 'email', 'tasks', 'tasksPosted'];
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isKey = (value) => typeof value === 'string' && value.length > 0;

export function selectedDayActivitySummary({ eligibleRoster, selectedDayRecords, outreach = false } = {}) {
  const fields = outreach === true ? WITH_OUTREACH : REQUIRED_FIELDS;
  // Missing is distinct from a reported 0, including for the first contributor.
  const totals = Object.fromEntries(fields.map((field) => [field, null]));
  if (!Array.isArray(eligibleRoster)) return { totals, reported: 0, eligible: 0 };

  const keysById = new Map();
  for (const entry of eligibleRoster) {
    const { id, activityKey } = entry ?? {};
    if (!isKey(id) || !isKey(activityKey)) continue;
    if (!keysById.has(id)) keysById.set(id, activityKey);
    // Inconsistent keys for one ID cannot tell which stored record is theirs.
    else if (keysById.get(id) !== activityKey) keysById.set(id, null);
  }

  // Imported rows are keyed by normalized name, not by ID. One physical row
  // must not count twice if duplicate eligible names share the same import key.
  let reported = 0;
  for (const key of new Set(keysById.values())) {
    if (key === null || !isRecord(selectedDayRecords) || !Object.hasOwn(selectedDayRecords, key)) continue;
    const row = selectedDayRecords[key];
    if (!isRecord(row)) continue;
    if (REPORT_FIELDS.some((field) => Object.hasOwn(row, field) && Number.isFinite(row[field]))) reported++;
    for (const field of fields) {
      if (!Object.hasOwn(row, field) || !Number.isFinite(row[field])) continue;
      totals[field] = (totals[field] ?? 0) + row[field];
    }
  }
  return { totals, reported, eligible: keysById.size };
}
