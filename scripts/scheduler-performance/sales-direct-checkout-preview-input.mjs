import { salesExitMotionPreviewInput } from "./sales-exit-motion-preview-input.mjs";
// Restore the last reviewed checkout fixture before its existing inverse.
import { createHash } from "node:crypto";
const sha = source => createHash("sha256").update(source).digest("hex");
const slots = [
  [
    "}\n\nfunction SalesDeparturePending() {\n  const status = useRef(null);\n  useEffect(() => { status.current?.focus({ preventScroll: true }); }, []);\n  return <Overlay><div ref={status} tabIndex={-1} className=\"sales-departure-done sales-departure-pending\" role=\"status\"\n    onPointerDown={e => e.stopPropagation()}\n    onKeyDown={e => { if (e.key === \"Tab\") { e.preventDefault(); e.stopPropagation(); } }}>\n    <PixIcon glyph=\"door\" size={44} aria-hidden=\"true\" />\n    <strong>Leaving Live Floor…</strong>\n  </div></Overlay>;\n}\n\nfunction SalesDepartureDone({ tone, forDay, badge, onDone }) {\n  useEffect(() => {\n",
    "}\n\nfunction SalesDepartureDone({ tone, forDay, badge, onDone }) {\n  useEffect(() => {\n"
  ],
  [
    "  const [leaveNotice, setLeaveNotice] = useState(\"\");\n  const leavingFloor = useRef(false);\n  const [floorExitPending, setFloorExitPending] = useState(false);\n  const clearLeftFloor = useCallback(() => setLeftFloor(null), []);\n  useEffect(() => { if (!active) setLeaveChoice(false); }, [active]);\n",
    "  const [leaveNotice, setLeaveNotice] = useState(\"\");\n  const leavingFloor = useRef(false);\n  const manualDayExit = useRef(false);\n  const clearLeftFloor = useCallback(() => setLeftFloor(null), []);\n  useEffect(() => { if (!active) setLeaveChoice(false); }, [active]);\n"
  ],
  [
    "  // The ticket: print, then file to the desk, then good night.\n  const startTicket = () => { if (!meId) return; buzz(10); setTicket(\"printing\"); };\n  const checkoutSnapshot = () => ({ calls: mine && mine.calls, video: mine && mine.video,\n    tasks: mine && mine.tasks, tasksPosted: mine && mine.tasksPosted, units: mine && mine.units,\n    rocked: mine && mine.rocked, points: pointsForDay(mine || {}, std).points, asOf: mineAt || null });\n  const fileCheckout = (cur, snap, at) => {\n    cur.checkouts = (cur.checkouts || []).filter(c => c.id !== meId);\n    cur.checkouts.push({ id: meId, who: meLabel || meFull, name: meFull || meLabel, t: at, ...snap });\n    return cur;\n  };\n  /* Left from the lock screen, out on the road, with no page open to print a\n     ticket or file the day's numbers. The desk got a stub at the time; this\n",
    "  // The ticket: print, then file to the desk, then good night.\n  const startTicket = () => { if (!meId) return; buzz(10); setTicket(\"printing\"); };\n  /* Left from the lock screen, out on the road, with no page open to print a\n     ticket or file the day's numbers. The desk got a stub at the time; this\n"
  ],
  [
    "      setTicket(\"sending\");\n      try {\n        const snap = checkoutSnapshot();\n        const saved = await mutateFloorRow(store, date, (cur) => cur ? fileCheckout(cur, snap, qNowIso()) : null);\n        setTicket(saved?.checkouts?.some(c => c.id === meId) ? \"sent\" : \"failed\");\n      } catch (e) { setTicket(\"failed\"); }\n",
    "      setTicket(\"sending\");\n      try {\n        const snap = { calls: mine && mine.calls, video: mine && mine.video, tasks: mine && mine.tasks,\n          tasksPosted: mine && mine.tasksPosted, units: mine && mine.units, rocked: mine && mine.rocked,\n          points: pointsForDay(mine || {}, std).points, asOf: mineAt || null };\n        const saved = await mutateFloorRow(store, date, (cur) => {\n          if (!cur) return null;\n          cur.checkouts = (cur.checkouts || []).filter((c) => c.id !== meId);\n          cur.checkouts.push({ id: meId, who: meLabel || meFull, name: meFull || meLabel, t: qNowIso(), ...snap });\n          return cur;\n        });\n        setTicket(saved?.checkouts?.some(c => c.id === meId) ? \"sent\" : \"failed\");\n      } catch (e) { setTicket(\"failed\"); }\n"
  ],
  [
    "    setLeaveChoice(false);\n    setLeaveNotice(\"\");\n    setFloorExitPending(true);\n    try {\n      const at = qNowIso();\n      const snap = forDay ? checkoutSnapshot() : null;\n      // The preview has no receipt step. Keep the tracker record and queue departure\n      // in the same version-checked room write so they cannot disagree.\n      const next = await mutateRow((cur) => {\n        const wasInLine = (cur?.line || []).some(x => x.id === meId);\n        const result = salesRoomExitRow(cur, meId, at, false);\n        return result && forDay && wasInLine ? fileCheckout(result, snap, at) : result;\n      });\n      if (forDay && !next?.checkouts?.some(c => c.id === meId && c.t === at)) throw new Error(\"Checkout could not be confirmed.\");\n      if (next) setRow(next);\n      remember(account || null);\n",
    "    setLeaveChoice(false);\n    setLeaveNotice(\"\");\n    try {\n      const next = await mutateRow((cur) => salesRoomExitRow(cur, meId, qNowIso(), false));\n      if (next) setRow(next);\n      remember(account || null);\n"
  ],
  [
    "      setLeaveNotice(\"Couldn’t confirm you left. Check your place before trying again.\");\n      refetch(true);\n    } finally { leavingFloor.current = false; setFloorExitPending(false); }\n  }\n  const askFloorExit = () => { buzz(10); setLeaveNotice(\"\"); setLeaveChoice(true); };\n  const chooseFloorExit = (forDay) => { finishFloorExit(forDay); };\n\n  /* ---- leaving the lot ----\n",
    "      setLeaveNotice(\"Couldn’t confirm you left. Check your place before trying again.\");\n      refetch(true);\n    } finally { leavingFloor.current = false; }\n  }\n  const askFloorExit = () => { buzz(10); setLeaveNotice(\"\"); setLeaveChoice(true); };\n  const chooseFloorExit = (forDay) => {\n    setLeaveChoice(false);\n    if (!forDay) { finishFloorExit(false); return; }\n    manualDayExit.current = true;\n    startTicket();\n  };\n\n  /* ---- leaving the lot ----\n"
  ],
  [
    "  const inShell = (eff === \"done\" && !!me) || eff === \"home\";\n  const checkoutOpen = active && eff === \"done\" && !!me && !!ticket;\n  const departureOwnsScreen = active && (leaveChoice || checkoutOpen || floorExitPending || !!leftFloor);\n  const [textSize, setTextSize] = useState(textSizeOf);\n  useEffect(() => { applyTextSize(textSize); }, [textSize]);\n",
    "  const inShell = (eff === \"done\" && !!me) || eff === \"home\";\n  const checkoutOpen = active && eff === \"done\" && !!me && !!ticket;\n  const departureOwnsScreen = active && (leaveChoice || checkoutOpen || !!leftFloor);\n  const [textSize, setTextSize] = useState(textSizeOf);\n  useEffect(() => { applyTextSize(textSize); }, [textSize]);\n"
  ],
  [
    "    const nudgedMins = me.nudgedAt ? qMinsSince(me.nudgedAt) : null;\n    const nudgeOn = nudgedMins != null && nudgedMins < 10;\n    up = isNext && !tookIt && !checkoutOpen && !floorExitPending && !leftFloor;\n    content = (\n      <div className={\"sf-live mcf\" + (st !== \"waiting\" ? \" sf-off\" : \"\")}>\n",
    "    const nudgedMins = me.nudgedAt ? qMinsSince(me.nudgedAt) : null;\n    const nudgeOn = nudgedMins != null && nudgedMins < 10;\n    up = isNext && !tookIt && !checkoutOpen && !leftFloor;\n    content = (\n      <div className={\"sf-live mcf\" + (st !== \"waiting\" ? \" sf-off\" : \"\")}>\n"
  ],
  [
    "      {corner && (\n        <div className={\"sf-pane sf-pane-home\" + (at === 0 ? \" on\" : \"\") + (inShell && lightMode ? \" mc-light\" : \"\")}\n          inert={at === 0 && !checkoutOpen && !floorExitPending ? undefined : \"\"} ref={setHomeHost}>\n          <div className=\"sf-scroll\"><div className=\"q-stage\">{corner}</div></div>\n        </div>\n      )}\n      <div className={\"sf-pane sf-pane-floor\" + (at === 1 ? \" on\" : \"\") + (inShell ? \" mc-floor\" : \"\")}\n        inert={at === 1 && !checkoutOpen && !floorExitPending ? undefined : \"\"}>\n        <div className=\"sf-scroll\"><div className=\"q-stage\" key={eff + (eff === \"done\" && me ? \":\" + me.status : \"\")}>{content}</div></div>\n      </div>\n",
    "      {corner && (\n        <div className={\"sf-pane sf-pane-home\" + (at === 0 ? \" on\" : \"\") + (inShell && lightMode ? \" mc-light\" : \"\")}\n          inert={at === 0 && !checkoutOpen ? undefined : \"\"} ref={setHomeHost}>\n          <div className=\"sf-scroll\"><div className=\"q-stage\">{corner}</div></div>\n        </div>\n      )}\n      <div className={\"sf-pane sf-pane-floor\" + (at === 1 ? \" on\" : \"\") + (inShell ? \" mc-floor\" : \"\")}\n        inert={at === 1 && !checkoutOpen ? undefined : \"\"}>\n        <div className=\"sf-scroll\"><div className=\"q-stage\" key={eff + (eff === \"done\" && me ? \":\" + me.status : \"\")}>{content}</div></div>\n      </div>\n"
  ],
  [
    "        onConfirm={() => { setFloorPause(null); setFlag(confirmingPause); }} />}\n      {active && me && leaveChoice && !ticket && <SalesDepartureChoice tone=\"floor\" onClose={() => setLeaveChoice(false)} onChoose={chooseFloorExit} />}\n      {active && floorExitPending && <SalesDeparturePending />}\n      {active && leftFloor && <SalesDepartureDone tone=\"floor\" forDay={leftFloor.forDay} badge={leftFloor.badge} onDone={clearLeftFloor} />}\n      {active && leaveNotice && <div className=\"sales-departure-notice\" role=\"alert\">{leaveNotice}</div>}\n",
    "        onConfirm={() => { setFloorPause(null); setFlag(confirmingPause); }} />}\n      {active && me && leaveChoice && !ticket && <SalesDepartureChoice tone=\"floor\" onClose={() => setLeaveChoice(false)} onChoose={chooseFloorExit} />}\n      {active && leftFloor && <SalesDepartureDone tone=\"floor\" forDay={leftFloor.forDay} badge={leftFloor.badge} onDone={clearLeftFloor} />}\n      {active && leaveNotice && <div className=\"sales-departure-notice\" role=\"alert\">{leaveNotice}</div>}\n"
  ],
  [
    "      )}\n      {checkoutOpen && (\n        <SalesCheckoutSurface phase={ticket} onCancel={() => setTicket(null)}>\n          <div className=\"mc-tkwrap\">\n          <div className=\"mc-slot\" />\n",
    "      )}\n      {checkoutOpen && (\n        <SalesCheckoutSurface phase={ticket} onCancel={() => { manualDayExit.current = false; setTicket(null); }}>\n          <div className=\"mc-tkwrap\">\n          <div className=\"mc-slot\" />\n"
  ],
  [
    "              {ticket === \"sent\" ? <>ON THE DAILY TRACKER <PixIcon glyph=\"check\" size={10} /></>\n                : ticket === \"failed\" ? \"TICKET DIDN’T SAVE\"\n                : ticket === \"sending\" ? \"SENDING TO THE DESK\" : null}\n            </div>\n            <button type=\"button\" className=\"mc-tk-go\" disabled={ticket !== \"sent\" && ticket !== \"failed\"}\n              onClick={() => { buzz(\"taken\"); setTicket(null); leave(); }}>Good night</button>\n          </div>\n          </div>\n",
    "              {ticket === \"sent\" ? <>ON THE DAILY TRACKER <PixIcon glyph=\"check\" size={10} /></>\n                : ticket === \"failed\" ? \"TICKET DIDN’T SAVE\"\n                : ticket === \"leaving\" ? \"LEAVING LIVE FLOOR\"\n                : ticket === \"sending\" ? \"SENDING TO THE DESK\" : null}\n            </div>\n            <button type=\"button\" className=\"mc-tk-go\" disabled={ticket !== \"sent\" && ticket !== \"failed\"}\n              onClick={async () => {\n                if (leavingFloor.current) return;\n                buzz(\"taken\");\n                const manual = manualDayExit.current;\n                manualDayExit.current = false;\n                if (manual) { setTicket(\"leaving\"); await finishFloorExit(true); }\n                else leave();\n                setTicket(null);\n              }}>Good night</button>\n          </div>\n          </div>\n"
  ],
  [
    ".sales-departure-done{ position:fixed; z-index:181; inset:0; display:grid; place-content:center; justify-items:center; gap:12px; padding:28px; overflow:auto; text-align:center; background:#101713; color:#F0E8CF; animation:salesRoomConfirmIn .22s var(--ease,ease-out) both; }\n.sales-departure-done.phone{ background:#111a23; color:#AACDE8; }\n.sales-departure-pending{ animation:none; outline:none; }\n.sales-departure-done span{ font:750 1rem var(--font-ui,system-ui); }\n.sales-departure-done strong{ font:800 clamp(1.4rem,8vw,2.6rem) var(--font-display,system-ui); }\n",
    ".sales-departure-done{ position:fixed; z-index:181; inset:0; display:grid; place-content:center; justify-items:center; gap:12px; padding:28px; overflow:auto; text-align:center; background:#101713; color:#F0E8CF; animation:salesRoomConfirmIn .22s var(--ease,ease-out) both; }\n.sales-departure-done.phone{ background:#111a23; color:#AACDE8; }\n.sales-departure-done span{ font:750 1rem var(--font-ui,system-ui); }\n.sales-departure-done strong{ font:800 clamp(1.4rem,8vw,2.6rem) var(--font-display,system-ui); }\n"
  ]
];
export function salesDirectCheckoutPreviewInput(source) {
  source = salesExitMotionPreviewInput(source);
  if (sha(source) !== "6a3efdddd00bb646da517f228dd0048f0c0a8c210dd9f9d9b9a52a18aa264137") return source;
  for (const [from, to] of slots) {
    if (source.split(from).length !== 2) throw new Error("Sales direct checkout anchor changed.");
    source = source.replace(from, () => to);
  }
  if (sha(source) !== "712d518c956f0df7a50297f8aa4fb1f56f4d09d3f324675e4a7b0ddba908dc51") throw new Error("Sales direct checkout fixture bytes changed.");
  return source;
}
