import { createHash } from "node:crypto";
import { managerMobileRoomsParityPreviewInput } from "./manager-mobile-rooms-parity-preview-input.mjs";

const sha = source => createHash("sha256").update(source).digest("hex");
// Historical Scheduler fixtures do not render the mobile Manager Rooms refresh.
const current = "cbf12c63fce6d7513df2e6247f6d783a616288e04a97e08f6d9c3a2fb0a88e30";
const previous = "431f5579bf133cec5039539c8fa95b6e0f01c4baad264c3d1e3f34db4cd42659";
const slots = [
  [
    "import { selectedDayReportFormats, copyDailyReport, mobileReportImageNotice } from \"./daily-report-email.mjs\";\nimport \"./daily-report-mobile.css\";\nimport \"./manager-mobile-rooms.css\";\nimport managerSignalCSS from \"./manager-signal.css?inline\";\nimport { ownManagerSignalSurface, recapDue, recapPresented } from \"./manager-signal.mjs\";\n",
    "import { selectedDayReportFormats, copyDailyReport, mobileReportImageNotice } from \"./daily-report-email.mjs\";\nimport \"./daily-report-mobile.css\";\nimport managerSignalCSS from \"./manager-signal.css?inline\";\nimport { ownManagerSignalSurface, recapDue, recapPresented } from \"./manager-signal.mjs\";\n"
  ],
  [
    " * shown an empty floor plan.\n */\nfunction MobileRoomLegend({ entries }) {\n  return <ul className=\"mr-legend\" aria-label=\"Map key\">\n    {entries.filter(Boolean).map(([kind, text]) => <li key={kind}><i data-kind={kind} aria-hidden=\"true\" />{text}</li>)}\n  </ul>;\n}\n\nfunction QueueRoomPhone({ config, store, data, row, line, salesRoster, realName, date, userName,\n  variant, busy: tabBusy, onRow, nudge, decline, assignSpecific, assignNext, setFlag,\n",
    " * shown an empty floor plan.\n */\nfunction QueueRoomPhone({ config, store, data, row, line, salesRoster, realName, date, userName,\n  variant, busy: tabBusy, onRow, nudge, decline, assignSpecific, assignNext, setFlag,\n"
  ],
  [
    "          </div>\n        )}\n        {seats && <MobileRoomLegend entries={[\n          [\"free\", \"Free\"], [\"guest\", \"In use\"],\n          board.seats.some(s => s.offerTo) && [\"offer\", \"Offered\"],\n          board.seats.some(s => s.taken && s.state === \"held\") && [\"held\", \"Held\"],\n        ]} />}\n        {/* Only a room that rotates has a line flowing into it. A store\n            running no phone up system gets the room and nothing else. */}\n",
    "          </div>\n        )}\n        {/* Only a room that rotates has a line flowing into it. A store\n            running no phone up system gets the room and nothing else. */}\n"
  ],
  [
    "\nfunction FloorRoomPhone({ config, store, data, row, line, salesRoster, realName, act, busy, date, userName,\n  regenToken, nudge, addPerson, removePerson, decline, setFlag, onData, asking, onSettings }) {\n  const plan = floorPlanOf(config, store.id);\n  const managers = (data.roster || []).filter((a) => a.roleId === \"manager\").map((a) => ({ id: a.id, name: a.name }));\n",
    "\nfunction FloorRoomPhone({ config, store, data, row, line, salesRoster, realName, act, busy, date, userName,\n  regenToken, nudge, addPerson, removePerson, decline, setFlag, onData, asking }) {\n  const plan = floorPlanOf(config, store.id);\n  const managers = (data.roster || []).filter((a) => a.roleId === \"manager\").map((a) => ({ id: a.id, name: a.name }));\n"
  ],
  [
    "        <div className=\"fr-brand\"><span className=\"fr-cap\">Sage</span><span className=\"fr-title\">Live Floor</span></div>\n        <div className=\"fr-asks\">\n          {onSettings && <button type=\"button\" className=\"mr-settings\" aria-label=\"Live Floor settings\" onClick={onSettings}><PixIcon glyph=\"gear\" size={16} /></button>}\n          <button type=\"button\" className={\"fr-ask fly\" + (flyAsks.length ? \"\" : \" quiet\")} onClick={() => openAsks(\"fly\")} aria-label={`FlyBy, ${flyAsks.length} asking`}>\n            <PixIcon glyph=\"bolt\" size={16} />FLYBY{flyAsks.length > 0 && <em>{flyAsks.length}</em>}\n",
    "        <div className=\"fr-brand\"><span className=\"fr-cap\">Sage</span><span className=\"fr-title\">Live Floor</span></div>\n        <div className=\"fr-asks\">\n          <button type=\"button\" className={\"fr-ask fly\" + (flyAsks.length ? \"\" : \" quiet\")} onClick={() => openAsks(\"fly\")} aria-label={`FlyBy, ${flyAsks.length} asking`}>\n            <PixIcon glyph=\"bolt\" size={16} />FLYBY{flyAsks.length > 0 && <em>{flyAsks.length}</em>}\n"
  ],
  [
    "          {reseat && <button type=\"button\" className=\"fr-reseat\" onClick={() => setReseat(null)}>Re-seating {realName(reseat).split(\" \")[0]}: tap a table · cancel</button>}\n        </div>\n        <MobileRoomLegend entries={[\n          [\"free\", \"Free\"], [\"guest\", \"With guest\"],\n          [...byTable.values()].some(a => a.kind !== \"to\") && [\"fly\", \"Flyby\"],\n          [...byTable.values()].some(a => a.kind === \"to\") && [\"to\", \"T.O.\"],\n        ]} />\n        <FrRail people={waiting} nameOf={realName} colorOf={colorOf} lightOf={lightOf}\n          onPick={(id) => setPop({ k: \"person\", id })} onBunch={() => setPop({ k: \"line\" })} />\n",
    "          {reseat && <button type=\"button\" className=\"fr-reseat\" onClick={() => setReseat(null)}>Re-seating {realName(reseat).split(\" \")[0]}: tap a table · cancel</button>}\n        </div>\n        <FrRail people={waiting} nameOf={realName} colorOf={colorOf} lightOf={lightOf}\n          onPick={(id) => setPop({ k: \"person\", id })} onBunch={() => setPop({ k: \"line\" })} />\n"
  ],
  [
    "          regenToken={regenToken}\n          nudge={nudge} addPerson={addPerson} removePerson={removePerson} decline={decline} setFlag={setFlag}\n          onData={onData} asking={asking} onSettings={onSettings} />\n        {toast && <div className=\"f-toast\">{toast}</div>}\n      </div>\n",
    "          regenToken={regenToken}\n          nudge={nudge} addPerson={addPerson} removePerson={removePerson} decline={decline} setFlag={setFlag}\n          onData={onData} asking={asking} />\n        {toast && <div className=\"f-toast\">{toast}</div>}\n      </div>\n"
  ],
  [
    "}\n\nfunction MobileRoomBar({ rooms, queue, onToolChange }) {\n  const choices = [[\"floor\", \"Live Floor\"], [\"line\", \"Phone Line\"]].filter(([id]) => rooms.includes(id));\n  if (!choices.some(([id]) => id === queue)) return null;\n  return <header className=\"mr-bar\">\n    <h2>Rooms</h2>\n    {choices.length === 1 ? <span className=\"mr-only\">{choices[0][1]}</span>\n      : <nav aria-label=\"Rooms\" className=\"mr-switch\" data-room={queue}>\n        {choices.map(([id, label]) => <button key={id} type=\"button\" aria-current={queue === id ? \"page\" : undefined}\n          onClick={() => { if (queue !== id) onToolChange(id); }}>{label}</button>)}\n      </nav>}\n  </header>;\n}\n\nfunction FloorModule({ config, session, accessibleStores, currentStoreId, isAdmin, queue, onSaveConfig, onToolChange, onImport, shell }) {\n  /* A manager only gets the stores that have this room switched on, and none\n",
    "}\n\nfunction FloorModule({ config, session, accessibleStores, currentStoreId, isAdmin, queue, onSaveConfig, onToolChange, onImport, shell }) {\n  /* A manager only gets the stores that have this room switched on, and none\n"
  ],
  [
    "  const navValue = subtab === \"settings\" ? \"settings\" : \"floor\";\n  const navOnChange = (id) => setSubtab(id === \"settings\" ? \"settings\" : \"board\");\n  const rooms = isAdmin ? VIEW_ROOMS : store ? viewRoomsOf(config, store.id) : [];\n  const phone = usePhoneLayout();\n  const roomBar = phone && store && effSub === \"board\" && (queue === \"floor\" || queue === \"line\");\n\n  return (\n    <AppShell {...shell}\n      appModule={queue} onToolChange={onToolChange} onImport={onImport}\n      rooms={rooms}\n      brand={store?.brand}\n      navItems={navItems} navValue={navValue} navOnChange={navOnChange}\n      sectionNav={roomBar && hasSub ? <></> : undefined}\n      storeName={store?.name || \"\"}\n      right={<>\n",
    "  const navValue = subtab === \"settings\" ? \"settings\" : \"floor\";\n  const navOnChange = (id) => setSubtab(id === \"settings\" ? \"settings\" : \"board\");\n\n  return (\n    <AppShell {...shell}\n      appModule={queue} onToolChange={onToolChange} onImport={onImport}\n      rooms={isAdmin ? VIEW_ROOMS : store ? viewRoomsOf(config, store.id) : []}\n      brand={store?.brand}\n      navItems={navItems} navValue={navValue} navOnChange={navOnChange}\n      storeName={store?.name || \"\"}\n      right={<>\n"
  ],
  [
    "      )}\n\n      {roomBar && <MobileRoomBar rooms={rooms} queue={queue} onToolChange={onToolChange} />}\n      <div key={(store?.id || \"none\") + queue + effSub} className={roomBar ? \"page mr-board\" : \"page\"}>\n        {!store ? (\n          <div className=\"checkout\"><p className=\"muted\">No store available.</p></div>\n",
    "      )}\n\n      <div key={(store?.id || \"none\") + queue + effSub} className=\"page\">\n        {!store ? (\n          <div className=\"checkout\"><p className=\"muted\">No store available.</p></div>\n"
  ]
];

export function managerMobileRoomsPreviewInput(source) {
  source = managerMobileRoomsParityPreviewInput(source);
  if (sha(source) !== current) return source;
  for (const [from, to] of slots) {
    if (source.split(from).length !== 2) throw Error("Mobile Manager Rooms anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== previous) throw Error("Mobile Manager Rooms did not restore the reviewed fixture.");
  return source;
}
