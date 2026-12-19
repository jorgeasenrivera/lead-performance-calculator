import { salesLeaderboardPreviewInput } from "./sales-leaderboard-preview-input.mjs";
import { salesSheetsPreviewInput } from "./sales-sheets-preview-input.mjs";
import { salesRoomsStatePreviewInput } from "./sales-rooms-state-preview-input.mjs";
import { salesHomeWeekPreviewInput } from "./sales-home-week-preview-input.mjs";
import { salesHomeRailPreviewInput } from "./sales-home-rail-preview-input.mjs";
import { managerCoachCoreInput } from "./manager-coach-preview-input.mjs";
import { managerTargetsCoreInput, managerTargetsNavInput } from "./manager-targets-preview-input.mjs";
import { celebrationVisualPreviewInput } from "./celebration-visual-preview-input.mjs";
import { salesHomeClosingPreviewInput } from "./sales-home-closing-preview-input.mjs";
import { mobilePeopleCoreInput } from "./mobile-people-preview-input.mjs";
import { phoneOwnReadCoreInput } from "./phone-own-read-preview-input.mjs";
import {deliveryRoutes} from "./delivery-routing.mjs";
import {sharedCore,sharedManager,relativeTypography} from "./shared-transform.mjs";
import { readFile, writeFile, mkdir, cp } from "node:fs/promises";
import { createHash } from "node:crypto";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { finalizeHtml, MAIN_POLICY, PLANNER_POLICY } from "./html-finalize.mjs";
import { fixtures } from "../scheduler-proposal/model.mjs";
import { monthSales } from "./month-model.mjs";
import { buildDemo } from "../demo-seed.mjs";
import {historicalManagerFixture} from "./historical-manager-fixture.mjs";
import { peoplePreviewInput } from "./people-preview-input.mjs";
import { roomHintPreviewInput } from "./room-hint-preview-input.mjs";
import { managerPagesPreviewInput } from "./manager-pages-preview-input.mjs";
export const MANAGER_SHA =
  "4b0d34b022b84a06bc05f7acf479d555e39c42e61acceca26b79a7968db918ef";
export function patchPhoneLayout(source) {
  source = mobilePeopleCoreInput(salesHomeClosingPreviewInput(celebrationVisualPreviewInput(managerTargetsCoreInput(managerCoachCoreInput(salesHomeRailPreviewInput(salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(phoneOwnReadCoreInput(source)))))))))));
  if (createHash("sha256").update(source).digest("hex") !== "44cc89f8efe5d4f739de43212780f91c453ccc1f8bdf804c61257917eb50cc66") throw Error("Core layout boundary changed. Re-review preview transform.");
  const old = 'function usePhoneLayout() {\n  const q = "(max-width: 700px)";';
  if (!source.includes(old)) throw Error("Phone layout hook not found");
  return source.replace(old, 'function usePhoneLayout() {\n  const q = "(max-width: 700px) and (hover: none) and (pointer: coarse)";');
}
export function patchManager(source) {
  if (createHash("sha256").update(source).digest("hex") !== MANAGER_SHA)
    throw Error(
      "Manager source changed. Re-review entry points before building.",
    );
  const begin = source.indexOf("function SignalSchedule("),
    end = source.indexOf("function SignalPenaltyRank(", begin);
  if (begin < 0 || end < 0) throw Error("Schedule boundary not found");
  const desktop = `function PreviewScheduleEntry({className=""}) {
    const [today,setToday]=useState(previewStoreToday);
    useEffect(()=>{const timer=setInterval(()=>setToday(previewStoreToday()),1000);return()=>clearInterval(timer);},[]);
    const month=today.slice(0,7),cells=previewCalendarCells(month);
    const mobile=className.includes('bp-r1'),[expanded,setExpanded]=useState(()=>previewHeroState.expanded);
    useEffect(()=>{if(mobile&&expanded){const frame=requestAnimationFrame(()=>document.querySelector('.sp-mobile-calendar')?.scrollIntoView({block:'nearest',behavior:'instant'}));return()=>cancelAnimationFrame(frame);}},[mobile,expanded]);
    const heat=previewSalesHeat(previewCalendarStore,month,today),byDay=new Map(heat.map(r=>[r.day,r]));
    const title=new Date(month+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
    const bestText=heat.some(r=>r.best)?'Best'+(heat.filter(r=>r.best).length>1?' (tied)':'')+': '+heat.filter(r=>r.best).map(r=>Number(r.day.slice(-2))).join(', '):'No recorded best day';
    const openCalendar=(e,day)=>window.dispatchEvent(new CustomEvent('scheduler-open',{detail:{opener:e.currentTarget,day,input:e.nativeEvent?.pointerType||(e.nativeEvent?.sourceCapabilities?.firesTouchEvents?'touch':e.detail===0?'keyboard':'mouse'),store:previewCalendarStore.id}}));
    const calendar=<button type="button" className={(mobile?'':className)+' sp-plan-entry sp-calendar-entry'} aria-label={title+", open Schedule for staffing and daily sales. Recorded sales only; lighter days have more sales. Best recorded dates: "+(heat.filter(r=>r.best).map(r=>Number(r.day.slice(-2))).join(", ")||"none") } onClick={e=>openCalendar(e)}>
      {!mobile && <strong className="sp-entry-month">{title}</strong>}
      <span className="sp-mini-grid" aria-hidden="true">{cells.map((day,i)=><i key={day||'blank'+i} className={!day?'blank':('sales-'+byDay.get(day).state+' '+(byDay.get(day).level===null?'':'heat-'+byDay.get(day).level)+(day===today?' today':'')+(byDay.get(day).best?' best':''))} title={day?(byDay.get(day).state==='known'?byDay.get(day).units+' recorded sales'+(byDay.get(day).best?' · '+byDay.get(day).bestLabel:''):'Sales: '+byDay.get(day).state):undefined}>{day?Number(day.slice(-2)):''}</i>)}</span>
      <span className="sp-heat-note">{bestText}</span>
    </button>;
    return mobile?<div className={className+' sp-mobile-calendar'}><button type="button" className="sp-plan-entry sp-calendar-toggle sp-compact-entry" aria-label={title+', calendar'} aria-expanded={expanded} aria-controls="sp-mobile-calendar-panel" onClick={()=>setExpanded(value=>{previewHeroState.expanded=!value;return !value;})}><PixIcon glyph="calendar" size={20}/><strong className="sp-entry-month">{title}</strong></button><div id="sp-mobile-calendar-panel" hidden={!expanded}><div className="sp-mini-grid sp-date-buttons" aria-label={title}>{cells.map((day,i)=>day?<button type="button" key={day} className={'sp-hero-day sales-'+byDay.get(day).state+' '+(byDay.get(day).level===null?'':'heat-'+byDay.get(day).level)+(day===today?' today':'')+(byDay.get(day).best?' best':'')} data-hero-day={day} aria-label={new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})+', open day details'} aria-current={day===today?'date':undefined} onClick={e=>openCalendar(e,day)}>{Number(day.slice(-2))}</button>:<span key={'blank'+i} aria-hidden="true"/>)}</div></div></div>:calendar;
  }
  function SignalSchedule({children}) {
    const signal=useSignal();
    return signal?<PreviewScheduleEntry/>:children;
  }
  `;
  source = source.slice(0, begin) + desktop + source.slice(end);
  // Remove only the hero reminder; AppShell and other manual Import routes remain.
  const importBegin = source.indexOf('<button className={"s2-imp s2-lampbtn"');
  const importEnd = source.indexOf("</button>", importBegin);
  if (importBegin < 0 || importEnd < 0) throw Error("Hero import boundary not found");
  source = source.slice(0, importBegin) + source.slice(importEnd + "</button>".length);
  // The spread remains a metric, with its separate sales popover removed in this preview.
  const salesBegin = source.indexOf('<BloopWin cls="dn s2-salewin">');
  const salesEnd = source.indexOf("</BloopWin>", salesBegin);
  if (salesBegin < 0 || salesEnd < 0)
    throw Error("Sold by Day boundary not found");
  source =
    source.slice(0, salesBegin) +
    "null" +
    source.slice(salesEnd + "</BloopWin>".length);
  source = source.replace(
    '<div className="s2-splitwrap bloop-host" tabIndex={0}>',
    '<div className="s2-splitwrap">',
  );
  const phoneBegin = source.indexOf(
    '<button type="button" className="bp-r1" onClick={() => setPop({ k: "month" })}>',
  );
  const phoneEnd = source.indexOf("</button>", phoneBegin);
  if (phoneBegin < 0 || phoneEnd < 0)
    throw Error("Phone calendar boundary not found");
  source =
    source.slice(0, phoneBegin) +
    source.slice(phoneEnd + "</button>".length);
  const heroBottom = '        </div>\n      </div>\n\n      {canSetGoal && !goalMonth.set';
  if (source.split(heroBottom).length !== 2) throw Error("Phone hero bottom boundary changed");
  source = source.replace(heroBottom, '        </div>\n        <PreviewScheduleEntry className="bp-r1"/>\n      </div>\n\n      {canSetGoal && !goalMonth.set');
  const onoffBegin = source.indexOf(
    '<button type="button" className="bp-r3" onClick={() => setPop({ k: "onoff" })}>',
  );
  const onoffEnd = source.indexOf("</button>", onoffBegin);
  if (onoffBegin < 0 || onoffEnd < 0)
    throw Error("Phone staffing boundary not found");
  source =
    source.slice(0, onoffBegin) + source.slice(onoffEnd + "</button>".length);
  source = deliveryRoutes(source);
  return (
    'import {storeToday as previewStoreToday,calendarCells as previewCalendarCells,salesHeat as previewSalesHeat,monthSales as previewMonthSales,createPlanner as previewCreatePlanner} from "/scripts/scheduler-performance/month-model.mjs";\n' +
    'import {fixtureAssignments as previewFixtureAssignments,assignmentSummary as previewAssignmentSummary} from "/scripts/scheduler-performance/assignment-view.mjs";\n' +
    'import {fixtures as previewFixtures} from "/scripts/scheduler-proposal/model.mjs"; const previewCalendarStore=previewFixtures()[0],previewHeroPlanner=previewCreatePlanner([previewCalendarStore],{assignmentForDay:previewFixtureAssignments}),previewHeroState={expanded:false,warnings:{}};\n' + source
  );
}
export async function buildPreview() {
  const currentManager=await readFile("src/Manager.jsx","utf8");
  const previewManager=createHash("sha256").update(currentManager).digest("hex")===MANAGER_SHA?currentManager:historicalManagerFixture(peoplePreviewInput(roomHintPreviewInput(managerPagesPreviewInput(currentManager))));
  const seed = buildDemo(new Date("2026-10-14T16:00:00Z"));
  // One synthetic daily-sales source drives the hero roll-up and calendar.
  const total = monthSales(fixtures()[0], "2026-10", "2026-10-14").total;
  const stated = seed.storeData.months["2026-10"].stated;
  stated.deliveries = stated.sold = total;
  stated.vehicles = { new: Math.round(total * .46), used: total - Math.round(total * .46), other: 0 };
  seed.storeData.uploadedAt = "2026-10-14T16:00:00.000Z";
  seed.storeConfig.name = "Cedar Motors";
  seed.storeConfig.id = "fictional-0";
  seed.storeData.__storeId = "fictional-0";
  await writeFile(
    "scripts/scheduler-performance/fixture.json",
    JSON.stringify({ store: seed.storeConfig, data: seed.storeData }).replaceAll("Sam Demo","Sam Morgan").replaceAll("sam demo","sam morgan"),
  );
  const outDir = "dist-harness/scheduler-performance";
  await build({
    configFile: false,
    plugins: [
      {
        name: "scheduler-isolated-preview",
        enforce: "pre",
        transform(source, id) {
          if (id.endsWith("/src/main.jsx"))
            return 'import "/scripts/scheduler-performance/entry.jsx";';
          if (id.split('?')[0].endsWith('/src/manager-signal.css')) {if(createHash('sha256').update(source).digest('hex')!=='93fd31a911167c1313e63ae3c630f5d2173549935a730b5eeda307befe5d105d')throw Error('Manager CSS boundary changed. Re-review shared preview.');return relativeTypography(source.replace('.manager-signal .page button:active { transform:translateY(1px); }','').replaceAll('transform:translateY(1px)','transform:none').replaceAll('transform:translateY(-1px)','transform:none'));}
          if (id.endsWith("/src/Manager.jsx")) {if(source!==currentManager)throw Error("Manager preview input changed during build.");return sharedManager(patchManager(previewManager));}
          if (id.endsWith("/src/ManagerPagesNav.jsx")) return managerTargetsNavInput(source);
          if (id.endsWith("/src/LeadPerformanceCalculator.jsx")) return sharedCore(patchPhoneLayout(source));
        },
      },
      react(),
    ],
    define: {
      __APP_VERSION__: JSON.stringify("fictional-preview"),
      "import.meta.env.VITE_SUPABASE_URL": '""',
      "import.meta.env.VITE_SUPABASE_ANON_KEY": '""',
    },
    build: { outDir, emptyOutDir: true },
    publicDir: "public",
  });
  const planner = outDir + "/planner";
  await mkdir(planner, { recursive: true });
  for (const name of ["model.mjs"])
    await cp("scripts/scheduler-proposal/" + name, planner + "/" + name);
  const editor = (await readFile("scripts/scheduler-performance/store-editor.mjs", "utf8"))
    .replace("../scheduler-proposal/model.mjs", "./model.mjs");
  await writeFile(planner + "/store-editor.mjs", editor);
  for (const name of ["haptics.mjs", "day-edit-state.mjs", "day-motion.mjs", "mobile-roster.mjs", "generation-ui.mjs", "generation-worker.mjs", "name-key.mjs", "shift-intervals.mjs", "shift-transfer.mjs", "off-day-command.mjs", "schedule-import.mjs", "import-ui.mjs", "team-model.mjs", "team-balance.mjs", "team-ui.mjs"]) await cp("scripts/scheduler-performance/" + name, planner + "/" + name);
  await writeFile(planner+"/generation.mjs",(await readFile("scripts/scheduler-performance/generation.mjs","utf8")).replace("../scheduler-proposal/model.mjs","./model.mjs"));
  await writeFile(planner+"/weekly-hours.mjs",(await readFile("scripts/scheduler-performance/weekly-hours.mjs","utf8")).replace("../scheduler-proposal/model.mjs","./model.mjs"));
  await cp("scripts/scheduler-performance/month-app.mjs", planner + "/app.mjs");
  await cp("scripts/scheduler-performance/sage-icons.mjs", planner + "/sage-icons.mjs");
  await cp("scripts/scheduler-performance/assignment-view.mjs", planner + "/assignment-view.mjs");
  await writeFile(planner + "/demand-context.mjs", (await readFile("scripts/scheduler-performance/demand-context.mjs", "utf8")).replace("../scheduler-proposal/model.mjs", "./model.mjs"));
  let monthlyModel = await readFile(
    "scripts/scheduler-performance/month-model.mjs",
    "utf8",
  );
  monthlyModel = monthlyModel.replace(
    "../scheduler-proposal/model.mjs",
    "./model.mjs",
  );
  await writeFile(planner + "/month-model.mjs", monthlyModel);
  await cp("scripts/scheduler-performance/planner.css", planner + "/style.css");
  await cp("scripts/scheduler-performance/calendar-tokens.css", planner + "/calendar-tokens.css");
  await cp("scripts/scheduler-performance/shared-system.css", planner + "/shared-system.css");
  await writeFile(
    planner + "/index.html",
    '<!doctype html><html lang="en" data-scheduler-standalone><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; style-src \'self\' \'unsafe-inline\'; object-src \'none\'; base-uri \'none\'"><title>Plan the month · Sage</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="shared-system.css"></head><body><main id="app" data-scheduler-standalone></main><script type="module" src="app.mjs"></script></body></html>',
  );
  let html = await readFile(outDir + "/index.html", "utf8");
  html = html
    .replace(/, maximum-scale=1.0, user-scalable=no/, "")
    .replace(/<script>([\s\S]*?)<\/script>/g, "");
  html = finalizeHtml(html, MAIN_POLICY);
  const plannerHtml = await readFile(planner + "/index.html", "utf8");
  await writeFile(planner + "/index.html", finalizeHtml(plannerHtml, PLANNER_POLICY));
  await writeFile(outDir + "/index.html", html);
  console.log(
    "Isolated Performance preview built; no production source edited.",
  );
}
if (process.argv[1]?.endsWith("/build.mjs")) await buildPreview();
