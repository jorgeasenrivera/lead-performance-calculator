#!/usr/bin/env node
/**
 * The group upload's edits to the manager's screens, as one script.
 * -------------------------------------------------------------------------
 * LeadPerformanceCalculator.jsx and Manager.jsx have one writer at a time and
 * that writer isn't this branch, so the edits are written down instead of made.
 * The Pages rail is pinned by hash beside them, so its edits are here too.
 * Every find has to match exactly once or nothing is written: on a base that
 * moved, this says which edit to look at rather than guessing.
 *
 *   node scripts/group-upload/manager-views.mjs            check only
 *   node scripts/group-upload/manager-views.mjs --write    make the edits
 */
import fs from "node:fs";

const LPC = "src/LeadPerformanceCalculator.jsx", MGR = "src/Manager.jsx", NAVT = "test/manager-pages-nav.test.mjs",
  NAV = "src/ManagerPagesNav.jsx", NAVCSS = "src/manager-pages-nav.css", FEELT = "test/feel.test.mjs";
const edits = [
  /* ---- the admin's Uploads tab ---- */
  [LPC, `const HistoryPanel = lazyManager("HistoryPanel");\n`, `const HistoryPanel = lazyManager("HistoryPanel");\nconst GroupUpload = React.lazy(() => import("./GroupUpload.jsx"));\n`],
  [LPC, `    navItems = [["overview", "Overview"], ["gm", "Summary"], ["access", "Access"],`, `    navItems = [["overview", "Overview"], ["uploads", "Uploads"], ["gm", "Summary"], ["access", "Access"],`],
  [LPC, `              items={[["overview", "Overview"], ["gm", "Summary"], ["access", "Access"],`, `              items={[["overview", "Overview"], ["uploads", "Uploads"], ["gm", "Summary"], ["access", "Access"],`],
  [LPC, `            {adminTab === "gm" && <GMSummary config={config} data={adminData} stores={config.stores} />}\n`, `            {adminTab === "uploads" && <GroupUpload call={apiCall} loadPapa={loadPapa} Icon={PixIcon} />}
            {adminTab === "gm" && <GMSummary config={config} data={adminData} stores={config.stores} />}\n`],

  /* ---- a store page no longer owes anybody two files ---- */
  [LPC, `  // The Import tab pulses until the day's uploads have landed, which replaces the
  // "all reports are in" chip that had nothing to say the rest of the day.
  const todayImports = storeData?.months?.[ym()]?.imports?.[today()] || {};
  const reportsDue = !!storeData && !(todayImports.appointment && todayImports.video);
  const activityDue = !!storeData && !todayImports.activity;

`, ``],
  [LPC, `Icon={PixIcon} importBadge={<ImportBadge storeData={storeData} />}\n`, `Icon={PixIcon}\n`],
  [LPC, `                onChange={chooseSchedulerTab}
                attentionId={activityDue ? "import" : null}
                renderExtra={(id) => (id === "import" ? <ImportBadge storeData={storeData} activity /> : null)} />`, `                onChange={chooseSchedulerTab} />`],
  [LPC, `<SegControl items={navItems} value={navValue} onChange={navOnChange}
              attentionId={reportsDue ? "import" : null}
              renderExtra={(id) => (id === "import" ? <ImportBadge storeData={storeData} /> : null)} />}`, `<SegControl items={navItems} value={navValue} onChange={navOnChange} />}`],
  [LPC, `const ImportBadge = lazyManager("ImportBadge");\n`, ``],
  /* The group file read as one store's would file store names as people. */
  [LPC, `      const type = detectReportType(rows, file.name);
      if (type === "wrong-channel-report") {`, `      if (norm(rows[1]?.[0]) === "store") {
        log.push({ ok: false, msg: \`\${file.name} has every store in it, so it was skipped here. A group admin uploads it from All Stores, Uploads.\` });
        continue;
      }
      const type = detectReportType(rows, file.name);
      if (type === "wrong-channel-report") {`],
  /* A Standard export doesn't say which store it is, or that it was pulled by
     lead source. The names in it are the only thing that can. */
  [LPC, `      if (!type) {
        log.push({ ok: false, msg: \`\${file.name} isn't a Delivery,`, `      const strangers = (type === "appointment" || type === "video") && notOurPeople(rows, storeData);
      if (strangers) {
        const here = (config?.stores || []).find((x) => x.id === view)?.name || "this store";
        log.push({ ok: false, msg: \`\${file.name} was skipped. \${strangers.length === 1 ? "1 name in it isn't a person" : \`\${strangers.length} names in it aren't people\`} at \${here}: \${strangers.slice(0, 3).join(", ")}\${strangers.length > 3 ? ", and more" : ""}. If those are lead sources, select the User tab in DriveCentric and export it again. If it's another store's report, drop it there. If they're new here, add them under People first.\` });
        continue;
      }
      if (!type) {
        log.push({ ok: false, msg: \`\${file.name} isn't a Delivery,`],
  [LPC, `import { videoCoverageUpdates } from "../api/_video-totals.mjs";\n`, `import { videoCoverageUpdates } from "../api/_video-totals.mjs";\nimport { notOurPeople } from "./not-our-people.mjs";\n`],
  /* Dropped beside a file that lands, a skipped one lost its reason: the landing
     wrote its own log over the top. */
  [LPC, `  const applyEntries = async (entries) => {\n`, `  const applyEntries = async (entries, said = []) => {\n`],
  [LPC, `    setImportLog(log);\n    // Sanity-check the shape`, `    setImportLog([...said, ...log]);\n    // Sanity-check the shape`],
  [LPC, `    else if (ready.length) await applyEntries(ready);`, `    else if (ready.length) await applyEntries(ready, log);`],

  /* ---- Manager.jsx ---- */
  [MGR, `import { scheduleRoomSave } from "./schedule-room-save.mjs";\n`, `import { scheduleRoomSave } from "./schedule-room-save.mjs";\nimport { ReportsFresh } from "./ReportsStatus.jsx";\nimport { freshShort, staleDays } from "./report-freshness.mjs";\n`],
  [MGR, `/* ---------------- Import badge ---------------- */
function ImportBadge({ storeData, activity }) {
  const M = storeData.months[ym()];
  const t = M?.imports?.[today()] || {};
  if (activity) {
    return <span className={"badge " + (t.activity ? "badge-ok" : "badge-warn")}>{t.activity ? <PixIcon glyph="check" size={11} /> : "0/1"}</span>;
  }
  // Delivery Summaries arrive by email, so the manager only uploads two.
  const done = ["appointment", "video"].filter((k) => t[k]).length;
  return <span className={"badge " + (done === 2 ? "badge-ok" : "badge-warn")}>{done}/2</span>;
}

`, ``],
  [MGR, `  const t = M?.imports?.[today()] || {};
  const waiting = ["appointment", "video"].filter((k) => !t[k]).map(reportLabel);
  if (waiting.length)
    aware.push({
      t: \`\${waiting.join(" and ")} \${waiting.length === 1 ? "has" : "have"} not landed today\`,
      d: "Today's numbers are incomplete until they do.",
    });
`, `  /* One person uploads these two for every store, so a morning without them is
     not news. Two days without them changes how the percentages read. */
  const old = staleDays(data);
  if (old >= 2)
    aware.push({
      t: \`Appointment and Video figures are \${old} days old\`,
      d: "The Import page takes both files if the group upload was missed.",
    });
`],
  [MGR, `function ManagerContextAction({ appModule, navValue, storeData, onImport }) {
  const activity = appModule === 'activity';
  const { done, need } = importProgress(storeData, activity);
  if (activity && navValue !== 'checkout') return null;
  if (!activity && !onImport) return null;
  return <button type="button" className="manager-context-action"
    aria-label={activity ? 'Open the daily report' : \`Import: \${done} of \${need} done today\`}
    onClick={activity ? openDailyReport : onImport}>
    <span>{activity ? 'Daily report' : 'Import'}</span>
    {!activity && <small>{done}/{need} today{done === need ? ' ✓' : ''}</small>}
  </button>;
}`, `function ManagerContextAction({ appModule, navValue }) {
  if (appModule !== 'activity' || navValue !== 'checkout') return null;
  return <button type="button" className="manager-context-action" aria-label="Open the daily report" onClick={openDailyReport}>
    <span>Daily report</span>
  </button>;
}`],
  [MGR, `<ManagerContextAction appModule={appModule} navValue={navValue} storeData={storeData} onImport={onImport} />`, `<ManagerContextAction appModule={appModule} navValue={navValue} />`],
  [MGR, `/* Today's imports, as a fraction. Delivery Summaries arrive by email, so the
   manager only ever uploads two on the performance side and one on activity —
   the same counts the Import badge shows, read the same way. */
function importProgress(storeData, activity) {
  if (!storeData) return { done: 0, need: 1 };
  const t = storeData.months?.[ym()]?.imports?.[today()] || {};
  if (activity) return { done: t.activity ? 1 : 0, need: 1 };
  return { done: ["appointment", "video"].filter((k) => t[k]).length, need: 2 };
}

`, ``],
  [MGR, `          {id === "import" && storeData && <ImportBadge storeData={storeData} activity={appModule === "activity"} />}\n`, ``],
  [MGR, `            {onImport && <button type="button" className="drawer-item" onClick={() => { onClose(); onImport(); }}>Import</button>}
            <button type="button" className="drawer-item" onClick={() => { onClose(); onHelp?.(); }}>Help</button>`, `            <button type="button" className="drawer-item" onClick={() => { onClose(); onHelp?.(); }}>Help</button>
            {onImport && <button type="button" className="drawer-item" onClick={() => { onClose(); onImport(); }}><span>Import</span>{storeData && <small className="rs-drawer">{freshShort(storeData)}</small>}</button>}`],
  [MGR, `  // today's import status
  const t = M?.imports?.[today()] || {};
  const need = ["delivery", "appointment", "video"];
  const done = need.filter((k) => t[k]);
  const missing = need.filter((k) => !t[k]).map((k) => reportLabel(k));

`, ``],
  [MGR, `            {/* The one card in the hero that asks for something wears a lamp
                (five-second pass, item 1): amber and breathing while a report
                is owed, green and still once they are all in. The units
                figure stays the loudest thing on the card. */}
            <button className={"s2-imp s2-lampbtn" + (missing.length ? "" : " done")} onClick={() => onGoTab("import")}>
              <i className={"s2-lamp " + (missing.length ? "y" : "g")}><PixIcon glyph={missing.length ? "upload" : "check"} size={17} /></i>
              <span className="s2-imp-tx">
                <b>{missing.length ? \`\${missing.length} due today\` : "All in"}</b>
                <i>{missing.length ? missing.join(" and ") : \`\${done.length} of \${need.length} reports today\`}</i>
              </span>
              <PixIcon glyph="arrow" size={11} />
            </button>
`, `            <ReportsFresh data={data} Icon={PixIcon} onOpen={() => onGoTab("import")} />
`],
  [MGR, `            <b>Import each morning</b>
            <p>Drop the DriveCentric exports on the Import tab. The tool sorts out which report is which.</p>`, `            <b>Check how fresh it is</b>
            <p>Reports come in for you. If one was missed, drop it on the Import page.</p>`],
  /* The phone's month card and the desk's both said "Last import", for a job
     nobody reading them does any more. Same time, in words that fit. */
  [MGR, `<span>Last import: <b>{new Date(lastImport.t).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}</b></span></div>}
        </div>`, `<span>Figures updated <b>{new Date(lastImport.t).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}</b></span></div>}
        </div>`],
  [MGR, `                    <span>Last import: <b>`, `                    <span>Figures updated <b>`],

  /* ---- and the lamp that asked for them ---- */
  [MGR, `.s2-lampbtn{ padding:7px 12px 7px 7px; gap:10px; }
.s2-lampbtn .s2-lamp{ width:34px; height:34px; border-radius:50%; display:grid; place-items:center; flex:0 0 auto; color:#fff; }
.s2-lampbtn .s2-lamp.g{ background:#1F8A6B; box-shadow:0 0 0 4px rgba(31,138,107,.2); }
.s2-lampbtn .s2-lamp.y{ background:#E0A100; color:#3A2A00; box-shadow:0 0 0 4px rgba(224,161,0,.22); animation:lampPulse 1.8s ease-in-out infinite; }
.s2-lampbtn .s2-imp-tx b{ font-size:13px; }
.s2-lampbtn .s2-imp-tx i{ font-size:9.5px; }
@keyframes lampPulse{ 0%,100%{ box-shadow:0 0 0 4px rgba(224,161,0,.22) } 50%{ box-shadow:0 0 0 8px rgba(224,161,0,.1) } }
@media (prefers-reduced-motion: reduce){ .s2-lampbtn .s2-lamp.y{ animation:none; } }
`, ``],
  [FEELT, `  assert.ok(/className=\\{"s2-imp s2-lampbtn" \\+ \\(missing\\.length \\? "" : " done"\\)\\}/.test(mgr) && /<b>\\{missing\\.length \\? \`\\$\\{missing\\.length\\} due today\` : "All in"\\}<\\/b>/.test(mgr), "the imports card is the lamp");
  assert.ok(/\\.s2-lampbtn \\.s2-lamp\\.y\\{ background:#E0A100;[^}]*animation:lampPulse/.test(mgr) && !/className="s2-answers"/.test(mgr), "the lamp breathes while a report is owed, and there is no lamp row");`, `  assert.ok(/<ReportsFresh data=\\{data\\} Icon=\\{PixIcon\\} onOpen=/.test(mgr) && !/due today/.test(mgr), "the hero says how fresh the figures are and asks for nothing");
  assert.ok(!/s2-lamp|lampPulse/.test(mgr) && !/className="s2-answers"/.test(mgr), "no lamp on the hero, and no lamp row");`],
  /* ---- the Pages rail: no Import button, and Import last in the panel ---- */
  [NAV, `const useBrowserLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export default function ManagerPagesNav({ items, value, onChange, Icon, importBadge, goalAction }) {
  const pages = items.filter(([id]) => id !== "import");
  const [lastPage, setLastPage] = useState(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef(null), trigger = useRef(null), panel = useRef(null);
  const selectionFocus = useRef(null);
  const importing = value === "import";
  const pinned = pages.find(([key]) => key === (importing ? lastPage : value)) || pages[0];

  useBrowserLayoutEffect(() => {
    if (value !== "import") setLastPage(value);
    if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
    setOpen(false);
`, `const useBrowserLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export default function ManagerPagesNav({ items, value, onChange, Icon, goalAction }) {
  /* Import had its own gold button and a count on this rail, because pulling two
     files was the first thing a manager owed every day. One person uploads for
     every store now, so it is the backstop, and it sits last. */
  const pages = [...items.filter(([id]) => id !== "import"), ...items.filter(([id]) => id === "import")];
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef(null), trigger = useRef(null), panel = useRef(null);
  const selectionFocus = useRef(null);
  const pinned = pages.find(([key]) => key === value) || pages[0];
  const glyph = (key) => \`manager-nav-\${key === "import" ? "import-slot" : key}\`;

  useBrowserLayoutEffect(() => {
    if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
    setOpen(false);
`],
  [NAV, `        <button type="button" className="sage-page-pinned" aria-current={value === pinned[0] ? "page" : undefined}
          onClick={() => select(pinned[0])}>
          <Icon glyph={\`manager-nav-\${pinned[0]}\`} size={16} />{pinned[1]}
        </button>
        <button type="button" className="sage-page-import" aria-current={importing ? "page" : undefined}
          onClick={() => select("import")}>
          <span className="sage-page-intake-icon" aria-hidden="true">
            <span className="sage-page-mouth"><Icon glyph="manager-nav-import-ticket" size={20} className="sage-page-ticket" /></span>
            <Icon glyph="manager-nav-import-slot" size={20} />
            <Icon glyph="manager-nav-import-laser" size={20} className="sage-page-laser" />
          </span>
          Import {importBadge}
        </button>
        <button type="button" className="sage-page-toggle" ref={trigger} aria-controls={id} aria-expanded={open} onClick={toggle}>
`, `        <button type="button" className="sage-page-pinned" aria-current={value === pinned[0] ? "page" : undefined}
          onClick={() => select(pinned[0])}>
          <Icon glyph={glyph(pinned[0])} size={16} />{pinned[1]}
        </button>
        <button type="button" className="sage-page-toggle" ref={trigger} aria-controls={id} aria-expanded={open} onClick={toggle}>
`],
  [NAV, `          <button type="button" key={key} data-selected={value === key ? "" : undefined}
            style={{ "--sage-page-order": order }} onClick={() => select(key, true)}>
            <span className="sage-page-iconbox"><Icon glyph={\`manager-nav-\${key}\`} size={16} /></span>{label}
          </button>
        ), ...(goalAction ? [<button type="button" key="monthly-goal-action" style={{ "--sage-page-order": pages.length }} onClick={() => {
`, `          <button type="button" key={key} data-selected={value === key ? "" : undefined}
            style={{ "--sage-page-order": order }} onClick={() => select(key, true)}>
            <span className="sage-page-iconbox"><Icon glyph={glyph(key)} size={16} /></span>{label}
          </button>
        ), ...(goalAction ? [<button type="button" key="monthly-goal-action" style={{ "--sage-page-order": pages.length }} onClick={() => {
`],
  [NAVCSS, `.lpc .sage-pages-panel [data-selected] { background: #e6ebd6; font-weight: 770; }
.lpc .sage-pages-panel [data-selected] .sage-page-iconbox { background: #30513f; color: #f3f9df; }
.lpc .sage-pages-rail .sage-page-import {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border: 1px solid #c3ac79;
  background: #f2e7c6;
  color: #47371d;
}
.lpc .sage-pages-rail .sage-page-import:hover { background: #ead9ac; }
.lpc .sage-pages-rail .sage-page-import[aria-current="page"] { background: #523c20; border-color: #523c20; color: #fff0c6; }
.lpc .sage-page-intake-icon { position: relative; width: 20px; height: 20px; flex: none; }
.lpc .sage-page-intake-icon > *, .lpc .sage-page-mouth > * { position: absolute; top: 0; left: 0; }
.lpc .sage-page-mouth { width: 20px; height: 11.6px; overflow: hidden; }
.lpc .sage-page-laser { color: #e6a952; opacity: 0; }
.lpc .sage-page-import[aria-current="page"] .sage-page-ticket { animation: sage-page-ticket .47s var(--sage-nav-ease) both; }
.lpc .sage-page-import[aria-current="page"] .sage-page-laser { animation: sage-page-laser .47s ease-out both; }
.lpc .sage-intake-entry { position: relative; isolation: isolate; }
.lpc .sage-intake-entry::before {
`, `.lpc .sage-pages-panel [data-selected] { background: #e6ebd6; font-weight: 770; }
.lpc .sage-pages-panel [data-selected] .sage-page-iconbox { background: #30513f; color: #f3f9df; }
.lpc .sage-intake-entry { position: relative; isolation: isolate; }
.lpc .sage-intake-entry::before {
`],
  [NAVCSS, `@keyframes sage-pages-sweep { 0% { transform: translateX(0); opacity: 0; } 28% { opacity: 1; } 100% { transform: translateX(210%); opacity: 0; } }
@keyframes sage-page-arrive { from { transform: translateY(-4px); opacity: .75; } to { transform: none; opacity: 1; } }
@keyframes sage-page-ticket { 0% { transform: translateY(-20%); } 50%, 73% { transform: translateY(55%); } 100% { transform: none; } }
@keyframes sage-page-laser { 0%, 30%, 100% { opacity: 0; } 52%, 63% { opacity: 1; } }
@media (max-width: 630px) {
  .lpc .sage-pages-nav { margin: 4px 12px 7px; }
`, `@keyframes sage-pages-sweep { 0% { transform: translateX(0); opacity: 0; } 28% { opacity: 1; } 100% { transform: translateX(210%); opacity: 0; } }
@keyframes sage-page-arrive { from { transform: translateY(-4px); opacity: .75; } to { transform: none; opacity: 1; } }
@media (max-width: 630px) {
  .lpc .sage-pages-nav { margin: 4px 12px 7px; }
`],
  [NAVCSS, `@media (prefers-reduced-motion: reduce) {
  .lpc .sage-pages-panel, .lpc .sage-pages-panel::before, .lpc .sage-pages-panel button,
  .lpc .sage-page-import[aria-current="page"] .sage-page-ticket,
  .lpc .sage-page-import[aria-current="page"] .sage-page-laser, .lpc .sage-intake-entry::before { animation: none; }
  .lpc .sage-intake-entry::before { display: none; }
  .lpc .sage-page-chevron { transition: none; }
`, `@media (prefers-reduced-motion: reduce) {
  .lpc .sage-pages-panel, .lpc .sage-pages-panel::before, .lpc .sage-pages-panel button,
  .lpc .sage-intake-entry::before { animation: none; }
  .lpc .sage-intake-entry::before { display: none; }
  .lpc .sage-page-chevron { transition: none; }
`],
  [NAVT, `});

test("the disclosure only exposes parent-permitted pages and uses the supplied live badge", () => {
  const items=[["board","Dashboard"],["import","Import"],["gm","Summary"],["history","History"],["roster","People"]];
  const html=renderToStaticMarkup(React.createElement(Nav,{items,value:"gm",onChange:()=>{},
    Icon:({glyph})=>React.createElement("i",{"data-glyph":glyph}),
    importBadge:React.createElement("b",null,"fixture count")}));
  assert.match(html,/aria-label="Store pages"/);
  assert.match(html,/sage-page-pinned" aria-current="page"[^>]*>[^<]*<i[^>]+><\\/i>Summary/);
  assert.match(html,/aria-controls="([^"]+)" aria-expanded="false".*sage-pages-panel" id="\\1" hidden/);
  assert.doesNotMatch(html,/>Targets<\\//);
  assert.equal((html.match(/>Import /g)||[]).length,1);
  assert.match(html,/fixture count/);
});

`, `});

test("the disclosure only exposes parent-permitted pages and keeps reports last among them", () => {
  const items=[["board","Dashboard"],["import","Import"],["gm","Summary"],["history","History"],["roster","People"]];
  const html=renderToStaticMarkup(React.createElement(Nav,{items,value:"gm",onChange:()=>{},
    Icon:({glyph})=>React.createElement("i",{"data-glyph":glyph})}));
  assert.match(html,/aria-label="Store pages"/);
  assert.match(html,/sage-page-pinned" aria-current="page"[^>]*>[^<]*<i[^>]+><\\/i>Summary/);
  assert.match(html,/aria-controls="([^"]+)" aria-expanded="false".*sage-pages-panel" id="\\1" hidden/);
  assert.doesNotMatch(html,/>Targets<\\//);
  // No button or count of its own on the rail: one person uploads for every store.
  assert.doesNotMatch(html,/sage-page-import/);
  assert.match(html,/data-glyph="manager-nav-import-slot"><\\/i><\\/span>Import<\\/button><\\/div>/);
});

`],
  [NAVT, `        value, onChange: key => { requested = key; }, Icon: () => null});
      const [rail, panel] = tree.props.children;
      const toggle = rail.props.children[2];
      toggle.ref.current = trigger;
      tree.ref.current = {getBoundingClientRect: () => ({left: 0}), style: {setProperty() {}}};
`, `        value, onChange: key => { requested = key; }, Icon: () => null});
      const [rail, panel] = tree.props.children;
      const toggle = rail.props.children[1];
      toggle.ref.current = trigger;
      tree.ref.current = {getBoundingClientRect: () => ({left: 0}), style: {setProperty() {}}};
`],
];

const write = process.argv.includes("--write");
const text = Object.fromEntries([LPC, MGR, NAV, NAVCSS, NAVT, FEELT].map((f) => [f, fs.readFileSync(f, "utf8")]));
const wrong = [];
const swap = (f, find, put) => {
  const n = text[f].split(find).length - 1;
  if (n !== 1) { wrong.push(`${f}: found ${n} times: ${find.trim().split("\n")[0].slice(0, 110)}`); return; }
  text[f] = text[f].replace(find, () => put);
};
for (const e of edits) swap(...e);
swap(MGR, `HistoryPanel, ImportBadge, ImportPanel,`, `HistoryPanel, ImportPanel,`);
swap(NAVT, `  assert.match(core,/onChange=\\{navOnChange\\} Icon=\\{PixIcon\\} importBadge=\\{<ImportBadge storeData=\\{storeData\\} \\/>\\}/);`, `  assert.match(core,/onChange=\\{navOnChange\\} Icon=\\{PixIcon\\}\\n/);\n  assert.doesNotMatch(core,/ImportBadge/);`);
if (wrong.length) { console.error("Nothing was written.\n  " + wrong.join("\n  ")); process.exit(1); }
if (write) for (const f of Object.keys(text)) fs.writeFileSync(f, text[f]);
console.log(write ? "Edits made." : "Every edit still fits. Add --write to make them.");
