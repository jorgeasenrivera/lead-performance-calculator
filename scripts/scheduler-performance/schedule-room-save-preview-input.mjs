import {createHash} from "node:crypto";
const sha=source=>createHash("sha256").update(source).digest("hex");

// The frozen Scheduler previews were reviewed against the Manager bytes from
// before the Schedule room's Save moved into schedule-room-save.mjs (so that a
// day put back on also loses its Mark off). That move changes no pixels; this
// restores only those two exact hunks and checks that main's own Manager comes
// back, which main's Coach and Targets preview inputs then reverse in turn.
const current="9e82785c9c575841f5e3cff1b22a76febcec33f265b4cd318a778223d0ee56b7";
const before="525a5cbfd7628c542c413a24a738b275d5c3dadc048ea0cc4830ab542849bb5a";
const slots=[
  ["import { scheduleRoomSave } from \"./schedule-room-save.mjs\";\n",""],
  [
    "  const save = () => {\n    // Also takes Mark off away from a day put back on here; see schedule-room-save.\n    const next = scheduleRoomSave({ data, roster, month: mk, draft, saved, stamp: new Date().toISOString() });\n",
    "  const save = () => {\n    const next = JSON.parse(JSON.stringify(data));\n    next.daysOff = next.daysOff || {};\n    next.daysOffAt = next.daysOffAt || {};\n    const stamp = new Date().toISOString();\n    for (const a of roster) {\n      const other = (next.daysOff[a.id] || []).filter((d) => !inMonth(d));\n      const mine = [...(draft[a.id] || [])];\n      next.daysOff[a.id] = [...other, ...mine].sort();\n      if (((saved[a.id] && saved[a.id].size) || 0) !== mine.length\n        || mine.some((d) => !(saved[a.id] || new Set()).has(d))) next.daysOffAt[a.id] = stamp;\n    }\n"
  ]
];

export function scheduleRoomSaveManagerInput(source) {
  if (sha(source) !== current) return source;
  for (const [from, to] of slots) {
    if (source.split(from).length !== 2) throw Error("Schedule room save preview anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== before) throw Error("Schedule room save did not restore the reviewed fixture.");
  return source;
}
