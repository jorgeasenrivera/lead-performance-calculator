import {createHash} from "node:crypto";
import { salesTimedWeekPreviewInput } from "./sales-timed-week-preview-input.mjs";
const sha=source=>createHash("sha256").update(source).digest("hex");

// The historical Scheduler preview is a frozen build. The salesperson's published day off
// (SCHEDULER-PHONE-OWN-READ, on #570) is left out of it, so the preview keeps the reviewed
// bytes: only these two exact hunks come out, and the result must be the reviewed file.
const SLOTS=[["  /* My own published schedule for this store and month (SCHEDULER-PHONE-OWN-READ). Only a\n     build with the Scheduler on asks, and only for an account. It is read again whenever the\n     app comes back to the front, so a schedule republished in the same month shows up then.\n     The draft never comes this way, and anything the published month can't answer leaves the\n     board's days off above in charge. The helper loads only when it is needed. */\n  const [ownSnap, setOwnSnap] = useState(null);   // { at, lib, snap }; at is the store, account and month it answers\n  const [ownLate, setOwnLate] = useState(null);   // the store, account and month whose first read is taking too long\n  const ownMonth = date.slice(0, 7);\n  const ownAt = store + \"|\" + account + \"|\" + ownMonth;\n  const ownOn = import.meta.env.VITE_SCHEDULER_CALENDAR === \"1\" && !!account;\n  useEffect(() => {\n    if (!ownOn) return undefined;\n    let dead = false, lib = null;\n    /* A first read that takes longer than this stops holding the card back, so a stalled\n       request still shows the board's day off, and a published answer that comes later\n       replaces it. A quicker answer is used before the card ever shows. */\n    const late = setTimeout(() => { if (!dead) setOwnLate(ownAt); }, 1500);\n    const read = async () => {\n      let got = null;\n      try {\n        lib = lib || await import(\"./scheduler-own-day.mjs\");\n        got = await lib.readOwnMonth({ storeId: store, accountId: account, month: ownMonth,\n          request: lib.ownMonthRequest({ getToken: async () => (await getTokens())?.access_token }) });\n      } catch (e) {}\n      if (dead) return;\n      setOwnSnap((cur) => {\n        const prev = cur && cur.at === ownAt ? cur : null;\n        if (!lib || !got) return prev || { at: ownAt, lib, snap: null };\n        return { at: ownAt, lib, snap: lib.keepOwnSnapshot(prev && prev.snap, got, lib.ownReadKey({ storeId: store, accountId: account, month: ownMonth })) };\n      });\n    };\n    read();\n    const onShow = () => { if (!document.hidden) read(); };\n    document.addEventListener(\"visibilitychange\", onShow);\n    return () => { dead = true; clearTimeout(late); document.removeEventListener(\"visibilitychange\", onShow); };\n  }, [ownOn, ownAt]);   // eslint-disable-line\n",""],["  /* The board's days off, with my published schedule over them where it has an answer. A store\n     closure counts as off here, but it only shows the day-off card where the board already did.\n     Until the first read answers, the card waits a moment, so a quick answer never shows it and\n     then takes it away. A read slower than that lets the board's card show meanwhile. */\n  const boardOff = (boardExtra.off[norm(meFull)] || boardExtra.off[norm(meLabel)] || []);\n  const own = ownSnap && ownSnap.at === ownAt && ownSnap.lib ? ownSnap : null;\n  const ownArgs = { snapshot: own && own.snap, storeId: store, accountId: account, legacyOff: boardOff };\n  const myOff = own ? own.lib.ownDaysOff({ ...ownArgs, month: ownMonth }) : boardOff;\n  const offToday = own ? own.lib.offTodayFor({ ...ownArgs, date })\n    : ownOn && !(ownSnap && ownSnap.at === ownAt) && ownLate !== ownAt ? false : boardOff.includes(date);\n","  const myOff = (boardExtra.off[norm(meFull)] || boardExtra.off[norm(meLabel)] || []);\n  const offToday = myOff.includes(date);\n"]];
// The month popup's days off (on #570, after the review) come out the same way: the board's map
// with my published days on my entry, at its one line and its two MyCorner call sites.
const POPUP=[["  /* Home's calendar and its month popup take days off from the board's map by name, so my\n     entry carries the published days too. Without this the card said Day off today while\n     the popup still drew today as a working day. */\n  const offForMe = own ? { ...boardExtra.off, [norm(meFull)]: myOff, [norm(meLabel)]: myOff } : boardExtra.off;\n",""],[" me={null} meId={meId} meFull={meFull} meLabel={meLabel}\n        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n        goals={boardExtra.goals} off={offForMe}"," me={null} meId={meId} meFull={meFull} meLabel={meLabel}\n        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n        goals={boardExtra.goals} off={boardExtra.off}"],[" me={me} meId={meId} meFull={meFull} meLabel={meLabel}\n        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n        goals={boardExtra.goals} off={offForMe}"," me={me} meId={meId} meFull={meFull} meLabel={meLabel}\n        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n        goals={boardExtra.goals} off={boardExtra.off}"]];
// The same hunks on top of main through the Sales parity work on main: taking them out must
// leave main's own file exactly, which main's Sales Home rail, Coach and Targets inputs then reverse in turn.
const ON_MAIN="d275db0f2478019151c89c913566cef57fcbff65fb3eb614bef807dbf442ade9";
const MAIN="828fbf14712d9b5de0fc0c06daa428bc3c47443d54bc47d1837aa9905ba480dc";
// The calendar-only change is excluded from the same historical preview, without
// changing any reviewed output or allowing other source changes to pass.
const CALENDAR_ONLY="42b1c7878bd72dd6110ed65b2682fed0642cdaacde870967f5db0f373b96baf2";
const RESTORE_CALENDAR_ONLY=[["goals, off, scheduleOff, days, offToday","goals, off, days, offToday",1],["  // Published shifts can change the calendar without changing report grades or pace.\n  const calendarOff = new Set(scheduleOff ?? offMine);\n","  const calendarOff = new Set(offMine);\n",1],["  const activityNow","  /* Home's calendar and its month popup take days off from the board's map by name, so my\n     entry carries the published days too. Without this the card said Day off today while\n     the popup still drew today as a working day. */\n  const offForMe = own ? { ...boardExtra.off, [norm(meFull)]: myOff, [norm(meLabel)]: myOff } : boardExtra.off;\n  const activityNow",1],["if (boardOff.includes(d.day)) continue;","if (myOff.includes(d.day)) continue;",1],["off={boardExtra.off} scheduleOff={myOff} days={days}","off={offForMe} days={days}",2]];
export function phoneOwnReadCoreInput(source) {
  source = salesTimedWeekPreviewInput(source);
  if (sha(source) === CALENDAR_ONLY) {
    for (const [from,to,count] of RESTORE_CALENDAR_ONLY) {
      if (source.split(from).length !== count+1) throw Error("Phone calendar-only preview anchor changed.");
      source=source.split(from).join(to);
    }
    if (sha(source) !== ON_MAIN) throw Error("Phone calendar-only change did not restore the reviewed draft.");
  }
  if (sha(source) === ON_MAIN) {
    for (const [from, to] of [...POPUP, ...SLOTS]) {
      if (source.split(from).length !== 2) throw Error("Phone own-read preview anchor changed.");
      source = source.split(from).join(to);
    }
    if (sha(source) !== MAIN) throw Error("Phone own-read did not restore main's source.");
    return source;
  }
  if (sha(source) === "a09ba76171b2393d97e6ecfb02d2d8b82e6971d72d77b24c0718dee02f361d77") {
    for (const [from, to] of POPUP) {
      if (source.split(from).length !== 2) throw Error("Phone popup preview anchor changed.");
      source = source.split(from).join(to);
    }
  }
  if (sha(source) !== "24532a2179fd7ec85237b9a610e3d49186a080baee7e469450df743b73e53699") return source;
  for (const [from, to] of SLOTS) {
    if (source.split(from).length !== 2) throw Error("Phone own-read preview anchor changed.");
    source = source.split(from).join(to);
  }
  if (sha(source) !== "dd259701750e88fff88367712ac4f8edec02a4c0dd8b4c9aecb02302ff653bea") throw Error("Phone own-read did not restore the reviewed source.");
  return source;
}
