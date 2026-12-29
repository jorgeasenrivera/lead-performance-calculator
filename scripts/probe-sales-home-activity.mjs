import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";

const {chromium, webkit}=await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine=process.env.FEEL_BROWSER==="webkit"?webkit:chromium;
const browser=await engine.launch(engine===webkit?{}:{
  ...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const origin=process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+\/?$/);
const dir=process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-sales-home-activity";
await mkdir(dir,{recursive:true});
const day="2026-12-18";

// [Calls, call goal, Videos, video goal, expected state for each row]
const cases=[
  [12,16,1,2,"below","below"],
  [13,16,2,2,"below","met"],
  [15,16,4,5,"below","below"],
  [16,16,5,5,"met","met"],
  [17,16,6,5,"met","met"],
  [0,16,0,5,"below","below"],
  [undefined,16,null,5,"unknown","unknown"],
  [8,undefined,2,0,"unknown","unknown"],
  [null,-16,"unknown","invalid","unknown","unknown"],
];
const colors={
  below:["rgb(236, 193, 181)","rgb(106, 49, 41)"],
  met:["rgb(189, 221, 202)","rgb(41, 84, 62)"],
  unknown:["rgb(238, 230, 211)","rgb(61, 73, 64)"],
  tasks:["rgb(185, 214, 232)","rgb(28, 67, 88)"],
};
const show=(count,target)=>{
  const value=Number.isFinite(count)?String(count):"—";
  return Number.isFinite(target)&&target>0?`${value} / ${target}`:value;
};
function luminance(rgb){
  const values=rgb.match(/\d+/g).map(Number).map(ch=>{
    const v=ch/255;
    return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;
  });
  return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722;
}

try{
  for(const width of [320,390]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,
      reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
    let active;
    await context.route("**/rest/v1/app_data?**",async route=>{
      if(route.request().method()!=="GET") return route.continue();
      const response=await route.fetch({timeout:8000});
      const rows=await response.json().catch(()=>null);
      if(!response.ok()||!Array.isArray(rows)) return route.fulfill({response});
      const [calls,minCalls,video,minVideos]=active;
      const result=rows.map(row=>{
        if(row.key==="lpc:config:v2"&&row.value) return {...row,value:{...row.value,
          stores:row.value.stores.map(store=>store.id==="sage-demo"?{...store,activityStandards:{
            ...store.activityStandards,minCalls,minVideos,
          }}:store)}};
        if(row.key===`lpc:board:sage-demo:act:${day}`&&row.value){
          return {...row,value:{...row.value,"dev okonjo":{
            calls,video,tasks:8,tasksPosted:10,uploadedAt:day+"T15:30:00Z",
          }}};
        }
        return row;
      });
      return route.fulfill({response,json:result});
    });
    for(const [index,fixture] of cases.entries()){
      active=fixture;
      const [calls,minCalls,video,minVideos,callGoal,videoGoal]=fixture;
      // Reopen the app for each report to exercise its ordinary reads with
      // the same fictional signed-in account.
      const page=await context.newPage();
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.clock.setFixedTime(new Date(day+"T16:00:00Z"));
      await page.addInitScript(()=>{
        localStorage.setItem("lpc:last-view","sage-demo");
        localStorage.setItem("lpcf:pref:mile","0");
      });
      await page.goto(origin);
      if(index===0){
        await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
        await page.locator('input[type=password]').fill("x");
        await page.getByRole("button",{name:"Sign in",exact:true}).click();
      }
      await page.addLocatorHandler(page.getByRole("button",{name:"Close the round-up",exact:true}),item=>item.press("Enter"));
      const expected=[show(calls,minCalls),show(video,minVideos),"8 / 10"];
      await page.waitForFunction(({expected,states})=>{
        const rows=[...document.querySelectorAll(".sh-today .mc-row")];
        return rows.length===3&&rows.every((row,i)=>row.querySelector("strong").textContent.trim()===expected[i]&&
          (i===2||row.getAttribute("data-activity-goal")===states[i]));
      },{expected,states:[callGoal,videoGoal]});
      const result=await page.locator(".sh-today .mc-row").evaluateAll(rows=>rows.map(row=>{
        const style=getComputedStyle(row);
        const count=row.querySelector("strong");
        const bounds=row.getBoundingClientRect(), text=count.getBoundingClientRect();
        return {complete:!!row.querySelector(".mc-made"),hint:row.querySelector(".mc-video-sr")?.textContent,
          pair:[style.backgroundColor,getComputedStyle(count).color],
          fits:text.left>=bounds.left&&text.right<=bounds.right&&bounds.right<=innerWidth+1&&bounds.left>=-1};
      }));
      for(const [i,goal] of [callGoal,videoGoal].entries()){
        const item=result[i];
        assert.equal(item.complete,goal==="met");
        assert.deepEqual(item.pair,colors[goal]);
        assert.ok(item.fits,`activity count clipped at ${width}px`);
        const [light,dark]=item.pair.map(luminance);
        assert.ok((light+0.05)/(dark+0.05)>=4.5);
        const count=i===0?calls:video;
        assert.equal(item.hint,goal==="met"?undefined:goal==="below"?"Below goal.":
          Number.isFinite(count)?"No goal configured.":"Not reported.");
      }
      assert.equal(result[2].complete,true,"Tasks still completes at 8 / 10");
      assert.deepEqual(result[2].pair,colors.tasks);
      assert.deepEqual(errors,[]);
      if([1,3,6,7].includes(index)){
        await page.locator(".sh-today").screenshot({path:`${dir}/today-${engine.name()}-${width}-${index}.png`});
      }
      await page.close();
    }
    console.log(engine.name(),width,"PASS Calls and Videos threshold, zero and unknown, contrast, readable counts, Tasks unchanged");
    await context.unrouteAll({behavior:"wait"});
    await context.close();
  }
}finally{
  await browser.close();
}
