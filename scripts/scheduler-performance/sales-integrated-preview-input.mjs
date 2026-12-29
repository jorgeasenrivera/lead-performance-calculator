import { createHash } from "node:crypto";

// Restore Week, then Rooms, before the existing Home inverse.
const stages = [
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
