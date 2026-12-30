import { createHash } from "node:crypto";

// Restore Week, then Rooms, before the existing Home inverse.
const stages = [
  // Restore the exact source before scoping existing Sales milestone awards.
  [
    "5a4e038d9425a9e21fb0023981d13e5f48d85684434df99845923f28053fb564",
    "8f9efd78a1bc10395bfabf3919e4c3d9355412a751705422f41f353dc7491c57",
    [
      [
        12281,
        12282,
        [
          "        setBoardExtra({ goals: b.goals || {}, off: b.off || {} });\n"
        ]
      ],
      [
        12471,
        12483,
        []
      ],
      [
        12484,
        12485,
        [
          "    if (myUnits == null || !meId) return;\n"
        ]
      ],
      [
        12487,
        12488,
        [
          "      const k = `lpcf:mile:${store}:${date.slice(0, 7)}:${meId}`;\n"
        ]
      ],
      [
        12490,
        12498,
        [
          "      for (let m = 5; m <= Math.max(5, Math.floor(myUnits)); m += 5) marks.push(m);\n",
          "      if (myGoal) marks.push(myGoal);\n",
          "      const hit = marks.filter((m) => m > seen && myUnits >= m).sort((a2, b2) => b2 - a2)[0];\n",
          "      if (hit) { setMile(hit); localStorage.setItem(k, String(hit)); buzz([20, 40, 20, 40, 60]); }\n",
          "      else if (!localStorage.getItem(k)) localStorage.setItem(k, String(Math.floor(myUnits / 5) * 5));\n"
        ]
      ],
      [
        12499,
        12500,
        [
          "  }, [myUnits, myGoal, meId]);   // eslint-disable-line\n"
        ]
      ],
      [
        13779,
        13781,
        [
          "      {inShell && mile != null && !departureOwnsScreen && (\n",
          "        <CornerMilestone key={mile} mile={mile} goalMade={mile === myGoal} units={myUnits}\n"
        ]
      ]
    ]
  ],
  // Restore the exact source before the reviewed Phone presentation and desk guard.
  [
    "8f9efd78a1bc10395bfabf3919e4c3d9355412a751705422f41f353dc7491c57",
    "ae1fd24b8b393315d48a7c4220d2b175cc2f58a0674fe670ec3aa6a2d8a613df",
    [
      [
        9622,
        9624,
        [
          "  const roomKey = [meId, st, kind, mine?.n, mine?.at].join(\"|\");\n"
        ]
      ],
      [
        9630,
        9638,
        [
          "    if (k === \"leave\") onRelease(\"out\");\n",
          "    else if (mine && k === \"lunch\") onRelease(\"lunch\", () => onFlag(\"lunch\"));\n"
        ]
      ],
      [
        9650,
        9653,
        []
      ],
      [
        9655,
        9656,
        [
          "        <PhoneRoomClock label={mine ? \"Since joining\" : \"On the line\"} start={Date.parse(me.joinedAt)} now={now} primary={!mine} />\n"
        ]
      ],
      [
        9911,
        9914,
        []
      ],
      [
        10158,
        10159,
        [
          "  function setFlag(status) {\n"
        ]
      ],
      [
        10162,
        10163,
        []
      ],
      [
        10165,
        10171,
        [
          "      const p = (cur.line || []).find((x) => x.id === meId);\n"
        ]
      ],
      [
        10175,
        10176,
        [
          "          cur.history.push({ t: qNowIso(), action: \"back\", from, id: meId, who: p.label, by: \"self\" });\n"
        ]
      ],
      [
        10179,
        10180,
        [
          "          cur.history.push({ t: qNowIso(), action: status, id: meId, who: p.label, by: \"self\" });\n"
        ]
      ],
      [
        10181,
        10182,
        [
          "        p.status = status; p.statusAt = qNowIso();\n"
        ]
      ],
      [
        10189,
        10190,
        [
          "  function releaseSeat(why = \"out\", then = null) {\n"
        ]
      ],
      [
        10191,
        10192,
        []
      ],
      [
        10193,
        10212,
        [
          "      const r = releasePerson(cur || {}, meId, qNowIso(), why);\n",
          "      return r.changed ? r.row : null;\n"
        ]
      ],
      [
        10376,
        10394,
        []
      ],
      [
        10413,
        10415,
        [
          "          onLunch={() => setFlag(\"lunch\")} onAway={() => setFlag(\"away\")} onReturn={() => setFlag(\"waiting\")}\n",
          "          onAcknowledge={isNext && !tookIt ? () => { buzz(\"taken\"); setTookIt(true); setFlag(\"customer\"); } : undefined}\n"
        ]
      ],
      [
        10417,
        10418,
        []
      ]
    ]
  ],
  // Restore the exact source before retiring authenticated room curtains.
  [
    "ae1fd24b8b393315d48a7c4220d2b175cc2f58a0674fe670ec3aa6a2d8a613df",
    "63179fa636346cbf21155784d7d713a9212038f742b7128f05273a8b8273c101",
    [
      [
        9890,
        9890,
        [
          "  /* The shell's bar at the foot waits for this: the first time the curtain\n",
          "     lets go, the room is there. */\n",
          "  useEffect(() => { if (!held && onReady) onReady(); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps\n"
        ]
      ],
      [
        10045,
        10046,
        [
          "  // which screen should be visible right now (drives the curtain wipe)\n"
        ]
      ],
      [
        10051,
        10052,
        [
          "  else if (step === \"done\" && me) screen = \"done\";\n"
        ]
      ],
      [
        10064,
        10066,
        []
      ],
      [
        10068,
        10070,
        []
      ],
      [
        10093,
        10094,
        [
          "  }, [liveKey, shownKey, screen]);\n"
        ]
      ],
      [
        10218,
        10220,
        [
          "  // content is chosen by `shown`, which lags `screen` and swaps behind the curtain\n",
          "  const eff = (shown === \"done\" && !me) ? (account ? \"home\" : \"name\") : shown;\n"
        ]
      ],
      [
        10452,
        10454,
        [
          "      <div className=\"q-stage\" key={eff + (eff === \"done\" && me ? \":\" + me.status : \"\")}>{content}</div>\n",
          "      <SageCurtain wiping={wiping} hold={held} />\n"
        ]
      ],
      [
        12114,
        12114,
        [
          "  /* The shell's bar at the foot waits for this: the first time the curtain\n",
          "     lets go, the room is there. */\n",
          "  useEffect(() => { if (!held && onReady) onReady(); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps\n"
        ]
      ],
      [
        12596,
        12597,
        [
          "  else if (step === \"done\" && me) screen = \"done\";\n"
        ]
      ],
      [
        12608,
        12610,
        []
      ],
      [
        12612,
        12614,
        []
      ],
      [
        12637,
        12638,
        [
          "  }, [liveKey, shownKey, screen]);\n"
        ]
      ],
      [
        13084,
        13085,
        [
          "  const eff = (shown === \"done\" && !me) ? (account ? \"home\" : \"name\") : shown;\n"
        ]
      ],
      [
        13415,
        13416,
        [
          "  /* You're up: the view goes to the floor on the wipe and is held there\n"
        ]
      ],
      [
        13582,
        13583,
        [
          "        <div className=\"sf-scroll\"><div className=\"q-stage\" key={eff + (eff === \"done\" && me ? \":\" + floorScene : \"\")}>{content}</div></div>\n"
        ]
      ],
      [
        13738,
        13739,
        [
          "      <SageCurtain wiping={wiping} hold={held} />\n"
        ]
      ]
    ]
  ],
  // Restore the exact source before the Home month foreground retry.
  [
    "63179fa636346cbf21155784d7d713a9212038f742b7128f05273a8b8273c101",
    "58f82fa20926d60d48c896792cb15ff095e4faa98e26d3903a85835a77e62d47",
    [
      [
        12213,
        12220,
        [
          "    loadShared(`lpc:board:${store}:v1`, null)\n",
          "      .then((b) => {\n"
        ]
      ],
      [
        12221,
        12225,
        [
          "        setHomeMonthSnapshot(salesHomeMonthSnapshot(b, store, homeBusinessMonth, account));\n"
        ]
      ],
      [
        12229,
        12244,
        [
          "      })\n",
          "      .catch(() => {});\n",
          "    return () => { dead = true; };\n"
        ]
      ]
    ]
  ],
  // Restore the exact source before the Floor status timestamp correction.
  [
    "58f82fa20926d60d48c896792cb15ff095e4faa98e26d3903a85835a77e62d47",
    "52a29d8f57864ec2fc176404550eaacbddf53fedce82a397fce4c467c09907d0",
    [
      [
        12819,
        12820,
        []
      ],
      [
        12828,
        12829,
        [
          "          cur.history.push({ t: qNowIso(), action: \"back\", from, id: meId, who: p.label, by: \"self\" });\n"
        ]
      ],
      [
        12832,
        12833,
        [
          "          cur.history.push({ t: qNowIso(), action: status, id: meId, who: p.label, by: \"self\" });\n"
        ]
      ],
      [
        12834,
        12835,
        [
          "        p.status = status; p.statusAt = qNowIso();\n"
        ]
      ]
    ]
  ],
  // Undo the Settings and report correction before the Room and Home stages.
  [
    "52a29d8f57864ec2fc176404550eaacbddf53fedce82a397fce4c467c09907d0",
    "36cf1ef2dc6215904c53e116b6a566a620c5fbde39c53674afa3c8caaf5cc28d",
    [
      [
        13,
        14,
        []
      ],
      [
        4722,
        4749,
        [
          "function AccountSheet({ name, onClose, onDeleted, desk = false }) {\n"
        ]
      ],
      [
        4772,
        4773,
        [
          "    <Overlay><div className={\"mc-ov acct-ov\" + (desk ? \" acct-desk\" : \"\")} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>\n"
        ]
      ],
      [
        4776,
        4778,
        []
      ],
      [
        5412,
        5413,
        [
          "function HelpPanel({ config, who, store, context, figures, onClose, dark = false }) {\n"
        ]
      ],
      [
        5414,
        5415,
        [
          "  const [tab, setTab] = useState(\"contact\");\n"
        ]
      ],
      [
        5473,
        5475,
        [
          "    <div className=\"help-back\" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>\n",
          "      <div className={\"help-sheet\" + (dark ? \" mc-tone\" : \"\")} role=\"dialog\" aria-label=\"Help\">\n"
        ]
      ],
      [
        5485,
        5486,
        []
      ],
      [
        9707,
        9708,
        [
          "  salesMotion, setHelpPanel, inNative, appLink, isIOS, setAppOpen, onSignOut, setAcctOpen, me, startTicket\n"
        ]
      ],
      [
        9709,
        9724,
        [
          "  return <Overlay><div className=\"mc-ov mc-sales-paper\" onClick={(e) => { if (e.target === e.currentTarget && !badgeEditorAccount) setHelpOpen(false); }}>\n"
        ]
      ],
      [
        9798,
        9799,
        [
          "        <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setHelpPanel(true); }}>\n"
        ]
      ],
      [
        9801,
        9802,
        [
          "        <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setHelpPanel(true); }}>\n"
        ]
      ],
      [
        9805,
        9806,
        [
          "          <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); if (appLink) window.open(appLink, \"_blank\", \"noopener\"); else setAppOpen(true); }}>\n"
        ]
      ],
      [
        9812,
        9813,
        [
          "        <div className=\"mc-card mc-you-card\"><button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setAcctOpen(true); }}>\n"
        ]
      ],
      [
        9819,
        9820,
        [
          "        {me && startTicket && <button type=\"button\" className=\"mc-set-row mc-set-out\" onClick={() => { setHelpOpen(false); startTicket(); }}>\n"
        ]
      ],
      [
        9821,
        9823,
        [
          "          <span>Leave the floor<span className=\"hint\">Done for the day</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>}\n",
          "        {onSignOut && <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); onSignOut(); }}>\n"
        ]
      ],
      [
        9827,
        9837,
        [
          "  </div></Overlay>;\n"
        ]
      ],
      [
        10455,
        10456,
        [
          "      {active && phoneSettings && <AssociateSettings\n"
        ]
      ],
      [
        10468,
        10469,
        [
          "      {active && acctOpen && <AccountSheet name={meFull || meLabel} onClose={() => setAcctOpen(false)}\n"
        ]
      ],
      [
        10471,
        10473,
        [
          "        context={`Phone Line, ${store}, ${date}`} dark onClose={() => setSettingsHelp(false)} />}\n",
          "      {active && settingsApp && <Overlay><div className=\"mc-ov\"><div className=\"mc-sheet\" role=\"dialog\" aria-label=\"Get the Sage app\">\n"
        ]
      ],
      [
        10475,
        10476,
        []
      ],
      [
        11317,
        11321,
        [
          "  const W = 280, H = 96, P = 4;\n"
        ]
      ],
      [
        11322,
        11327,
        [
          "  const top = Math.max(guide ?? 0, ...vals) * 1.12 || 1;\n",
          "  const x = (i) => P + (i / (pts.length - 1)) * (W - P * 2);\n",
          "  const y = (v) => H - P - (v / top) * (H - P * 2);\n"
        ]
      ],
      [
        11334,
        11336,
        [
          "      <svg viewBox={`0 0 ${W} ${H}`} className=\"mc-cline-svg\" aria-hidden=\"true\">\n"
        ]
      ],
      [
        11346,
        11353,
        [
          "        {guide !== null && <line x1={P} x2={W - P} y1={goalY ?? y(guide)} y2={goalY ?? y(guide)} className=\"mc-cline-thr\" />}\n"
        ]
      ],
      [
        11363,
        11367,
        []
      ],
      [
        11368,
        11369,
        [
          "        <b style={{ color: col }}>{Math.round(last * 10) / 10}%</b>\n"
        ]
      ],
      [
        11373,
        11374,
        [
          "          {pts.length} day{pts.length === 1 ? \"\" : \"s\"}\n"
        ]
      ],
      [
        11574,
        11575,
        [
          "    { label: \"Tasks\", got: a.tasks || 0, need: needTasks, met: needTasks > 0 ? mcMet(a.tasks, needTasks) : (a.tasks || 0) > 0 },\n"
        ]
      ],
      [
        11881,
        11882,
        [
          "                : r2.goal ? <span className=\"mc-video-sr\">{r2.status}</span> : <>\n"
        ]
      ],
      [
        12055,
        12056,
        [
          "                    <header><h3>{selectedClosing.label}</h3><span>Last 30 days</span></header>\n"
        ]
      ],
      [
        12059,
        12060,
        [
          "                      <strong>{selectedClosing.pct == null ? \"·\" : `${selectedClosing.pct}%`}</strong>\n"
        ]
      ],
      [
        12061,
        12062,
        []
      ],
      [
        12441,
        12455,
        []
      ],
      [
        13638,
        13640,
        [
          "              <span className=\"mc-tk-dm\"><LedNumber value={myUnits != null ? myUnits : 0} color=\"#2A2418\" cell={7} gap={3} dim=\"transparent\" /></span>\n",
          "              <span className=\"mc-tk-r\">{myGoal != null && <>GOAL {myGoal}<br /></>}TODAY {mine && mine.units ? mine.units : 0}</span>\n"
        ]
      ],
      [
        13641,
        13642,
        [
          "            {[[\"CALLS\", `${(mine && mine.calls) || 0} / ${std.minCalls || 0}`, (mine && mine.calls || 0) >= (std.minCalls || 0)],\n",
          "              [\"VIDEOS\", `${(mine && mine.video) || 0} / ${std.minVideos || 0}`, (mine && mine.video || 0) >= (std.minVideos || 0)],\n",
          "              [\"TASKS\", mine && mine.tasksPosted ? `${mine.tasks || 0} / ${mine.tasksPosted}` : String((mine && mine.tasks) || 0), mine && mine.tasksPosted ? (mine.tasks || 0) >= mine.tasksPosted : true],\n",
          "              [\"ROCKED\", mine && mine.rocked === true ? \"YES\" : mine && mine.rocked === false ? \"NO\" : \"\\u00b7\", mine && mine.rocked === true]].map(([l, v, ok]) => (\n"
        ]
      ],
      [
        13645,
        13646,
        [
          "              <span className=\"mc-stamp\">{daysClean > 0 ? `${daysClean} DAY${daysClean === 1 ? \"\" : \"S\"} CLEAN` : `${pointsForDay(mine || {}, std).points} PTS TODAY`}</span>\n"
        ]
      ],
      [
        13663,
        13665,
        [
          "              <span className=\"mc-tk-dm\"><LedNumber value={myUnits != null ? myUnits : 0} color=\"#2A2418\" cell={7} gap={3} dim=\"transparent\" /></span>\n",
          "              <span className=\"mc-tk-r\">{myGoal != null && <>GOAL {myGoal}<br /></>}TODAY {mine && mine.units ? mine.units : 0}</span>\n"
        ]
      ],
      [
        13666,
        13667,
        [
          "            {[[\"CALLS\", `${(mine && mine.calls) || 0} / ${std.minCalls || 0}`, (mine && mine.calls || 0) >= (std.minCalls || 0)],\n",
          "              [\"VIDEOS\", `${(mine && mine.video) || 0} / ${std.minVideos || 0}`, (mine && mine.video || 0) >= (std.minVideos || 0)],\n",
          "              [\"TASKS\", mine && mine.tasksPosted ? `${mine.tasks || 0} / ${mine.tasksPosted}` : String((mine && mine.tasks) || 0), mine && mine.tasksPosted ? (mine.tasks || 0) >= mine.tasksPosted : true],\n",
          "              [\"ROCKED\", mine && mine.rocked === true ? \"YES\" : mine && mine.rocked === false ? \"NO\" : \"\\u00b7\", mine && mine.rocked === true]].map(([l, v, ok]) => (\n"
        ]
      ],
      [
        13670,
        13671,
        [
          "              <span className=\"mc-stamp\">{daysClean > 0 ? `${daysClean} DAY${daysClean === 1 ? \"\" : \"S\"} CLEAN` : `${pointsForDay(mine || {}, std).points} PTS TODAY`}</span>\n"
        ]
      ],
      [
        13691,
        13693,
        [
          "        <Overlay><div className=\"mc-ov\" onClick={(e) => { if (e.target === e.currentTarget) setAppOpen(false); }}>\n",
          "          <div className=\"mc-sheet\">\n"
        ]
      ],
      [
        13695,
        13696,
        []
      ],
      [
        13703,
        13704,
        [
          "      {inShell && helpOpen && <AssociateSettings {...{\n"
        ]
      ],
      [
        13706,
        13707,
        [
          "        salesMotion, setHelpPanel, inNative, appLink, isIOS, setAppOpen, onSignOut, setAcctOpen, me, startTicket\n"
        ]
      ],
      [
        13711,
        13713,
        [
          "      {acctOpen && <AccountSheet name={meFull || meLabel} onClose={() => setAcctOpen(false)} onDeleted={() => { setAcctOpen(false); onSignOut(); }} />}\n",
          "      {helpPanel && <HelpPanel config={cfg} who={meLabel || meFull} store={store} context={`My Corner, ${store}, ${date}`} dark\n"
        ]
      ]
    ]
  ],
  // Undo the new Room presentation before restoring the updated Home source.
  [
    "36cf1ef2dc6215904c53e116b6a566a620c5fbde39c53674afa3c8caaf5cc28d",
    "ee2573fb9da01aebfc44af2dea9199c8f0b549b65949c9c296a7248a1ba7bce1",
    [
      [
        0,
        1,
        []
      ],
      [
        10860,
        10861,
        [
          "          <button key={t.n} type=\"button\" data-n={t.n}\n"
        ]
      ],
      [
        10888,
        10889,
        [
          "function AssistBlock({ meId, meName, fence, plan, row, commit, active = true }) {\n"
        ]
      ],
      [
        10898,
        10899,
        []
      ],
      [
        10919,
        10921,
        [
          "    if (!open) return;\n"
        ]
      ],
      [
        10926,
        10928,
        []
      ],
      [
        10972,
        10974,
        [
          "  return (\n",
          "    <>\n",
          "      <div className=\"fba-row\">\n",
          "        <button type=\"button\" className=\"fba-btn fly\" onClick={() => sheetFor(\"fly\")}>\n",
          "          <PixIcon glyph=\"bolt\" size={22} /><b>FlyBy</b>\n",
          "        </button>\n",
          "        <button type=\"button\" className=\"fba-btn to\" onClick={() => sheetFor(\"to\")}>\n",
          "          <PixIcon glyph=\"swap\" size={22} /><b>T.O.</b>\n",
          "        </button>\n",
          "      </div>\n",
          "      {open && (\n",
          "        <Overlay>\n",
          "        <div className=\"fba-sheetwrap\" onClick={() => setOpen(null)}>\n",
          "          <div className=\"fba-sheet ask\" data-assist-kind={open} onClick={(e) => e.stopPropagation()}>\n",
          "            <div className=\"fba-cap\">{open === \"to\" ? \"T.O. · where are you?\" : \"FlyBy · where are you?\"}</div>\n",
          "            <PlanMap plan={plan} cls=\"mini\"\n"
        ]
      ],
      [
        10975,
        10976,
        [
          "              onTap={(t) => setWhere(t.n)} />\n"
        ]
      ],
      [
        10990,
        11001,
        [
          "          </div>\n"
        ]
      ],
      [
        11002,
        11004,
        [
          "        </Overlay>\n",
          "      )}\n",
          "    </>\n",
          "  );\n"
        ]
      ],
      [
        11007,
        11008,
        [
          "function SeatBlock({ store, meId, plan, row, commit }) {\n"
        ]
      ],
      [
        11010,
        11013,
        []
      ],
      [
        11015,
        11017,
        []
      ],
      [
        11020,
        11022,
        []
      ],
      [
        11030,
        11051,
        []
      ],
      [
        11126,
        11127,
        [
          "function McTrack({ line, meId, roster, showSelfName = false, selfInitials }) {\n"
        ]
      ],
      [
        11158,
        11161,
        []
      ],
      [
        12601,
        12602,
        [
          "  const pauseKey = [store, date, meId, me?.status].join(\"|\");\n"
        ]
      ],
      [
        12730,
        12731,
        [
          "  function setFlag(status) {\n"
        ]
      ],
      [
        12737,
        12738,
        []
      ],
      [
        13140,
        13152,
        []
      ],
      [
        13188,
        13188,
        [
          "        <SalesRoomToolbar tone=\"floor\" title=\"Live Floor\" icon={<PixIcon glyph=\"door\" size={20} />}\n",
          "          badge={<SalesOwnBadge initials={initialsOf(meFull || meLabel)} />}\n",
          "          onProfile={() => { buzz(8); setHelpOpen(true); }} />\n"
        ]
      ],
      [
        13189,
        13193,
        [
          "        <SalesLiveFloor status={st} title={st === \"lunch\" ? \"You're at lunch\" : st === \"away\" ? \"You're away\" : title}\n",
          "          joinedAt={me.joinedAt} guestAt={me.statusAt} active={active && tab === \"floor\"}\n"
        ]
      ],
      [
        13194,
        13195,
        [
          "            showSelfName selfInitials={initialsOf(meFull || meLabel)} />}\n"
        ]
      ],
      [
        13198,
        13199,
        [
          "          actions={<div className=\"sf-actions\">{floorControls}</div>} leave={floorLeave} safety={doorAside} />\n",
          "        <MyStationDay row={row} meId={meId} store={store} date={date} />\n"
        ]
      ],
      [
        13510,
        13530,
        [
          "      {eff === \"done\" && confirmingPause && <SalesRoomConfirm glyph=\"clock\"\n",
          "        title={confirmingPause === \"lunch\" ? \"Going to lunch?\" : \"Stepping away?\"}\n",
          "        action={confirmingPause === \"lunch\" ? \"Confirm lunch\" : \"Confirm away\"}\n",
          "        onClose={() => setFloorPause(null)}\n",
          "        onConfirm={() => { setFloorPause(null); setFlag(confirmingPause); }} />}\n"
        ]
      ],
      [
        19509,
        19510,
        [
          ".fba-chip.fba-receipt,.fba-sheet.ask[data-assist-kind]{\n"
        ]
      ],
      [
        19512,
        19513,
        [
          ".fba-chip.fba-receipt[data-assist-kind=to],.fba-sheet.ask[data-assist-kind=to]{\n"
        ]
      ],
      [
        19534,
        19536,
        [
          ".fba-sheet.ask[data-assist-kind] .fba-send > .fba-go{background:var(--fba-accent);color:var(--fba-ink);min-height:44px;}\n",
          ".fba-sheet.ask[data-assist-kind] .fba-send > .fba-go[data-spot-selected=\"true\"]{background:var(--fba-fill);color:#fbefd4;box-shadow:inset 0 0 0 1px var(--fba-border);}\n"
        ]
      ]
    ]
  ],
  // Restore the integrated Home before the room and calendar inverses.
  [
    "ee2573fb9da01aebfc44af2dea9199c8f0b549b65949c9c296a7248a1ba7bce1",
    "197e690cd10ed6ca6a1e330df35ef993798b03d2ad9c2189aafce68c6c4747b1",
    [
      [
        4,
        5,
        [
          "import { SalesNextUp } from \"./SalesNextUp.jsx\";\n"
        ]
      ],
      [
        11492,
        11493,
        [
          "    ? { scope: detailScope, month: homeMonth.month, newUnits: ms?.newUnits, usedUnits: ms?.usedUnits }\n"
        ]
      ],
      [
        11693,
        11730,
        [
          "      {homeMode === \"position\" ? (() => {\n",
          "        const mine = board?.all[board.meIdx];\n",
          "        const tied = mine ? board.all.filter(row => row !== mine && row.rank === mine.rank) : [];\n",
          "        const place = mine?.rank;\n",
          "        const lastTwo = place % 100;\n",
          "        const suffix = lastTwo >= 11 && lastTwo <= 13 ? \"th\" : ({1:\"st\",2:\"nd\",3:\"rd\"})[place % 10] || \"th\";\n",
          "        return <section className=\"sh-position\" aria-label={`${calendarMonthLabelForHome} position`}>\n",
          "          <span className=\"sh-position-eyebrow\">Your position</span>\n",
          "          <strong>{mine ? `${place}${suffix}` : \"·\"}</strong>\n",
          "          {tied.length > 0 && <p>Tied with {new Intl.ListFormat(\"en\").format(tied.map(row=>title(row.k)))}</p>}\n",
          "          {!mine && <p>No leaderboard position yet</p>}\n",
          "          {!!board?.all.length && <button type=\"button\" onClick={openBoard}>View leaderboard <span aria-hidden=\"true\">›</span></button>}\n",
          "        </section>;\n",
          "      })() : <div className={\"mc-hero sh-pace\" + (paceState ? \" mc-\" + paceState : \"\")}>\n",
          "        <div className=\"sh-pace-title\">\n",
          "          <b>{calendarMonthLabelForHome} Pace</b>\n",
          "          {units != null && <span><strong>{units}</strong>{goal != null ? ` of ${goal} goal` : \" sold\"}</span>}\n",
          "        </div>\n",
          "          <SalesPaceSelection scope={detailScope} businessDay={date} report={detailReport}\n",
          "            monthly={monthlyMix}\n",
          "            graph={{ viewBox: `-25 0 ${trail.W + 36} ${trail.H + 15}`, top: 0,\n",
          "              bottom: trail.bottom, width: trail.W, x: trail.x }}>\n",
          "            <div className=\"mc-trail\">\n",
          "              <svg viewBox={`-25 0 ${trail.W + 36} ${trail.H + 15}`} role=\"img\" aria-label={units == null ? \"No monthly total\" : `Monthly sales: ${units} sold${goal != null ? ` of ${goal}` : \"\"}${paceLabel ? `, ${paceLabel.toLowerCase()}` : \"\"}`}>\n",
          "                {units != null && <>\n",
          "                <defs>\n",
          "                  <linearGradient id=\"mcgN\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stopColor=\"#E4C98D\" stopOpacity=\".95\" /><stop offset=\"1\" stopColor=\"#E4C98D\" stopOpacity=\".35\" /></linearGradient>\n",
          "                  <linearGradient id=\"mcgU\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stopColor=\"#91C6EC\" stopOpacity=\".95\" /><stop offset=\"1\" stopColor=\"#91C6EC\" stopOpacity=\".3\" /></linearGradient>\n",
          "                </defs>\n",
          "                <g className=\"grid\">{Array.from({ length: 5 }, (_, i) => {\n",
          "                  const yTick = trail.y(i * trail.step);\n",
          "                  return <g key={i}><line x1=\"0\" y1={yTick} x2={trail.W} y2={yTick} /><text className=\"sh-axis\" x=\"-5\" y={yTick + 3} textAnchor=\"end\">{i * trail.step}</text></g>;\n",
          "                })}</g>\n",
          "                {trail.pacePath && <path className=\"pace\" d={trail.pacePath} />}\n",
          "                {trail.areaNew && <path className=\"area\" d={trail.areaNew} fill=\"url(#mcgN)\" />}\n",
          "                {trail.hasUsed && trail.areaUsed && <path className=\"area\" d={trail.areaUsed} fill=\"url(#mcgU)\" />}\n",
          "                {trail.path && <path className=\"edge\" d={trail.path} />}\n",
          "                <line className=\"todayline\" x1={trail.todayX} y1={trail.todayY} x2={trail.todayX} y2={trail.bottom} />\n",
          "                <circle className=\"todaydot\" cx={trail.todayX} cy={trail.todayY} r=\"3.5\" />\n",
          "                {trail.goalY != null && <path className=\"goalring\" d={`M${trail.W} ${trail.goalY - 4}l4 4 -4 4 -4 -4Z`} />}\n",
          "                {[1, 5, 10, 15, 20, daysInMonth > 29 ? 25 : 24, daysInMonth].map(d => <text key={d} className=\"sh-axis\" x={trail.x(d)} y={trail.bottom + 15} textAnchor=\"middle\">{d}</text>)}\n",
          "                <rect className=\"sh-current-bg\" rx=\"4\" width=\"39\" height=\"17\" x={Math.max(0, Math.min(trail.W - 39, trail.todayX + 6))} y={Math.max(0, trail.todayY - 21)} />\n",
          "                <text className=\"sh-current\" x={Math.max(0, Math.min(trail.W - 39, trail.todayX + 6)) + 19.5} y={Math.max(0, trail.todayY - 21) + 8.5}>{units}</text>\n",
          "                </>}\n",
          "              </svg>\n"
        ]
      ],
      [
        11731,
        11750,
        [
          "          </SalesPaceSelection>\n",
          "      </div>}\n"
        ]
      ],
      [
        11801,
        11805,
        [
          "        onClick={() => { buzz(8); setSheet(\"coaching\"); }}>Coaching <span aria-hidden=\"true\">›</span></button>\n"
        ]
      ]
    ]
  ],
  // Undo Phone Line and shared Settings before undoing the Floor presentation.
  [
    "197e690cd10ed6ca6a1e330df35ef993798b03d2ad9c2189aafce68c6c4747b1",
    "8abd3f78768e1913ac4f18d3a2f6a3a2a3ab9c4172c4582a29fe5139e097482b",
    [
      [
        1,
        2,
        []
      ],
      [
        9377,
        9379,
        [
          "          <span className=\"sales-phone-exit-face sales-phone-exit-face-front\"><PixIcon glyph=\"handset\" size={70} /></span>\n",
          "          <span className=\"sales-phone-exit-face sales-phone-exit-face-back\"><PixIcon glyph=\"handset\" size={70} /></span>\n"
        ]
      ],
      [
        9524,
        9531,
        [
          "function SfLineLive({ cfg, store, row, meId, me, onFlag, onRelease }) {\n"
        ]
      ],
      [
        9603,
        9621,
        []
      ],
      [
        9668,
        9669,
        [
          "      {confirming && <SalesRoomConfirm tone=\"phone\" glyph={confirming === \"leave\" ? \"handset\" : \"clock\"}\n",
          "        title={confirming === \"leave\" ? \"Leave this desk?\" : confirming === \"lunch\" ? \"Going to lunch?\" : \"Stepping away?\"}\n",
          "        action={confirming === \"leave\" ? \"Leave the desk\" : confirming === \"lunch\" ? \"Confirm lunch\" : \"Confirm away\"}\n",
          "        onClose={() => setRoomConfirm(null)}\n",
          "        onConfirm={() => { setRoomConfirm(null); pick(confirming); }} />}\n"
        ]
      ],
      [
        9671,
        9783,
        []
      ],
      [
        9788,
        9815,
        []
      ],
      [
        10041,
        10050,
        []
      ],
      [
        10177,
        10191,
        []
      ],
      [
        10216,
        10227,
        [
          "    content = (\n"
        ]
      ],
      [
        10228,
        10229,
        [
          "        {account && variant.kind === \"line\" && <SalesRoomToolbar tone=\"phone\" title=\"Phone Line\" icon={<PixIcon glyph=\"phone\" size={20} />} />}\n"
        ]
      ],
      [
        10284,
        10309,
        [
          "    content = roomOn ? (\n"
        ]
      ],
      [
        10321,
        10322,
        [
          "        {mark}\n"
        ]
      ],
      [
        10388,
        10392,
        []
      ],
      [
        10401,
        10428,
        []
      ],
      [
        12941,
        12947,
        []
      ],
      [
        13555,
        13560,
        [
          "      {inShell && helpOpen && (\n",
          "        <Overlay><div className=\"mc-ov mc-sales-paper\" onClick={(e) => { if (e.target === e.currentTarget && !badgeEditorAccount) setHelpOpen(false); }}>\n",
          "          <div className=\"mc-sheet mc-you\" role=\"dialog\" aria-label=\"Settings\">\n",
          "            <div className=\"mc-sheet-head\"><b>Settings</b>\n",
          "              <button type=\"button\" className=\"mc-x x-close\" onClick={() => setHelpOpen(false)} aria-label=\"Close\"><PixIcon glyph=\"close\" size={14} /></button></div>\n",
          "            <div className=\"mc-you-hero\">\n",
          "              {salesBadge ?\n",
          "                <span className=\"mc-set-av\"><SalesOwnBadge initials={initialsOf(meFull || meLabel)} /></span> :\n",
          "                <span className=\"mc-set-av\" style={{ background: `hsl(${(String(meFull || meLabel).split(\"\").reduce((h2, c2) => (h2 * 31 + c2.charCodeAt(0)) % 360, 0))} 62% 46%)` }}>{String(meLabel || meFull).trim().split(/\\s+/).map((w) => w[0]).join(\"\").toUpperCase().slice(0, 2)}</span>}\n",
          "              <span className=\"mc-you-who\"><b>{meFull || meLabel}</b><span className=\"hint\">{(row && row.storeName) || \"\"}{myGoal != null ? ` \\u00b7 goal ${myGoal}` : \"\"}</span></span>\n",
          "              <span className=\"mc-you-live\">{account ? \"LINKED\" : \"QR\"}</span>\n",
          "            </div>\n",
          "\n",
          "            {salesBadge && <>\n",
          "              <div className=\"mc-cap\">YOUR BADGE</div>\n",
          "              <div className=\"mc-card mc-you-card\">\n",
          "                <button ref={badgeEntry} type=\"button\" className=\"mc-set-row\" aria-haspopup=\"dialog\"\n",
          "                  onClick={() => setBadgeEditorAccount(salesBadge.accountId)}>\n",
          "                  <span className=\"ic\"><SalesOwnBadge initials={initialsOf(meFull || meLabel)} /></span>\n",
          "                  <span>Customize your badge</span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span>\n",
          "                </button>\n",
          "              </div>\n",
          "            </>}\n",
          "            <div className=\"mc-cap\">THIS PHONE</div>\n",
          "            <div className=\"mc-card mc-you-card\">\n",
          "              <div className=\"mc-set-row stack\">\n",
          "                <span className=\"ic\"><PixIcon glyph=\"search\" size={16} /></span>\n",
          "                <span>Text size</span>\n",
          "                <span className=\"mc-seg3 txt wide\" role=\"radiogroup\" aria-label=\"Text size\">\n",
          "                  {TEXT_SIZES.map(([k, l]) => (\n",
          "                    <button key={k} type=\"button\" role=\"radio\" aria-checked={textSize === k} aria-label={l} className={textSize === k ? \"on\" : \"\"}\n",
          "                      onClick={() => { try { localStorage.setItem(\"lpcf:pref:text\", k); } catch (e) {} setTextSize(k); buzz(8); }}>{l}</button>\n",
          "                  ))}\n",
          "                </span>\n",
          "              </div>\n",
          "              {(() => {\n",
          "                const rooms = roomListOf(cfg, store);\n",
          "                const choices = OPEN_TO.filter(([k]) => k === \"last\" || (k === \"line\" ? rooms.includes(\"line\") : rooms.includes(\"floor\")));\n",
          "                if (choices.length < 3) return null;\n",
          "                const cur = openToOf(store);\n",
          "                return (\n",
          "                  <div className=\"mc-set-row stack\">\n",
          "                    <span className=\"ic\"><PixIcon glyph=\"door\" size={16} /></span>\n",
          "                    <span>Opens to</span>\n",
          "                    <span className=\"mc-seg3 wide\" role=\"radiogroup\" aria-label=\"Opens to\">\n",
          "                      {choices.map(([k, l]) => (\n",
          "                        <button key={k} type=\"button\" role=\"radio\" aria-checked={cur === k} className={cur === k ? \"on\" : \"\"}\n",
          "                          onClick={() => { try { localStorage.setItem(`lpcf:pref:open:${store}`, k); } catch (e) {} buzz(8); prefTick((n) => n + 1); }}>{({ last: \"Last used\", home: \"Home\", floor: \"Live Floor\", line: \"Phone Line\" })[k] || l}</button>\n",
          "                      ))}\n",
          "                    </span>\n",
          "                  </div>\n",
          "                );\n",
          "              })()}\n",
          "            </div>\n",
          "            <div className=\"mc-cap\">ALERTS AND MOTION</div>\n",
          "            <div className=\"mc-card mc-you-card\">\n",
          "              {[[\"lpcf:pref:buzz\", \"tap\", \"Haptics\"],\n",
          "                [\"lpcf:pref:notif\", \"bolt\", \"Notifications\"],\n",
          "                [\"lpcf:pref:streak\", \"flame\", \"Streak warnings\"],\n",
          "                [\"lpcf:pref:mile\", \"trophy\", \"Milestone moments\"]].map(([k, g, l]) => (\n",
          "                <button type=\"button\" className=\"mc-set-row\" key={k} role=\"switch\" aria-checked={prefOn(k)} onClick={() => flipPref(k)}>\n",
          "                  <span className=\"ic\"><PixIcon glyph={g} size={16} /></span>\n",
          "                  <span>{l}</span>\n",
          "                  <span className={\"mc-sw\" + (prefOn(k) ? \" on\" : \"\")} aria-hidden=\"true\" />\n",
          "                </button>\n",
          "              ))}\n",
          "              {salesMotion?.available && <button type=\"button\" className=\"mc-set-row\" role=\"switch\"\n",
          "                aria-checked={salesMotion.enabled} onClick={salesMotion.toggle}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"tap\" size={16} /></span>\n",
          "                <span>Reduce Motion</span>\n",
          "                <span className={\"mc-sw\" + (salesMotion.enabled ? \" on\" : \"\")} aria-hidden=\"true\" />\n",
          "              </button>}\n",
          "            </div>\n",
          "\n",
          "            <div className=\"mc-cap\">HELP</div>\n",
          "            <div className=\"mc-card mc-you-card\">\n",
          "              <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setHelpPanel(true); }}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"doc\" size={16} /></span>\n",
          "                <span>Something looks wrong<span className=\"hint\">Send a number or a ticket back with a note</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>\n",
          "              <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setHelpPanel(true); }}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"user\" size={16} /></span>\n",
          "                <span>Message {((cfg && cfg.support && cfg.support.name) || \"Jorge\").split(\" \")[0]}</span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>\n",
          "              {!inNative && (\n",
          "                <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); if (appLink) window.open(appLink, \"_blank\", \"noopener\"); else setAppOpen(true); }}>\n",
          "                  <span className=\"ic\"><PixIcon glyph=\"phone\" size={16} /></span>\n",
          "                  <span>Get the Sage app<span className=\"hint\">{appLink ? (isIOS ? \"On the App Store\" : \"On Google Play\") : \"Coming to your phone\"}</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>\n",
          "              )}\n",
          "            </div>\n",
          "            {onSignOut && <>\n",
          "              <div className=\"mc-cap\">ACCOUNT</div>\n",
          "              <div className=\"mc-card mc-you-card\"><button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); setAcctOpen(true); }}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"home\" size={16} /></span>\n",
          "                <span>Your account<span className=\"hint\">{account ? \"Linked to your name on this floor\" : \"Signed in on this phone\"}</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button></div>\n",
          "            </>}\n",
          "\n",
          "            <div className=\"mc-cap\">ROOMS AND SIGN OUT</div>\n",
          "            <div className=\"mc-card mc-you-card\">\n",
          "              {me && <button type=\"button\" className=\"mc-set-row mc-set-out\" onClick={() => { setHelpOpen(false); startTicket(); }}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"door\" size={16} /></span>\n",
          "                <span>Leave the floor<span className=\"hint\">Done for the day</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>}\n",
          "              {onSignOut && <button type=\"button\" className=\"mc-set-row\" onClick={() => { setHelpOpen(false); onSignOut(); }}>\n",
          "                <span className=\"ic\"><PixIcon glyph=\"swap\" size={16} /></span>\n",
          "                <span>Sign out<span className=\"hint\">Somebody else's phone, or the wrong name</span></span><span className=\"on\"><PixIcon glyph=\"arrow\" size={11} /></span></button>}\n",
          "            </div>\n",
          "          </div>\n",
          "        </div></Overlay>\n",
          "      )}\n"
        ]
      ],
      [
        19132,
        19133,
        [
          ".sales-phone-exit-face-front .pix{animation:sales-phone-exit-align var(--exit-time) both}\n"
        ]
      ],
      [
        19134,
        19135,
        [
          ".sales-phone-exit-face-back .pix{color:#c1edff;transform:scaleY(-1)rotate(-46deg)}\n"
        ]
      ]
    ]
  ],
  // Undo the authenticated Live Floor presentation before the calendar stages.
  [
    "8abd3f78768e1913ac4f18d3a2f6a3a2a3ab9c4172c4582a29fe5139e097482b",
    "1560041dbba91eee3ceebe8340ccaec20fabe942a2bcdd6c61941b3c5334917c",
    [
      [
        0,
        1,
        []
      ],
      [
        7742,
        7743,
        [
          "function SfStatusSelect({ value, variant, flags, onPick, deferPause = false }) {\n"
        ]
      ],
      [
        7787,
        7788,
        [
          "          <SfIcon name={st} size={22} />\n"
        ]
      ],
      [
        10851,
        10852,
        [
          "function McTrack({ line, meId, roster, showSelfName = false }) {\n"
        ]
      ],
      [
        10883,
        10884,
        [
          "      {meIdx >= 0 && <span data-id={meId} className=\"mcf-you\" style={{ \"--p\": youL, transitionDelay: `${ahead.length * 40}ms` }}><SalesOwnBadge initials={labelOf(meId)} />{showSelfName && <small data-queue-name aria-hidden=\"true\">You</small>}</span>}\n"
        ]
      ],
      [
        12774,
        12774,
        [
          "    const who = String(meFull || meLabel || \"\").split(/\\s+/)[0];\n"
        ]
      ],
      [
        12775,
        12775,
        [
          "    const onCount = line.filter((p) => p.status === \"waiting\").length;\n"
        ]
      ],
      [
        12776,
        12777,
        [
          "      <div className=\"sf-live mcf sf-off mcf-home\">\n"
        ]
      ],
      [
        12780,
        12783,
        [
          "        <div className=\"mcf-top\">\n",
          "          <div className=\"mcf-cap\">{open ? (onCount ? `${onCount} ON THE FLOOR` : \"NOBODY ON YET\") : (opensAt ? `OPENS AT ${clockLabel(opensAt)}` : \"FLOOR NOT OPEN\")}</div>\n",
          "          {open && <McTrack line={line} meId={null} roster={(row && row.roster) || []} />}\n"
        ]
      ],
      [
        12787,
        12788,
        [
          "          <div className=\"mcf-title\">{open ? (who ? `Morning, ${who}` : \"Morning\") : \"The floor isn't open yet\"}</div>\n"
        ]
      ],
      [
        12789,
        12790,
        [
          "            ? (onCount ? \"Get on and take your place in the line.\" : \"You would be first.\")\n"
        ]
      ],
      [
        12800,
        12801,
        [
          "              {busy ? \"Checking\\u2026\" : \"Get me on\"}\n"
        ]
      ],
      [
        12806,
        12808,
        [
          "        </div>\n"
        ]
      ],
      [
        12843,
        12880,
        [
          "    content = (\n",
          "      <div className={\"sf-live mcf\" + (st !== \"waiting\" ? \" sf-off\" : \"\")}>\n",
          "        {account && st === \"customer\" && <SalesGuestRail>\n",
          "          <McTrack line={line} meId={null} roster={roster} />\n",
          "        </SalesGuestRail>}\n",
          "        {account && <SalesRoomToolbar tone=\"floor\" title=\"Live Floor\" icon={<PixIcon glyph=\"door\" size={20} />}\n"
        ]
      ],
      [
        12881,
        12895,
        [
          "          onProfile={() => { buzz(8); setHelpOpen(true); }} />}\n"
        ]
      ],
      [
        12918,
        12918,
        [
          "              {account ? <SalesGuestVisual badge={<SalesOwnBadge initials={initialsOf(meFull || meLabel)} />}\n",
          "                reduced={guestReduced}\n",
          "                cue={active && tab === \"floor\" && guestPresentation?.identity === guestClaimIdentity &&\n",
          "                  guestPresentation.at === me.statusAt ? guestPresentation : null} /> : <>\n"
        ]
      ],
      [
        12924,
        12925,
        [
          "              </>}\n"
        ]
      ],
      [
        12935,
        12936,
        [
          "        <div className=\"sf-actions\">\n",
          "          {canUndo && <button className=\"sf-leave\" onClick={() => { buzz(12); undoCheckin(); }} style={{ color: \"var(--led)\" }}>That is not my customer. Put me back in line.</button>}\n",
          "          {st === \"customer\" && (\n",
          "            <button type=\"button\" className=\"sf-go mcf-go mcf-left\" onClick={() => { buzz(\"taken\"); setFlag(\"waiting\"); }}>\n",
          "              <PixIcon glyph=\"door\" size={16} /><span>Guest left</span>\n",
          "            </button>\n",
          "          )}\n",
          "          {/* The segmented control the phone line uses. It was written to serve\n",
          "              this screen too — its own comment says the floor's track is three\n",
          "              wide rather than four — and was simply never wired in here. */}\n",
          "          {/* Here, Lunch and Away are for standing in line. With a guest, Here\n",
          "              is where you already are; they come back the moment the guest has\n",
          "              left. And FlyBy and T.O. ask a manager to come to a guest, so\n",
          "              they are drawn only while there is one. Jorge's decisions of 18\n",
          "              September, B1 and B4. */}\n",
          "          {st !== \"customer\" && (\n",
          "            <SfStatusSelect value={st} variant={FLOOR_SEG} flags={FLOOR_SELF_FLAGS} deferPause\n",
          "              onPick={(action) => action === \"waiting\" ? setFlag(action) : setFloorPause({ action, key: pauseKey })} />\n",
          "          )}\n",
          "          <SeatBlock store={store} meId={meId} plan={floorPlanOf(cfg, store)} row={row} commit={commit} />\n",
          "          {st === \"customer\" && (\n",
          "            <AssistBlock meId={meId} meName={meFull || meLabel}\n",
          "              fence={storeFence} plan={floorPlanOf(cfg, store)} row={row} commit={commit} active={active && (!account || tab === \"floor\")} />\n",
          "          )}\n",
          "          {(!up || account) && <div className=\"sf-links\">\n",
          "            <button type=\"button\" className=\"sf-link sf-link-quiet\" onClick={askFloorExit}>\n",
          "              <SfIcon name=\"door\" size={14} /><span>Leave the floor</span>\n",
          "            </button>\n",
          "          </div>}\n",
          "        </div>\n"
        ]
      ]
    ]
  ],
  // Undo view independence before restoring the reviewed Week-first overlay.
  [
    "1560041dbba91eee3ceebe8340ccaec20fabe942a2bcdd6c61941b3c5334917c",
    "39892a3752435839b1ad560f3ecf018d4cd7e220035897a285ee6cf95ddc97b8",
    [
      [
        11159,
        11160,
        [
          "  const openScheduleDay = (key) => { buzz(8); setPickDay(key); setScheduleView(scheduleAccount ? \"week\" : \"month\"); setSheet(\"sched\"); };\n"
        ]
      ],
      [
        11294,
        11295,
        [
          "    if (sheet !== \"sched\" || scheduleView !== \"month\" || !scheduleAccount || !monthGrid.current) return;\n"
        ]
      ],
      [
        11299,
        11300,
        [
          "  }, [sheet, scheduleView, scheduleAccount, calendarFocus]);\n"
        ]
      ],
      [
        11625,
        11626,
        [
          "            canWeek={!!scheduleAccount} monthGrid={monthGrid} browseMonth={browseCalendarMonth}\n"
        ]
      ]
    ]
  ],
  [
    "39892a3752435839b1ad560f3ecf018d4cd7e220035897a285ee6cf95ddc97b8",
    "55803810dff006be5048805f601eeb39a46d19606bdf84a512ae19d6a966f2d8",
    [
      [
        11159,
        11160,
        [
          "  const openScheduleDay = (key) => { buzz(8); setPickDay(key); setScheduleView(\"month\"); setSheet(\"sched\"); };\n"
        ]
      ]
    ]
  ],
  [
    "55803810dff006be5048805f601eeb39a46d19606bdf84a512ae19d6a966f2d8",
    "46dba0a0815e90e154f6833506494d9cd06eeab5a6cf4c7c986ad3540ac0719d",
    [
      [
        2,
        5,
        []
      ],
      [
        8440,
        8446,
        [
          "  const markOf = (r) => document.querySelector(`.ar-room[data-room=\"${r}\"] ` + (r === \"line\" ? \".sfc-you\" : \".mcf-you\"));\n"
        ]
      ],
      [
        9604,
        9608,
        [
          "                {cordUp && (\n"
        ]
      ],
      [
        9653,
        9654,
        []
      ],
      [
        10034,
        10035,
        []
      ],
      [
        10038,
        10042,
        []
      ],
      [
        10092,
        10093,
        []
      ],
      [
        10850,
        10851,
        [
          "function McTrack({ line, meId, roster }) {\n"
        ]
      ],
      [
        10882,
        10883,
        [
          "      {meIdx >= 0 && <span data-id={meId} className=\"mcf-you\" style={{ \"--p\": youL, transitionDelay: `${ahead.length * 40}ms` }}><SalesOwnBadge initials={labelOf(meId)} /></span>}\n"
        ]
      ],
      [
        12316,
        12317,
        []
      ],
      [
        12319,
        12320,
        []
      ],
      [
        12322,
        12323,
        []
      ],
      [
        12324,
        12326,
        []
      ],
      [
        12361,
        12382,
        []
      ],
      [
        12384,
        12385,
        [
          "    if (!scope || scope.key !== guestScopeKey || scope.pending || !active || tab !== \"floor\" ||\n"
        ]
      ],
      [
        12395,
        12396,
        []
      ],
      [
        12419,
        12423,
        [
          "        setGuestCue(operation);\n"
        ]
      ],
      [
        12727,
        12728,
        []
      ],
      [
        12778,
        12781,
        []
      ],
      [
        12784,
        12788,
        []
      ],
      [
        12840,
        12843,
        []
      ],
      [
        12845,
        12851,
        []
      ],
      [
        12867,
        12868,
        [
          "            <McTrack line={line} meId={meId} roster={(row && row.roster) || []} />\n"
        ]
      ],
      [
        12874,
        12885,
        [
          "              <div className=\"sfr-pair\" aria-hidden=\"true\">\n",
          "                <span className=\"sfr-person\"><SalesOwnBadge initials={sfInitials(meFull || meLabel)} /></span>\n",
          "                <i />\n",
          "                <span className=\"sfr-object\"><PixIcon glyph=\"user\" size={31} /></span>\n",
          "              </div>\n",
          "              <div className=\"mcf-title sfr-guest-title\" key={title}>{title}</div>\n"
        ]
      ],
      [
        12919,
        12920,
        [
          "          {!up && <div className=\"sf-links\">\n"
        ]
      ],
      [
        12926,
        12927,
        [
          "        {up && (\n"
        ]
      ],
      [
        12993,
        12994,
        [
          "  const holdWhy = up ? \"up\" : corner ? null : \"one\";\n"
        ]
      ],
      [
        12995,
        12996,
        [
          "  useEffect(() => { if (up && tab === \"corner\") setTab(\"floor\"); }, [up, tab]);   // eslint-disable-line\n"
        ]
      ],
      [
        13147,
        13148,
        [
          "    <div className={\"q-page f-page sf sf-floor sf-panes\" + (inShell ? \" mc-shell\" : \"\") + (inShell && tab !== \"corner\" ? \" mc-floor\" : \"\") + (up ? \" sf-held\" : \"\")} ref={pageRef}>\n"
        ]
      ],
      [
        13171,
        13189,
        [
          "      {active && tab === \"floor\" && up && guestReview === guestKey && <SalesRoomConfirm glyph=\"door\"\n",
          "        title=\"Take this guest?\" action=\"Take guest\" onClose={() => setGuestReview(null)} onConfirm={confirmGuest} />}\n",
          "      {active && tab === \"floor\" && guestCue && <Overlay>\n"
        ]
      ],
      [
        13191,
        13192,
        [
          "      {active && tab === \"floor\" && guestNotice && <div className=\"sales-departure-notice\" role=\"alert\">{guestNotice}</div>}\n"
        ]
      ]
    ]
  ]
];
const sha = source => createHash("sha256").update(source).digest("hex");

export function salesIntegratedPreviewInput(source) {
  if (sha(source) !== stages[0][0]) return source;
  for (const [expected, restored, changes] of stages) {
    if (sha(source) !== expected) throw Error("Integrated Sales inverse input drifted.");
    const lines = source.match(/[^\n]*\n|[^\n]+$/g) || [];
    for (const [start, end, previous] of [...changes].reverse()) lines.splice(start, end-start, ...previous);
    source = lines.join("");
    if (sha(source) !== restored) throw Error("Integrated Sales inverse failed.");
  }
  return source;
}
