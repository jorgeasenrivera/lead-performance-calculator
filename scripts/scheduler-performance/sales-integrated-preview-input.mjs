import { createHash } from "node:crypto";

// Restore Week, then Rooms, before the existing Home inverse.
const stages = [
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
