// Strip the exact mobile Dashboard refresh from the frozen Scheduler reference.
import { createHash } from "node:crypto";
const digest = source => createHash("sha256").update(source).digest("hex");
const before = "525a5cbfd7628c542c413a24a738b275d5c3dadc048ea0cc4830ab542849bb5a";
const after = "24b3a960e4f5d8b559e11a9b9b47bca551a29b339a975ec31281cd01bbdde9a0";
const slots = [
  [
    17935,
    1,
    "      {pop && pop.k !== \"person\" && <FrPop title={popTitle} onClose={close} cls={\"fr-k-\" + pop.k} focusReturn={pop.focusReturn}>{popBody()}</FrPop>}\n"
  ],
  [
    17878,
    11,
    ""
  ],
  [
    17872,
    0,
    "        {SCHEDULER_CALENDAR && <React.Suspense fallback={null}><SchedulerCalendarEntry store={store} data={data} principalEpoch={schedulerPrincipalEpoch} canOpenStore={schedulerCanOpen} layout=\"compact\" /></React.Suspense>}\n"
  ],
  [
    17781,
    1,
    "  const popTitle = pop ? pop.k : \"\";\n"
  ],
  [
    17655,
    1,
    ""
  ],
  [
    17456,
    1,
    ""
  ],
  [
    17391,
    63,
    ""
  ],
  [
    15392,
    1,
    "  const people = (data.roster || []).filter((a) => a.roleId && coachRoles.has(a.roleId) && lmStatsAll[norm(a.name)]);\n"
  ],
  [
    15390,
    1,
    "  const lmKey = lm.getFullYear() + \"-\" + String(lm.getMonth() + 1).padStart(2, \"0\");\n  const coachRoles = new Set((config.roles || []).filter((r) => r.coaching !== false).map((r) => r.id));\n"
  ],
  [
    15387,
    1,
    "function buildAllMonthEndRecaps({ store, config, data }) {\n"
  ],
  [
    4795,
    1,
    "      <div className={\"fr-sheet\" + (cls ? \" \" + cls : \"\")} role=\"dialog\" aria-label={title} aria-modal={singleAction || undefined} ref={sheetRef}>\n"
  ],
  [
    4769,
    16,
    ""
  ],
  [
    4741,
    1,
    "function FrPop({ title, onClose, children, cls, singleAction = false, focusReturn = null }) {\n"
  ],
  [
    1,
    1,
    ""
  ]
];
export function managerDashboardPreviewInput(source) {
  if (digest(source) !== after) return source;
  const lines = source.match(/[^\n]*\n|[^\n]+$/g);
  for (const [start, length, replacement] of slots) lines.splice(start, length, replacement);
  const restored = lines.join("");
  if (digest(restored) !== before) throw Error("Manager Dashboard preview inverse drifted.");
  return restored;
}
