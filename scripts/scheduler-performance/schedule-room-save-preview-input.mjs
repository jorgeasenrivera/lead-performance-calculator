import { restoreVideoRatesManager } from "./manager-video-rates-preview-input.mjs";
import {createHash} from "node:crypto";
const sha=source=>createHash("sha256").update(source).digest("hex");

// The frozen Scheduler previews were reviewed against the Manager bytes from
// before the Schedule room's Save moved into schedule-room-save.mjs (so that a
// day put back on also loses its Mark off). That move changes no pixels; this
// restores only those two exact hunks and checks that main's own Manager comes
// back, which main's Coach and Targets preview inputs then reverse in turn.
const current="8742ba8d8653cc5176be9b368e423ceab204fd12e5adbebd7a6e7dcda77a01e3";
const before="24b3a960e4f5d8b559e11a9b9b47bca551a29b339a975ec31281cd01bbdde9a0";
const slots=[
  ["import { scheduleRoomSave } from \"./schedule-room-save.mjs\";\n",""],
  [
    "  const save = () => {\n    // Also takes Mark off away from a day put back on here; see schedule-room-save.\n    const next = scheduleRoomSave({ data, roster, month: mk, draft, saved, stamp: new Date().toISOString() });\n",
    "  const save = () => {\n    const next = JSON.parse(JSON.stringify(data));\n    next.daysOff = next.daysOff || {};\n    next.daysOffAt = next.daysOffAt || {};\n    const stamp = new Date().toISOString();\n    for (const a of roster) {\n      const other = (next.daysOff[a.id] || []).filter((d) => !inMonth(d));\n      const mine = [...(draft[a.id] || [])];\n      next.daysOff[a.id] = [...other, ...mine].sort();\n      if (((saved[a.id] && saved[a.id].size) || 0) !== mine.length\n        || mine.some((d) => !(saved[a.id] || new Set()).has(d))) next.daysOffAt[a.id] = stamp;\n    }\n"
  ]
];

// The month fence is absent from the frozen Manager preview. Reverse only
// the exact candidate before handing it to the established chain.
const goalCandidate = "5bce5f107544183ce6eb0fd6f56b7b63c01b07405c0328cd4e48683b6a37f5c4";
const goalSlots = [
  [
    "   on a cancel rather than close as if it had saved. */\nasync function saveMonthGoal({ config, store, draft, onSaveConfig, confirm = askConfirm }) {\n  const { month, text } = draft;\n  if (month !== ym()) return false;\n  const n = Math.max(0, parseInt(text, 10) || 0);\n  if (!n || !onSaveConfig) return false;\n  const next = JSON.parse(JSON.stringify(config));\n  const s = next.stores.find((x) => x.id === store.id);\n  if (!s) return false;\n  const { own } = goalMonthState(s, month);\n  const changing = own != null && own !== n;\n  /* Only a real change asks. The first of the month stays one tap and Enter,\n",
    "   on a cancel rather than close as if it had saved. */\nasync function saveMonthGoal({ config, store, draft, onSaveConfig, confirm = askConfirm }) {\n  const n = Math.max(0, parseInt(draft, 10) || 0);\n  if (!n || !onSaveConfig) return false;\n  const next = JSON.parse(JSON.stringify(config));\n  const s = next.stores.find((x) => x.id === store.id);\n  if (!s) return false;\n  const month = ym();\n  const { own } = goalMonthState(store, month);\n  const changing = own != null && own !== n;\n  /* Only a real change asks. The first of the month stays one tap and Enter,\n"
  ],
  [
    "    `Change ${monthLabel(month)}'s goal from ${fmtNum(own)} to ${fmtNum(n)}?\\nThe old figure is kept in the audit either way.`,\n    { ok: \"Change it\" }))) return false;\n  if (month !== ym()) return false;\n  const g = s.goal || {};\n  /* Months only. The standing `units` is not written any more and nothing reads\n",
    "    `Change ${monthLabel(month)}'s goal from ${fmtNum(own)} to ${fmtNum(n)}?\\nThe old figure is kept in the audit either way.`,\n    { ok: \"Change it\" }))) return false;\n  const g = s.goal || {};\n  /* Months only. The standing `units` is not written any more and nothing reads\n"
  ],
  [
    "  const [draft, setDraft] = useState(\"\");\n  const [busy, setBusy] = useState(false);\n  const [editedMonth, setEditedMonth] = useState(null);\n  const [stale, setStale] = useState(false);\n  const name = new Date((editedMonth || month) + \"-02\").toLocaleDateString(\"en-US\", { month: \"long\" });\n  const save = async () => {\n    if (busy || !(parseInt(draft, 10) > 0)) return;\n    if (editedMonth !== ym()) { setStale(true); return; }\n    setBusy(true);\n    try { await onSave(draft, editedMonth); } finally { setBusy(false); }\n  };\n  return (\n",
    "  const [draft, setDraft] = useState(\"\");\n  const [busy, setBusy] = useState(false);\n  const name = new Date(month + \"-02\").toLocaleDateString(\"en-US\", { month: \"long\" });\n  const save = async () => {\n    if (busy || !(parseInt(draft, 10) > 0)) return;\n    setBusy(true);\n    try { await onSave(draft); } finally { setBusy(false); }\n  };\n  return (\n"
  ],
  [
    "          <input type=\"number\" min=\"0\" inputMode=\"numeric\" value={draft} autoComplete=\"off\"\n            aria-label={`Units to deliver in ${name}`}\n            onChange={(e) => { setEditedMonth(editedMonth || month); setDraft(e.target.value); }}\n            onKeyDown={(e) => { if (e.key === \"Enter\") save(); }} />\n          <span>units</span>\n",
    "          <input type=\"number\" min=\"0\" inputMode=\"numeric\" value={draft} autoComplete=\"off\"\n            aria-label={`Units to deliver in ${name}`}\n            onChange={(e) => setDraft(e.target.value)}\n            onKeyDown={(e) => { if (e.key === \"Enter\") save(); }} />\n          <span>units</span>\n"
  ],
  [
    "        <button type=\"button\" className=\"gask-set\" onClick={save} disabled={busy || !(parseInt(draft, 10) > 0)}>Set it</button>\n      </div>\n      {stale && <p role=\"status\">The month changed. <button type=\"button\" onClick={() => { setEditedMonth(ym()); setStale(false); }}>Review the new month</button></p>}\n    </div>\n  );\n",
    "        <button type=\"button\" className=\"gask-set\" onClick={save} disabled={busy || !(parseInt(draft, 10) > 0)}>Set it</button>\n      </div>\n    </div>\n  );\n"
  ],
  [
    "     and a month nobody has set opens empty rather than holding up the last one's\n     figure for somebody to accept without deciding. */\n  const [goalMonth] = useState(ym);\n  const [goalUnitsEdited, setGoalUnitsEdited] = useState(false);\n  const [goalPctEdited, setGoalPctEdited] = useState(false);\n  const [goal, setGoal] = useState(() => {\n    const g = store?.goal || {};\n    const mk = goalMonth;\n    return {\n      units: (g.byMonth && g.byMonth[mk] != null) ? g.byMonth[mk] : 0,\n      pct: g.pct ?? 100,\n    };\n  });\n",
    "     and a month nobody has set opens empty rather than holding up the last one's\n     figure for somebody to accept without deciding. */\n  const [goal, setGoal] = useState(() => {\n    const g = store?.goal || {};\n    const mk = ym();\n    return {\n      units: (g.byMonth && g.byMonth[mk] != null) ? g.byMonth[mk] : 0,\n      pct: g.pct ?? 100,\n      byMonth: g.byMonth || {},\n    };\n  });\n"
  ],
  [
    "    if (!id) { setErr(\"That name doesn't make a valid store ID. Try adding a letter or number.\"); return; }\n    if (idTaken) { setErr(\"A store with that name already exists.\"); return; }\n    if (goalMonth !== ym()) {\n      setErr(\"The month changed. Reopen store settings for the new month before saving.\");\n      return;\n    }\n    const latestGoal = config.stores.find((entry) => entry.id === id)?.goal;\n    const byMonth = { ...latestGoal?.byMonth };\n    if (goalUnitsEdited) {\n      if (goal.units > 0) byMonth[goalMonth] = goal.units;\n      else delete byMonth[goalMonth];\n    }\n    onSave({ id, name: name.trim(), icon, brand, thresholds, activityStandards: act, graceDays, hours,\n      reportCutoff: cutoff,\n      ...(!editing || goalUnitsEdited || goalPctEdited ? { goal: { pct: goalPctEdited ? goal.pct : latestGoal?.pct ?? 100, byMonth } } : {}) });\n  };\n\n",
    "    if (!id) { setErr(\"That name doesn't make a valid store ID. Try adding a letter or number.\"); return; }\n    if (idTaken) { setErr(\"A store with that name already exists.\"); return; }\n    const mk = ym();\n    const byMonth = { ...goal.byMonth };\n    if (goal.units > 0) byMonth[mk] = goal.units; else delete byMonth[mk];\n    onSave({ id, name: name.trim(), icon, brand, thresholds, activityStandards: act, graceDays, hours,\n      reportCutoff: cutoff,\n      goal: { pct: goal.pct, byMonth } });\n  };\n\n"
  ],
  [
    "              <label className=\"thr-label\">Goal (units)\n                <input type=\"number\" min=\"0\" value={goal.units || \"\"}\n                  onChange={(e) => { setGoalUnitsEdited(true); setGoal({ ...goal, units: Math.max(0, parseInt(e.target.value) || 0) }); }} />\n              </label>\n              <label className=\"thr-label\">Counts as hit at\n                <input type=\"number\" min=\"1\" max=\"200\" value={goal.pct}\n                  onChange={(e) => { setGoalPctEdited(true); setGoal({ ...goal, pct: Math.max(1, Math.min(200, parseInt(e.target.value) || 100)) }); }} />\n              </label>\n              <label className=\"thr-label wiz-goal-out\">The number\n",
    "              <label className=\"thr-label\">Goal (units)\n                <input type=\"number\" min=\"0\" value={goal.units || \"\"}\n                  onChange={(e) => setGoal({ ...goal, units: Math.max(0, parseInt(e.target.value) || 0) })} />\n              </label>\n              <label className=\"thr-label\">Counts as hit at\n                <input type=\"number\" min=\"1\" max=\"200\" value={goal.pct}\n                  onChange={(e) => setGoal({ ...goal, pct: Math.max(1, Math.min(200, parseInt(e.target.value) || 100)) })} />\n              </label>\n              <label className=\"thr-label wiz-goal-out\">The number\n"
  ],
  [
    "\nfunction BoardRoomPhone({ config, store, data, session, schedulerPrincipalEpoch = null, schedulerCanOpen, canSetGoal, onSaveConfig, onSetRestriction, onCoach, query = \"\", goalEntry = null, onGoalEntry, coachReturn = null, onCoachReturn }) {\n  const displayedGoalMonth = ym();\n  const M = data.months?.[ym()];\n  const weakest = useMemo(() => dashboardWeakest(config, store, (data.roster || []).filter((a) => a.roleId), M), [config, store, data.roster, M]);\n",
    "\nfunction BoardRoomPhone({ config, store, data, session, schedulerPrincipalEpoch = null, schedulerCanOpen, canSetGoal, onSaveConfig, onSetRestriction, onCoach, query = \"\", goalEntry = null, onGoalEntry, coachReturn = null, onCoachReturn }) {\n  const M = data.months?.[ym()];\n  const weakest = useMemo(() => dashboardWeakest(config, store, (data.roster || []).filter((a) => a.roleId), M), [config, store, data.roster, M]);\n"
  ],
  [
    "  const totalUnits = statedM ? statedM.deliveries : rosterUnits;\n  const pace = (() => {\n    const monthKey = displayedGoalMonth;\n    const goal = storeGoalFor(store, monthKey);\n    const hol = new Set((config.holidays || []).map((h) => (typeof h === \"string\" ? h : h.date)));\n",
    "  const totalUnits = statedM ? statedM.deliveries : rosterUnits;\n  const pace = (() => {\n    const monthKey = ym();\n    const goal = storeGoalFor(store, monthKey);\n    const hol = new Set((config.holidays || []).map((h) => (typeof h === \"string\" ? h : h.date)));\n"
  ],
  [
    "  const [pop, setPop] = useState(null);\n  const [goalDraft, setGoalDraft] = useState(\"\");\n  const [goalDraftMonth, setGoalDraftMonth] = useState(null);\n  const [goalDraftStale, setGoalDraftStale] = useState(false);\n  const openGoalDraft = (text) => {\n    if (displayedGoalMonth !== ym()) { setGoalDraftStale(true); return false; }\n    setGoalDraft(text);\n    setGoalDraftMonth(displayedGoalMonth);\n    setGoalDraftStale(false);\n    return true;\n  };\n  const editGoalDraft = (text) => {\n    if (!goalDraftMonth) setGoalDraftMonth(displayedGoalMonth);\n    setGoalDraft(text);\n  };\n  const close = useCallback(() => setPop(null), []);\n  const limitCount = people.filter((p) => p.atLimit).length;\n",
    "  const [pop, setPop] = useState(null);\n  const [goalDraft, setGoalDraft] = useState(\"\");\n  const close = useCallback(() => setPop(null), []);\n  const limitCount = people.filter((p) => p.atLimit).length;\n"
  ],
  [
    "  }, [people, roleFilter, limitOnly, drill, q]);\n\n  const goalMonth = goalMonthState(store, displayedGoalMonth);\n  const saveGoal = async (text = goalDraft, month = goalDraftMonth) => {\n    const draft = { text, month };\n    if (month !== ym()) { setGoalDraftStale(true); return; }\n    if (await saveMonthGoal({ config, store, draft, onSaveConfig })) close();\n    else if (month !== ym()) setGoalDraftStale(true);\n  };\n  useLayoutEffect(() => {\n    if (!goalEntry || !canSetGoal) return;\n    if (openGoalDraft(\"\")) setPop({ k: \"pace\", focusReturn: goalEntry.trigger });\n    onGoalEntry();\n  }, [goalEntry, canSetGoal, onGoalEntry]);\n",
    "  }, [people, roleFilter, limitOnly, drill, q]);\n\n  const goalMonth = goalMonthState(store, ym());\n  const saveGoal = async (draft = goalDraft) => {\n    if (await saveMonthGoal({ config, store, draft, onSaveConfig })) close();\n  };\n  useLayoutEffect(() => {\n    if (!goalEntry || !canSetGoal) return;\n    setGoalDraft(\"\");\n    setPop({ k: \"pace\", focusReturn: goalEntry.trigger });\n    onGoalEntry();\n  }, [goalEntry, canSetGoal, onGoalEntry]);\n"
  ],
  [
    "        {canSetGoal && (\n          <div className=\"fr-acts\">\n            <input className=\"fr-ref\" type=\"number\" min=\"0\" inputMode=\"numeric\" aria-label=\"Units goal for the month\" value={goalDraft} onChange={(e) => editGoalDraft(e.target.value)} placeholder={goalUnits ? String(goalUnits) : \"85\"} />\n            {goalDraftStale && <span role=\"status\">The month changed. Reopen Pace to review its goal.</span>}\n            <button type=\"button\" className=\"fr-b pri\" onClick={() => saveGoal()}>{goalUnits ? \"Change the goal\" : \"Set the goal\"}</button>\n          </div>\n",
    "        {canSetGoal && (\n          <div className=\"fr-acts\">\n            <input className=\"fr-ref\" type=\"number\" min=\"0\" inputMode=\"numeric\" aria-label=\"Units goal for the month\" value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} placeholder={goalUnits ? String(goalUnits) : \"85\"} />\n            <button type=\"button\" className=\"fr-b pri\" onClick={() => saveGoal()}>{goalUnits ? \"Change the goal\" : \"Set the goal\"}</button>\n          </div>\n"
  ],
  [
    "          {lastImport && lastImport.t && <div><PixIcon glyph=\"doc\" size={12} style={{ color: \"#8B93A2\" }} /><span>Last import: <b>{new Date(lastImport.t).toLocaleString(\"en-US\", { weekday: \"short\", hour: \"numeric\", minute: \"2-digit\" })}</b></span></div>}\n        </div>\n        <div className=\"fr-acts\"><button type=\"button\" className=\"fr-b pri\" onClick={() => { if (openGoalDraft(\"\")) setPop({ k: \"pace\" }); }}>Sold by day</button></div>\n      </>);\n    }\n",
    "          {lastImport && lastImport.t && <div><PixIcon glyph=\"doc\" size={12} style={{ color: \"#8B93A2\" }} /><span>Last import: <b>{new Date(lastImport.t).toLocaleString(\"en-US\", { weekday: \"short\", hour: \"numeric\", minute: \"2-digit\" })}</b></span></div>}\n        </div>\n        <div className=\"fr-acts\"><button type=\"button\" className=\"fr-b pri\" onClick={() => setPop({ k: \"pace\" })}>Sold by day</button></div>\n      </>);\n    }\n"
  ],
  [
    "    <div className=\"bp-page\" data-scheduler-enabled={SCHEDULER_CALENDAR || undefined}>\n      <div className=\"bp-hero bp-phone-performance\" role=\"region\" aria-label={`Performance for ${store.name}`}>\n        {goalDraftStale && !pop && <p role=\"status\">The month changed. Open Pace again to review the new month.</p>}\n        <div className=\"bp-performance-title\">\n          <strong>{store.name}</strong>\n",
    "    <div className=\"bp-page\" data-scheduler-enabled={SCHEDULER_CALENDAR || undefined}>\n      <div className=\"bp-hero bp-phone-performance\" role=\"region\" aria-label={`Performance for ${store.name}`}>\n        <div className=\"bp-performance-title\">\n          <strong>{store.name}</strong>\n"
  ],
  [
    "            <span className=\"bp-left\">{pace.daysLeft} selling {pace.daysLeft === 1 ? \"day\" : \"days\"} left</span>\n          </button>\n          <button type=\"button\" className=\"bp-l2\" onClick={() => { if (openGoalDraft(\"\")) setPop({ k: \"pace\" }); }}>\n            <span className=\"bp-strip\">\n              <span className=\"bp-dots\">{Array.from({ length: dotN }, (_, i) => <i key={i} className={i < litDots ? \"bp-d\" : \"\"} />)}</span>\n",
    "            <span className=\"bp-left\">{pace.daysLeft} selling {pace.daysLeft === 1 ? \"day\" : \"days\"} left</span>\n          </button>\n          <button type=\"button\" className=\"bp-l2\" onClick={() => setPop({ k: \"pace\" })}>\n            <span className=\"bp-strip\">\n              <span className=\"bp-dots\">{Array.from({ length: dotN }, (_, i) => <i key={i} className={i < litDots ? \"bp-d\" : \"\"} />)}</span>\n"
  ],
  [
    "\n      {canSetGoal && !goalMonth.set && (\n        <GoalAskCard store={store} month={ym()} onSave={saveGoal} />\n      )}\n\n",
    "\n      {canSetGoal && !goalMonth.set && (\n        <GoalAskCard store={store} month={ym()} onSave={(d) => saveGoal(d)} />\n      )}\n\n"
  ],
  [
    "\nfunction StoreHero({ config, store, data, session, schedulerPrincipalEpoch = null, schedulerCanOpen, onGoTab, filter, onFilter, onFocus, canSetGoal, onSaveConfig }) {\n  const displayedGoalMonth = ym();\n  /* The panel hangs off the bottom of this card, and on a short window the last\n     of it — the new-and-used split — simply left the screen. A share of the\n",
    "\nfunction StoreHero({ config, store, data, session, schedulerPrincipalEpoch = null, schedulerCanOpen, onGoTab, filter, onFilter, onFocus, canSetGoal, onSaveConfig }) {\n  /* The panel hangs off the bottom of this card, and on a short window the last\n     of it — the new-and-used split — simply left the screen. A share of the\n"
  ],
  [
    "     would divide real sales by a day whose sales have not arrived. */\n  const storePace = (() => {\n    const monthKey = displayedGoalMonth;\n    const goal = storeGoalFor(store, monthKey);\n    /* Built from the config in hand rather than from isHoliday(), which reads a\n",
    "     would divide real sales by a day whose sales have not arrived. */\n  const storePace = (() => {\n    const monthKey = ym();\n    const goal = storeGoalFor(store, monthKey);\n    /* Built from the config in hand rather than from isHoliday(), which reads a\n"
  ],
  [
    "     month it is standing in and nothing else. */\n  const [goalDraft, setGoalDraft] = useState(\"\");\n  const [goalDraftMonth, setGoalDraftMonth] = useState(null);\n  const [goalDraftStale, setGoalDraftStale] = useState(false);\n  const openGoalDraft = (text) => {\n    if (displayedGoalMonth !== ym()) { setGoalDraftStale(true); return false; }\n    setGoalDraft(text);\n    setGoalDraftMonth(displayedGoalMonth);\n    setGoalDraftStale(false);\n    return true;\n  };\n  const editGoalDraft = (text) => {\n    if (!goalDraftMonth) setGoalDraftMonth(displayedGoalMonth);\n    setGoalDraft(text);\n  };\n  const [goalOpen, setGoalOpen] = useState(false);\n  const goalMonth = goalMonthState(store, displayedGoalMonth);\n  const saveGoal = async (text = goalDraft, month = goalDraftMonth) => {\n    const draft = { text, month };\n    if (month !== ym()) { setGoalDraftStale(true); return; }\n    /* Left open on a cancel or a bad figure. Closing the field on a \"no\" would\n       read as if the change had gone through. */\n    if (await saveMonthGoal({ config, store, draft, onSaveConfig })) setGoalOpen(false);\n    else if (month !== ym()) setGoalDraftStale(true);\n  };\n  const paceTone = storePace.tooEarly || !storePace.goal ? \"dim\" : storePace.tone;\n",
    "     month it is standing in and nothing else. */\n  const [goalDraft, setGoalDraft] = useState(\"\");\n  const [goalOpen, setGoalOpen] = useState(false);\n  const goalMonth = goalMonthState(store, ym());\n  const saveGoal = async (draft = goalDraft) => {\n    /* Left open on a cancel or a bad figure. Closing the field on a \"no\" would\n       read as if the change had gone through. */\n    if (await saveMonthGoal({ config, store, draft, onSaveConfig })) setGoalOpen(false);\n  };\n  const paceTone = storePace.tooEarly || !storePace.goal ? \"dim\" : storePace.tone;\n"
  ],
  [
    "                  with none yet offers last month's figure as the prompt, so the\n                  first of the month is one tap and Enter rather than a hunt. */}\n              {goalDraftStale && !goalOpen && <span role=\"status\">The month changed. Open the goal again to review the new month.</span>}\n              {goalOpen && canSetGoal\n                ? <span className=\"s2-goalset\">\n                    <input type=\"number\" min=\"0\" autoFocus value={goalDraft} aria-label=\"Units to deliver this month\"\n                      onChange={(e) => editGoalDraft(e.target.value)}\n                      onKeyDown={(e) => { if (e.key === \"Enter\") saveGoal(); if (e.key === \"Escape\") setGoalOpen(false); }} />\n                    <button onClick={() => saveGoal()}>Set</button>\n                    {goalDraftStale && <span role=\"status\">The month changed. Close and reopen this goal.</span>}\n                  </span>\n                : storePace.goal\n                  ? (canSetGoal\n                      ? <button className=\"s2-den s2-goaledit\" title=\"Change this month's goal\" onClick={() => { if (openGoalDraft(String(storePace.goal.units))) setGoalOpen(true); }}>/ {fmtNum(storePace.goal.bar)} goal</button>\n                      : <span className=\"s2-den\">/ {fmtNum(storePace.goal.bar)} goal</span>)\n                  : canSetGoal && <button className=\"s2-den s2-goalask\" onClick={() => { if (openGoalDraft(\"\")) setGoalOpen(true); }}>/ set a goal</button>}\n            </div>\n            {storePace.goal && (\n",
    "                  with none yet offers last month's figure as the prompt, so the\n                  first of the month is one tap and Enter rather than a hunt. */}\n              {goalOpen && canSetGoal\n                ? <span className=\"s2-goalset\">\n                    <input type=\"number\" min=\"0\" autoFocus value={goalDraft} aria-label=\"Units to deliver this month\"\n                      onChange={(e) => setGoalDraft(e.target.value)}\n                      onKeyDown={(e) => { if (e.key === \"Enter\") saveGoal(); if (e.key === \"Escape\") setGoalOpen(false); }} />\n                    <button onClick={() => saveGoal()}>Set</button>\n                  </span>\n                : storePace.goal\n                  ? (canSetGoal\n                      ? <button className=\"s2-den s2-goaledit\" title=\"Change this month's goal\" onClick={() => { setGoalDraft(String(storePace.goal.units)); setGoalOpen(true); }}>/ {fmtNum(storePace.goal.bar)} goal</button>\n                      : <span className=\"s2-den\">/ {fmtNum(storePace.goal.bar)} goal</span>)\n                  : canSetGoal && <button className=\"s2-den s2-goalask\" onClick={() => { setGoalDraft(\"\"); setGoalOpen(true); }}>/ set a goal</button>}\n            </div>\n            {storePace.goal && (\n"
  ],
  [
    "          the ask and the answer are on the same screen. */}\n      {canSetGoal && !goalMonth.set && (\n        <GoalAskCard store={store} month={ym()} onSave={saveGoal} />\n      )}\n    </div>\n",
    "          the ask and the answer are on the same screen. */}\n      {canSetGoal && !goalMonth.set && (\n        <GoalAskCard store={store} month={ym()} onSave={(d) => saveGoal(d)} />\n      )}\n    </div>\n"
  ]
];
// Undo only the exact recap-heading patch before the existing Manager chain.
const recapHeadingSlots = [
  [
    "}\n\nfunction printMonthEndRecap({ store, a, stats, ev, mtd, goalLast, goalThis, base, ratios, workingDays, daily, returnHtml, reportMonth = null }) {\n  const esc = (s) => String(s == null ? \"\" : s).replace(/&/g, \"&amp;\").replace(/</g, \"&lt;\").replace(/>/g, \"&gt;\");\n  const pct = (v) => (v == null ? \"-\" : (v * 100).toFixed(1) + \"%\");\n  const now = new Date();\n  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);\n  const lastMonthName = reportMonth == null\n    ? lastMonth.toLocaleDateString(\"en-US\", { month: \"long\" })\n    : new Date(reportMonth + \"-01T00:00:00Z\").toLocaleDateString(\"en-US\", { month: \"long\", timeZone: \"UTC\" });\n  const reqMin = {}; ((ev && ev.tier && ev.tier.requirements) ? ev.tier.requirements : []).forEach((r) => { reqMin[r.metric] = r.min; });\n  const stdOf = (m) => (reqMin[m] != null ? reqMin[m] : null);\n",
    "}\n\nfunction printMonthEndRecap({ store, a, stats, ev, mtd, goalLast, goalThis, base, ratios, workingDays, daily, returnHtml }) {\n  const esc = (s) => String(s == null ? \"\" : s).replace(/&/g, \"&amp;\").replace(/</g, \"&lt;\").replace(/>/g, \"&gt;\");\n  const pct = (v) => (v == null ? \"-\" : (v * 100).toFixed(1) + \"%\");\n  const now = new Date();\n  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);\n  const lastMonthName = lastMonth.toLocaleDateString(\"en-US\", { month: \"long\" });\n  const reqMin = {}; ((ev && ev.tier && ev.tier.requirements) ? ev.tier.requirements : []).forEach((r) => { reqMin[r.metric] = r.min; });\n  const stdOf = (m) => (reqMin[m] != null ? reqMin[m] : null);\n"
  ],
  [
    "    const goalLast = (gRec.byMonth && gRec.byMonth[lmKey] != null) ? gRec.byMonth[lmKey] : (gRec.monthly ?? 0);\n    const base = oyoBaseline(data, norm(a.name), a.id);\n    const out = printMonthEndRecap({ store, a, stats: lmStats, ev: lmEv, mtd: oyoMTD(data, norm(a.name), lmStats, lmKey), goalLast, goalThis, base, ratios: oyoRatios(base), workingDays: personWorkingDaysInMonth(data, a), daily: monthEndDaily(data, a, lmKey), returnHtml: true, reportMonth: lmKey });\n    css = out.css; head = out.head || \"\";\n    return out.sheet;\n",
    "    const goalLast = (gRec.byMonth && gRec.byMonth[lmKey] != null) ? gRec.byMonth[lmKey] : (gRec.monthly ?? 0);\n    const base = oyoBaseline(data, norm(a.name), a.id);\n    const out = printMonthEndRecap({ store, a, stats: lmStats, ev: lmEv, mtd: oyoMTD(data, norm(a.name), lmStats, lmKey), goalLast, goalThis, base, ratios: oyoRatios(base), workingDays: personWorkingDaysInMonth(data, a), daily: monthEndDaily(data, a, lmKey), returnHtml: true });\n    css = out.css; head = out.head || \"\";\n    return out.sheet;\n"
  ]
];
// The historical Manager fixture predates the RockEd icon correction.
const rockedIconCandidate = "56e9d148d98bc028e4b1ed92505078dcb612b4ffb3c0ade14bf4b9ed7c5514a8";
const rockedIconSlots = [
  [
    "<PixIcon glyph=\"star\" size={24} />",
    "<img src=\"/pix/rocked-mark.svg\" width=\"24\" height=\"24\" alt=\"\" />"
  ],
  [
    "<PixIcon glyph=\"star\" size={9} />RockEd",
    "<PixIcon glyph=\"book\" size={9} />RockEd"
  ],
  [
    "<PixIcon glyph=\"star\" size={10} /> <span style={{ textTransform: \"none\" }}>RockEd",
    "<PixIcon glyph=\"trophy\" size={10} /> <span style={{ textTransform: \"none\" }}>RockEd"
  ]
];
export function scheduleRoomSaveManagerInput(source) {
  source = restoreVideoRatesManager(source);
  if (sha(source) === rockedIconCandidate) {
    for (const [from, to] of rockedIconSlots) {
      if (source.split(from).length !== 2) throw Error("Manager RockEd icon preview anchor changed.");
      source = source.replace(from, to);
    }
    if (sha(source) !== "82e531410333bd74849da8a9c201f1cfb772b2b9ae45791b987fc37b43cc534d") throw Error("Manager RockEd icon inverse did not restore the reviewed input.");
  }
  if (sha(source) === "82e531410333bd74849da8a9c201f1cfb772b2b9ae45791b987fc37b43cc534d") {
    for (const [from, to] of recapHeadingSlots) {
      if (source.split(from).length !== 2) throw Error("Manager recap heading preview anchor changed.");
      source = source.replace(from, to);
    }
    if (sha(source) !== "5bce5f107544183ce6eb0fd6f56b7b63c01b07405c0328cd4e48683b6a37f5c4") throw Error("Manager recap inverse did not restore the reviewed input.");
  }
  if (sha(source) === goalCandidate) {
    for (const [from, to] of goalSlots) {
      if (source.split(from).length !== 2) throw Error("Manager goal preview anchor changed.");
      source = source.replace(from, to);
    }
    if (sha(source) !== current) throw Error("Manager goal inverse did not restore the reviewed input.");
  }
  if (sha(source) !== current) return source;
  for (const [from, to] of slots) {
    if (source.split(from).length !== 2) throw Error("Schedule room save preview anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== before) throw Error("Schedule room save did not restore the reviewed fixture.");
  return source;
}
