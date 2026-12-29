// Standalone component probe while Sales Home integration waits for handback.
// Bundle entirely in memory. Nothing is mounted in the shippable routes.
import assert from "node:assert/strict";
import { checkCalendarMotion } from "./sales-calendar-motion-check.mjs";
import { build } from "esbuild";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const { outputFiles } = await build({
  // The in-memory page has no Vite public directory. Bundle the actual calendar textures.
  plugins: [{ name:"calendar-textures", setup(builder) {
    builder.onResolve({filter:/^\/sage\/(paper|forest)-grain\.webp$/}, ({path}) => ({
      path: process.cwd() + "/public" + path
    }));
  }}],
  loader: { ".webp":"dataurl" },
  stdin: { loader:"jsx", resolveDir:process.cwd(), contents:`
    import React, { useState } from "react";
    import { createRoot } from "react-dom/client";
    import { SalesCalendar } from "./src/SalesCalendar.jsx";
    import { watchMonthSpread } from "./src/SalesCalendarWeek.jsx";
    window.ticks=[];
    const buzz=name=>window.ticks.push(name);
    function Fixture() {
      const today = "2026-12-29";
      const [day, select] = useState(today);
      const [view, setView] = useState("month");
      const [open, setOpen] = useState(true);
      const [canWeek,setAccess]=useState(true);
      const monthGrid=React.useRef(null);
      React.useEffect(()=>{
        window.setAccess=setAccess;
        if(open && canWeek && view==="month")
          return watchMonthSpread(monthGrid.current,key=>{select(key);setView("week");});
      },[open,canWeek,view,day]);
      const published = {
        publishedDays:[
          {date:today, status:"working", intervals:[[305,540],[655,1135]]},
          {date:"2026-12-30", status:"unknown", intervals:[]},
          {date:"2026-12-31", status:"off", intervals:[]},
        ],
        read:{snapshots:{"2026-12":{own:{revision:1}}}}
      };
      return open && <SalesCalendar {...{day,today,select,view,setView,published}}
        canWeek={canWeek} monthGrid={monthGrid} close={()=>setOpen(false)} legacy={[]} fallback={new Set()} byDay={{[today]:{calls:0,video:3,text:7,tasks:4,tasksPosted:6,rocked:false}}}
        dealership={{trackerOutreach:true}} grade={()=>null} buzz={buzz}
        zone="America/New_York" Icon={({glyph})=><i data-glyph={glyph}/>} />;
    }
    createRoot(document.getElementById("root")).render(<Fixture/>);
  ` },
  define:{ "process.env.NODE_ENV":'"production"' }, bundle:true, write:false, outdir:"probe"
});
const browser = await engine.launch(engine === chromium ? {
  ...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),
  args:["--no-sandbox","--no-proxy-server"],
} : {});
try {
  for (const [width,size] of [[390,100],[320,100],[320,200]]) {
    const page = await browser.newPage({ viewport:{width,height:844}, hasTouch:true, isMobile:true,
      reducedMotion:size===200?"reduce":"no-preference" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');
    await page.addStyleTag({content:outputFiles.find(f=>f.path.endsWith(".css")).text});
    await page.evaluate(size => document.documentElement.style.fontSize=size+"%",size);
    await page.addScriptTag({content:outputFiles.find(f=>f.path.endsWith(".js")).text});
    const click = name => page.getByRole("button",{name,exact:true}).click();
    await page.locator(".sc-rest .sc-days").waitFor();
    assert.equal(await page.locator(".sc-mini").count(),2);
    assert.deepEqual(await page.locator(".sc-labels b").allTextContents(),["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]);
    assert.deepEqual((await page.locator(".sc-legend span").allInnerTexts()).map(s=>s.trim()),["Shift","Activity on file"]);
    assert.deepEqual(await page.locator(".sc-mini").allInnerTexts(),["5:05 AM\n9 AM","10:55 AM\n6:55 PM"]);
    assert(await page.locator(".sc-mini").evaluateAll(items=>items.every(el=>el.scrollWidth<=el.clientWidth+1)));
    await checkCalendarMotion(page,size===200);
    if (size===100) {
      await page.locator("#root").evaluate(el=>el.setAttribute("data-sales-reduce-motion",""));
      await checkCalendarMotion(page,true);
      await page.locator("#root").evaluate(el=>el.removeAttribute("data-sales-reduce-motion"));
    }
    assert.equal(await page.locator(".stw-zoom").count(),0);
    await page.locator('[data-week-anchor="2026-12-29"]').click();
    assert.deepEqual(await page.locator(".sc-detail .sc-stat").evaluateAll(rows=>rows.map(row=>[
      row.querySelector("[data-glyph]").dataset.glyph, row.querySelector("span").nextSibling.textContent, row.querySelector("b").textContent,
    ])),[
      ["handset","Calls made","0"],["video","Videos sent","3"],["phone","Texts sent","7"],
      ["check","Tasks","4 / 6"],["star","RockEd","No"],
    ]);
    for(const [name,count] of [["handset",19],["video",13]]) {
      assert.equal(await page.locator('.sc-stat [data-glyph="'+name+'"] circle').count(),count);
    }
    await page.keyboard.press("Escape");
    await page.locator('[data-week-anchor="2026-12-30"]').click();
    assert.equal(await page.locator(".sc-detail strong").textContent(),"No shift data");
    await page.keyboard.press("Escape");
    await click("Week");
    await page.locator(".sc-rest .stw-week-scroll").waitFor();
    const scroll = page.locator(".stw-week-scroll");
    const early = await page.locator(".stw-shift").first().boundingBox();
    const bounds = await scroll.boundingBox();
    assert(early.y>=bounds.y-1 && early.y+early.height<=bounds.y+bounds.height+1);
    await click("Thu, Dec 31");
    assert.equal(await page.locator(".sc-selected strong").textContent(),"Day off");
    await click("Today");
    assert.equal(await page.locator(".sc-selected strong").textContent(),"5:05 AM – 9:00 AM · 10:55 AM – 6:55 PM ET");
    assert(await page.locator(".sc-page").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    // Remove access while a spread is active. A late touchend or compatibility
    // click must not open Week, change selection, trigger feedback or show detail.
    await click("Month");
    await page.locator(".sc-rest .sc-days").waitFor();
    const surface=page.locator(".sc-main");
    const touch=(type,gap)=>surface.evaluate((el,{type,gap})=>{
      const event=new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperty(event,"touches",{value:gap?[{clientX:60,clientY:240},{clientX:60+gap,clientY:240}]:[]});
      return !el.dispatchEvent(event);
    },{type,gap});
    await page.evaluate(()=>window.ticks=[]);
    assert(await touch("touchstart",70));
    assert(await touch("touchmove",110));
    await page.evaluate(()=>window.setAccess(false));
    await page.locator(".sc-segments").waitFor({state:"detached"});
    assert.equal(await touch("touchmove",135),false);
    assert.equal(await touch("touchend",0),false);
    assert.equal(await touch("touchstart",80),false,"Month listener detached");
    await touch("touchend",0);
    assert.equal(await page.locator('[data-week-anchor="2026-12-30"]').evaluate(el=>
      el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1}))),false);
    assert.equal(await page.locator(".sc-detail,.sc-transfer").count(),0);
    await page.evaluate(()=>window.setAccess(true));
    await page.locator(".sc-segments").waitFor();
    assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),"2026-12-29");
    assert.deepEqual(await page.evaluate(()=>window.ticks),[]);
    await click("Home");
    await page.locator(".sc-page").waitFor({state:"detached"});
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,size,"PASS day sheet, unknown, off, early intervals, Home");
    await page.close();
  }
} finally { await browser.close(); }
