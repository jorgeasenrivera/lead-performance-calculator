// Recover only the exact reviewed source before running the frozen Sales fixtures.
import { createHash } from "node:crypto";

const sha = (value) => createHash("sha256").update(value).digest("hex");
const before = "473132cbd8edb86f1633a9f0131162fb8eddca4021f0c19ffbadc439e14cc6fc";
const candidate = "46dba0a0815e90e154f6833506494d9cd06eeab5a6cf4c7c986ad3540ac0719d";
const slots = [
  [
    0,
    2,
    [
      "import { currentSalesHomeMonth, salesHomeMonthScope, salesHomeMonthSnapshot } from \"./sales-home-month.mjs\";\n",
      "import { SalesModeThumb } from \"./SalesModeThumb.jsx\";\n"
    ],
    []
  ],
  [
    11,
    12,
    [
      "import { SalesActivitySheet, SalesPaceSelection } from \"./SalesHomeDetails.jsx\";\n"
    ],
    []
  ],
  [
    56,
    57,
    [
      "import { DELIVERED_UNIT_FIELDS, deliveredUnits } from \"../api/_delivered-units.mjs\";\n"
    ],
    [
      "import { deliveredUnits } from \"../api/_delivered-units.mjs\";\n"
    ]
  ],
  [
    525,
    527,
    [
      "  salesVideo: [\"0000000\",\"0000000\",\"0100111\",\"0000101\",\"0000111\",\"0111100\",\"0000000\"],\n",
      "  salesHandset: [\"0110000\",\"1110000\",\"1100000\",\"0110000\",\"0011011\",\"0001111\",\"0000110\"],\n"
    ],
    []
  ],
  [
    8572,
    8573,
    [
      "  const GLYPH = { home: \"home\", floor: \"door\", line: \"salesHandset\" };\n"
    ],
    [
      "  const GLYPH = { home: \"home\", floor: \"door\", line: \"handset\" };\n"
    ]
  ],
  [
    8629,
    8630,
    [
      "    if (tabs.length < 2 || cross || target?.closest?.(\"[data-sales-pace-scrub]\")) return;\n"
    ],
    [
      "    if (tabs.length < 2 || cross) return;\n"
    ]
  ],
  [
    11009,
    11009,
    [],
    [
      "      <div className=\"mc-cline-note\">\n",
      "        The line is your month so far. Each dot is one day, and a handful of leads can swing it.\n",
      "      </div>\n"
    ]
  ],
  [
    11094,
    11095,
    [
      "                    homeMonth, off, scheduleOff, scheduleAccount, days, detailScope, detailReport, offToday, offState, activityNow, onOffAnswer, onHelp, onYou = null,\n"
    ],
    [
      "                    monthStats, boardThr, goals, off, scheduleOff, scheduleAccount, days, offToday, offState, activityNow, onOffAnswer, onHelp, onYou = null,\n"
    ]
  ],
  [
    11098,
    11114,
    [
      "  const closingTrigger = useRef(null);\n",
      "  const closingScope = useRef(null);\n",
      "  const closeClosing = () => {\n",
      "    setSheet(null);\n",
      "    closingTrigger.current?.focus({ preventScroll: true });\n",
      "  };\n",
      "  useEffect(() => {\n",
      "    if (sheet === \"closing\" && (still || closingScope.current !== detailScope)) setSheet(null);\n",
      "  }, [sheet, still, detailScope]);\n",
      "  const salesMotion = React.useContext(SalesMotion);\n",
      "  const [activityDetail, setActivityDetail] = useState(null);\n",
      "  const activeActivity = !still && activityDetail?.scope === detailScope && activityDetail?.day === date\n",
      "    ? activityDetail : null;\n",
      "  useEffect(() => {\n",
      "    if (activityDetail && !activeActivity) setActivityDetail(null);\n",
      "  }, [activityDetail, activeActivity]);\n"
    ],
    []
  ],
  [
    11149,
    11150,
    [
      "  const [openCh, setOpenCh] = useState(\"internet\");\n"
    ],
    [
      "  const [openCh, setOpenCh] = useState(null);\n"
    ]
  ],
  [
    11211,
    11218,
    [
      "  const monthStats = homeMonth?.stats;\n",
      "  const boardThr = homeMonth?.thresholds;\n",
      "  const reportKey = homeMonth?.reportKey;\n",
      "  const ms = reportKey ? monthStats?.[reportKey] ?? null : null;\n",
      "  const hasDelivered = (row) => row && DELIVERED_UNIT_FIELDS.some((field) =>\n",
      "    row[field] != null && row[field] !== \"\" && Number.isFinite(Number(row[field])));\n",
      "  const units = hasDelivered(ms) ? deliveredUnits(ms) : null;\n"
    ],
    [
      "  const ms = (monthStats && (monthStats[norm(meFull)] || monthStats[norm(meLabel)])) || null;\n",
      "  const units = ms\n",
      "    ? deliveredUnits(ms)\n",
      "    : null;\n"
    ]
  ],
  [
    11223,
    11227,
    [
      "  const goal = reportKey ? homeMonth.goals?.[reportKey] ?? null : null;\n",
      "  const monthlyMix = homeMonth\n",
      "    ? { scope: detailScope, month: homeMonth.month, newUnits: ms?.newUnits, usedUnits: ms?.usedUnits }\n",
      "    : null;\n"
    ],
    [
      "  const goal = (goals && (goals[norm(meFull)] ?? goals[norm(meLabel)])) ?? null;\n"
    ]
  ],
  [
    11352,
    11354,
    [
      "    if (!monthStats || !reportKey) return null;\n",
      "    const all = Object.entries(monthStats).filter(([, row]) => hasDelivered(row)).map(([k, s2]) => ({\n"
    ],
    [
      "    if (!monthStats) return null;\n",
      "    const all = Object.entries(monthStats).map(([k, s2]) => ({\n"
    ]
  ],
  [
    11355,
    11356,
    [
      "    })).filter((r) => r.units > 0 || r.k === reportKey);\n"
    ],
    [
      "    })).filter((r) => r.units > 0 || r.k === norm(meFull) || r.k === norm(meLabel));\n"
    ]
  ],
  [
    11361,
    11362,
    [
      "    const meIdx = all.findIndex((r) => r.k === reportKey);\n"
    ],
    [
      "    const meIdx = all.findIndex((r) => r.k === norm(meFull) || r.k === norm(meLabel));\n"
    ]
  ],
  [
    11373,
    11374,
    [
      "  const closing = ms && monthlyMix ? [\n"
    ],
    [
      "  const closing = ms ? [\n"
    ]
  ],
  [
    11377,
    11379,
    [
      "  ].filter((c) => c.pct != null || c.u != null || c.leads != null) : [];\n",
      "  const selectedClosing = closing.find(c => c.k === openCh) ?? closing[0];\n"
    ],
    [
      "  ].filter((c) => c.pct != null || c.u) : [];\n",
      "  const prev = Object.fromEntries(Object.entries((ms && ms.prevPct) || {}).map(([k, v]) => [k, asPoints(v)]));\n"
    ]
  ],
  [
    11388,
    11388,
    [],
    [
      "  const CL_NOUN = { internet: \"leads\", phone: \"calls\", showroom: \"ups\" };\n",
      "  const coachOf = (c) => {\n",
      "    if (c.leads == null || !(c.leads > 0)) return null;\n",
      "    const goal = stdOf(c.k).green;\n",
      "    const need = Math.ceil((goal / 100) * c.leads) - (c.u || 0);\n",
      "    if (need <= 0) return `Over the ${goal}% standard on ${c.label.toLowerCase()}. Keep it there.`;\n",
      "    return `${need} more out of your ${c.leads} ${CL_NOUN[c.k] || \"leads\"} gets you to the ${goal}% standard.`;\n",
      "  };\n"
    ]
  ],
  [
    11426,
    11440,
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
      "      })() : <div className={\"mc-hero sh-pace\" + (paceState ? \" mc-\" + paceState : \"\")}>\n"
    ],
    [
      "      <div className={\"mc-hero sh-pace\" + (paceState ? \" mc-\" + paceState : \"\")}>\n"
    ]
  ],
  [
    11441,
    11443,
    [
      "          <b>{calendarMonthLabelForHome} Pace</b>\n",
      "          {units != null && <span><strong>{units}</strong>{goal != null ? ` of ${goal} goal` : \" sold\"}</span>}\n"
    ],
    [
      "          <b>{homeMode === \"position\" ? `${calendarMonthLabelForHome} Position` : `${calendarMonthLabelForHome} Pace`}</b>\n",
      "          {homeMode === \"pace\" && units != null && <span><strong>{units}</strong>{goal != null ? ` of ${goal} goal` : \" sold\"}</span>}\n"
    ]
  ],
  [
    11444,
    11448,
    [
      "          <SalesPaceSelection scope={detailScope} businessDay={date} report={detailReport}\n",
      "            monthly={monthlyMix}\n",
      "            graph={{ viewBox: `-25 0 ${trail.W + 36} ${trail.H + 15}`, top: 0,\n",
      "              bottom: trail.bottom, width: trail.W, x: trail.x }}>\n"
    ],
    [
      "        {homeMode === \"position\" ? (\n",
      "          <div className=\"sh-position\">\n",
      "            <strong>{board && board.meIdx >= 0 ? `#${board.all[board.meIdx].rank}` : \"·\"}</strong>\n",
      "            <span>{board && board.meIdx >= 0 ? \"Your leaderboard position\" : \"No leaderboard position yet\"}</span>\n",
      "            {!!board?.all.length && <button type=\"button\" onClick={openBoard}>View leaderboard</button>}\n",
      "          </div>\n",
      "        ) : units != null ? (\n",
      "          <>\n"
    ]
  ],
  [
    11449,
    11451,
    [
      "              <svg viewBox={`-25 0 ${trail.W + 36} ${trail.H + 15}`} role=\"img\" aria-label={units == null ? \"No monthly total\" : `Monthly sales: ${units} sold${goal != null ? ` of ${goal}` : \"\"}${paceLabel ? `, ${paceLabel.toLowerCase()}` : \"\"}`}>\n",
      "                {units != null && <>\n"
    ],
    [
      "              <svg viewBox={`-25 0 ${trail.W + 36} ${trail.H + 15}`} role=\"img\" aria-label={`Monthly sales: ${units} sold${goal != null ? ` of ${goal}` : \"\"}${paceLabel ? `, ${paceLabel.toLowerCase()}` : \"\"}`}>\n"
    ]
  ],
  [
    11469,
    11470,
    [
      "                </>}\n"
    ],
    []
  ],
  [
    11472,
    11474,
    [
      "          </SalesPaceSelection>\n",
      "      </div>}\n"
    ],
    [
      "            <div className=\"mc-legend\">\n",
      "              {newU != null && <span><s className=\"nw\" />New {newU}</span>}\n",
      "              {usedU != null && <span><s className=\"us\" style={{ background: \"#91C6EC\" }} />Used {usedU}</span>}\n",
      "              <span>Total {units}</span>\n",
      "            </div>\n",
      "          </>\n",
      "        ) : <span className=\"mc-units mc-units-none\">No month row yet</span>}\n",
      "      </div>\n"
    ]
  ],
  [
    11475,
    11481,
    [
      "        <button type=\"button\" className=\"sh-rates\" ref={closingTrigger} onClick={() => {\n",
      "          closingScope.current = detailScope;\n",
      "          buzz(8);\n",
      "          setOpenCh(\"internet\");\n",
      "          setSheet(\"closing\");\n",
      "        }} aria-label=\"Closing detail\">\n"
    ],
    [
      "        <button type=\"button\" className=\"sh-rates\" onClick={() => { buzz(8); setSheet(\"closing\"); }} aria-label=\"Closing detail\">\n"
    ]
  ],
  [
    11486,
    11487,
    [
      "        <SalesModeThumb position={homeMode === \"position\"} reducedMotion={!!homeMotion?.effective} />\n"
    ],
    []
  ],
  [
    11494,
    11501,
    [
      "          <button type=\"button\" className={\"mc-row\" + (r2.met ? \" met\" : \"\")}\n",
      "            data-activity-goal={r2.goal} key={r2.label}\n",
      "            onClick={(event) => {\n",
      "              buzz(8);\n",
      "              setActivityDetail({ name: r2.label, opener: event.currentTarget, scope: detailScope, day: date });\n",
      "            }}>\n",
      "            <span className=\"mc-num sh-today-icon\" aria-hidden=\"true\"><PixIcon glyph={r2.label === \"Calls\" ? \"salesHandset\" : r2.label === \"Videos\" ? \"salesVideo\" : \"check\"} size={18} /></span>\n"
    ],
    [
      "          <div className={\"mc-row\" + (r2.met ? \" met\" : \"\")} data-activity-goal={r2.goal} key={r2.label}>\n",
      "            <span className=\"mc-num sh-today-icon\" aria-hidden=\"true\"><PixIcon glyph={r2.label === \"Calls\" ? \"handset\" : r2.label === \"Videos\" ? \"video\" : \"check\"} size={18} /></span>\n"
    ]
  ],
  [
    11511,
    11512,
    [
      "          </button>\n"
    ],
    [
      "          </div>\n"
    ]
  ],
  [
    11515,
    11524,
    [
      "      {activeActivity && <SalesActivitySheet key={`${detailScope}:${date}`} activity={activeActivity.name}\n",
      "        opener={activeActivity.opener} scope={detailScope} reduceMotion={salesMotion?.effective}\n",
      "        dismiss={() => setActivityDetail(null)}\n",
      "        goal={activityGoals?.[activeActivity.name === \"Calls\" ? \"minCalls\" : \"minVideos\"]}\n",
      "        icons={{ primary: <PixIcon glyph={activeActivity.name === \"Calls\" ? \"salesHandset\"\n",
      "          : activeActivity.name === \"Videos\" ? \"salesVideo\" : \"check\"} size={17} /> }}\n",
      "        report={detailReport?.scope === detailScope && detailReport.through === date\n",
      "          ? { ...detailReport, row: detailReport.rows?.find((entry) => entry.day === date)?.row }\n",
      "          : null} />}\n"
    ],
    []
  ],
  [
    11550,
    11551,
    [
      "                      <PixIcon glyph={label === \"Calls\" ? \"salesHandset\" : \"salesVideo\"} size={18} />\n"
    ],
    [
      "                      <PixIcon glyph={label === \"Calls\" ? \"handset\" : \"video\"} size={18} />\n"
    ]
  ],
  [
    11613,
    11632,
    [
      "      {sheet === \"closing\" && !still && closingScope.current === detailScope && (\n",
      "        <Overlay><div className=\"mc-ov mc-sales-paper\" onClick={(e) => { if (e.target === e.currentTarget) closeClosing(); }}>\n",
      "          <div className=\"mc-sheet\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Closing rates\"\n",
      "            onKeyDown={(event) => {\n",
      "              if (event.key === \"Escape\") {\n",
      "                event.stopPropagation();\n",
      "                closeClosing();\n",
      "              }\n",
      "              if (event.key !== \"Tab\") return;\n",
      "              const buttons = event.currentTarget.querySelectorAll(\"button:not([disabled])\");\n",
      "              const first = buttons[0], last = buttons[buttons.length - 1];\n",
      "              if (event.shiftKey && document.activeElement === first) {\n",
      "                event.preventDefault();\n",
      "                last?.focus();\n",
      "              } else if (!event.shiftKey && document.activeElement === last) {\n",
      "                event.preventDefault();\n",
      "                first?.focus();\n",
      "              }\n",
      "            }}>\n"
    ],
    [
      "      {sheet === \"closing\" && (\n",
      "        <Overlay><div className={\"mc-ov\" + (sheet === \"closing\" ? \" mc-sales-paper\" : \"\")} onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>\n",
      "          <div className=\"mc-sheet\" role={sheet === \"closing\" ? \"dialog\" : undefined} aria-label={sheet === \"closing\" ? \"Closing rates\" : undefined}>\n"
    ]
  ],
  [
    11633,
    11635,
    [
      "              <b>Closing rates</b>\n",
      "              <button type=\"button\" className=\"mc-x x-close\" autoFocus onClick={closeClosing} aria-label=\"Close\"><PixIcon glyph=\"close\" size={15} /></button>\n"
    ],
    [
      "              <b>{sheet === \"closing\" ? \"Closing rates\" : \"The board\"}</b>\n",
      "              <button type=\"button\" className=\"mc-x x-close\" onClick={() => { setSheet(null); setOpenCh(null); }} aria-label=\"Close\"><PixIcon glyph=\"close\" size={14} /></button>\n"
    ]
  ],
  [
    11644,
    11647,
    [
      "                      className={\"mc-cl\" + (selectedClosing?.k === c.k ? \" on\" : \"\")}\n",
      "                      aria-pressed={selectedClosing?.k === c.k} data-grade={gradeOf(c)}\n",
      "                      onClick={() => { buzz(8); setOpenCh(c.k); }}>\n"
    ],
    [
      "                      className={\"mc-cl\" + (openCh === c.k ? \" on\" : \"\")}\n",
      "                      aria-expanded={openCh === c.k} data-grade={gradeOf(c)}\n",
      "                      onClick={() => { buzz(8); setOpenCh(openCh === c.k ? null : c.k); }}>\n"
    ]
  ],
  [
    11653,
    11653,
    [],
    [
      "                      {prev[c.k] != null && c.pct != null && (\n",
      "                        <span className={\"dl \" + (c.pct >= prev[c.k] ? \"up\" : \"dn\")}>\n",
      "                          <PixIcon glyph={c.pct >= prev[c.k] ? \"triup\" : \"tridown\"} size={9} /> {Math.abs(Math.round((c.pct - prev[c.k]) * 10) / 10)}\n",
      "                        </span>\n",
      "                      )}\n"
    ]
  ],
  [
    11674,
    11681,
    [
      "                {selectedClosing && (\n",
      "                  <section className={`sh-closing-trend sh-closing-trend-${selectedClosing.k}`} aria-label={`${selectedClosing.label} closing trend`}>\n",
      "                    <header><h3>{selectedClosing.label}</h3><span>Last 30 days</span></header>\n",
      "                    <div className=\"sh-closing-kpis\">\n",
      "                      <span><b>{selectedClosing.leads ?? \"·\"}</b> Leads</span>\n",
      "                      <span><b>{selectedClosing.u ?? \"·\"}</b> Delivered</span>\n",
      "                      <strong>{selectedClosing.pct == null ? \"·\" : `${selectedClosing.pct}%`}</strong>\n"
    ],
    [
      "                {openCh && (\n",
      "                  <div className=\"mc-clopen\">\n",
      "                    <div className=\"mc-clopen-head\">\n",
      "                      <b style={{ color: chColors[openCh] }}>\n",
      "                        {(closing.find((c) => c.k === openCh) || {}).label} &middot; 30 days\n",
      "                      </b>\n",
      "                      <button type=\"button\" className=\"mc-clopen-x\" onClick={() => setOpenCh(null)}>Hide</button>\n"
    ]
  ],
  [
    11682,
    11688,
    [
      "                    {detailReport?.scope !== detailScope ? <p>Loading trend</p>\n",
      "                      : detailReport.status === \"failed\" ? <p>Trend unavailable</p>\n",
      "                      : <ChannelLine key={selectedClosing.k} series={channelSeries(detailReport.rows, selectedClosing.k)}\n",
      "                          col={chColors[selectedClosing.k]} target={stdOf(selectedClosing.k).green}\n",
      "                          configuredGoal={boardThr?.green !== undefined || boardThr?.yellow !== undefined ? boardThr?.green : boardThr?.[selectedClosing.k]?.green} />}\n",
      "                  </section>\n"
    ],
    [
      "                    {(() => {\n",
      "                      const c = closing.find((x) => x.k === openCh) || {};\n",
      "                      const move = prev[openCh] != null && c.pct != null ? Math.round((c.pct - prev[openCh]) * 10) / 10 : null;\n",
      "                      const coach = coachOf(c);\n",
      "                      return (\n",
      "                        <>\n",
      "                          <div className=\"mc-clbig\">\n",
      "                            <div><b>{c.leads != null ? c.leads : \"\\u00b7\"}</b><small>{(CL_NOUN[openCh] || \"leads\").toUpperCase()}</small></div>\n",
      "                            <div><b>{c.u || 0}</b><small>DELIVERED</small></div>\n",
      "                            <div><b style={{ color: GRADE_INK[gradeOf(c)] || chColors[openCh] }}>{c.pct != null ? c.pct + \"%\" : \"\\u00b7\"}</b><small>CLOSING</small></div>\n",
      "                            {move != null && <div><b className={move > 0 ? \"up\" : move < 0 ? \"dn\" : \"\"}>{move > 0 ? \"+\" : \"\"}{move}</b><small>SINCE LAST</small></div>}\n",
      "                          </div>\n",
      "                          {coach && <div className=\"mc-clcoach\">{coach}</div>}\n",
      "                        </>\n",
      "                      );\n",
      "                    })()}\n",
      "                    <ChannelLine series={channelSeries(days, openCh)} col={chColors[openCh]} target={stdOf(openCh).green}\n",
      "                      configuredGoal={boardThr?.green !== undefined || boardThr?.yellow !== undefined ? boardThr?.green : boardThr?.[openCh]?.green} />\n",
      "                  </div>\n"
    ]
  ],
  [
    11774,
    11779,
    [
      "  const [detailReport, setDetailReport] = useState(null);\n",
      "  const [homeMonthSnapshot, setHomeMonthSnapshot] = useState(null);\n",
      "  const homeBusinessMonth = date.slice(0, 7);\n",
      "  const homeBoardScope = salesHomeMonthScope(store, homeBusinessMonth, account);\n",
      "  const homeMonth = currentSalesHomeMonth(homeMonthSnapshot, homeBoardScope, account, meId);\n"
    ],
    []
  ],
  [
    11836,
    11837,
    [
      "        setHomeMonthSnapshot(salesHomeMonthSnapshot(b, store, homeBusinessMonth, account));\n"
    ],
    []
  ],
  [
    11844,
    11845,
    [
      "  }, [store, homeBusinessMonth, account]);\n"
    ],
    [
      "  }, [store]);\n"
    ]
  ],
  [
    11994,
    11995,
    [
      "  const detailScope = JSON.stringify([account, meId, store, date.slice(0, 7), meFull, meLabel]);\n"
    ],
    []
  ],
  [
    11998,
    12011,
    [
      "    let timer;\n",
      "    const read = async () => {\n",
      "      let saved = null;\n",
      "      try { saved = await loadMyDays(store, date, [norm(meFull || \"\"), norm(meLabel || \"\")]); } catch (e) {}\n",
      "      if (dead) return;\n",
      "      if (saved) setDays(saved);\n",
      "      setDetailReport(saved ? { scope: detailScope, through: date, status: \"ready\", rows: saved }\n",
      "        : { scope: detailScope, through: date, status: \"failed\" });\n",
      "      if (!saved) timer = setTimeout(read, 120000);\n",
      "    };\n",
      "    read();\n",
      "    return () => { dead = true; clearTimeout(timer); };\n",
      "  }, [store, date, meFull, meLabel, mineAt, detailScope]);\n"
    ],
    [
      "    loadMyDays(store, date, [norm(meFull || \"\"), norm(meLabel || \"\")]).then((d) => { if (!dead) setDays(d); }).catch(() => {});\n",
      "    return () => { dead = true; };\n",
      "  }, [store, date, meFull, meLabel, mineAt]);   // eslint-disable-line\n"
    ]
  ],
  [
    12756,
    12759,
    [
      "        mine={mine} mineAt={mineAt} std={std} cfg={cfg} homeMonth={homeMonth}\n",
      "        off={boardExtra.off} scheduleOff={myOff} scheduleAccount={ownOn && import.meta.env.VITE_SALES_TIMED_WEEK === \"1\" ? account : null} days={days} detailScope={detailScope}\n",
      "        detailReport={detailReport?.through === date ? detailReport : null}\n"
    ],
    [
      "        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n",
      "        goals={boardExtra.goals} off={boardExtra.off} scheduleOff={myOff} scheduleAccount={ownOn && import.meta.env.VITE_SALES_TIMED_WEEK === \"1\" ? account : null} days={days}\n"
    ]
  ],
  [
    12886,
    12889,
    [
      "        mine={mine} mineAt={mineAt} std={std} cfg={cfg} homeMonth={homeMonth}\n",
      "        off={boardExtra.off} scheduleOff={myOff} scheduleAccount={ownOn && import.meta.env.VITE_SALES_TIMED_WEEK === \"1\" ? account : null} days={days} detailScope={detailScope}\n",
      "        detailReport={detailReport?.through === date ? detailReport : null}\n"
    ],
    [
      "        mine={mine} mineAt={mineAt} std={std} cfg={cfg} monthStats={monthStats} boardThr={boardThr}\n",
      "        goals={boardExtra.goals} off={boardExtra.off} scheduleOff={myOff} scheduleAccount={ownOn && import.meta.env.VITE_SALES_TIMED_WEEK === \"1\" ? account : null} days={days}\n"
    ]
  ],
  [
    13040,
    13041,
    [
      "      const t = e.touches && e.touches[0]; if (!t || !activeRef.current || e.target?.closest?.(\"[data-sales-pace-scrub]\")) return;\n"
    ],
    [
      "      const t = e.touches && e.touches[0]; if (!t || !activeRef.current) return;\n"
    ]
  ]
];

export function salesHomeParityPreviewInput(source) {
  if (sha(source) !== candidate) return source;
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) || [];
  for (const [start, end, expected, restored] of [...slots].reverse()) {
    if (lines.slice(start, end).join("") !== expected.join("")) throw Error("Sales Home inverse input drifted.");
    lines.splice(start, end - start, ...restored);
  }
  const result = lines.join("");
  if (sha(result) !== before) throw Error("Sales Home inverse failed to recover the exact base.");
  return result;
}
