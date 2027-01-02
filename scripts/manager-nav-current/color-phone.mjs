import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import * as pagesNav from './pages-nav.mjs';
const engine = process.env.FEEL_BROWSER || 'chromium';
const url = process.env.FEEL_URL || 'http://127.0.0.1:5178/';
const browser = await ({ chromium, webkit }[engine]).launch({ headless: true, ...(engine === "webkit" && process.env.FEEL_WEBKIT ? { executablePath: process.env.FEEL_WEBKIT } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 667 },
  isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
let fixtureRole='admin', dockFixture=null;
await context.route('http://127.0.0.1:5433/rest/v1/profiles?**', async route => {
  const response = await route.fetch(); const data = await response.json();
  const manager = p => ({ ...p, role: fixtureRole, wants: 'manager', onboarded: true,
    stores:['sage-demo','spacing-demo-2'] });
  await route.fulfill({ response, json: Array.isArray(data) ? data.map(manager) : manager(data) });
});
await context.route('http://127.0.0.1:5433/rest/v1/app_data?**', async route => {
  const requestUrl=route.request().url(), second=requestUrl.includes('spacing-demo-2');
  const response=await route.fetch({url:second ? requestUrl.replaceAll('spacing-demo-2','sage-demo') : requestUrl});
  const data=await response.json();
  const addStore=row=>row?.value?.stores ? {...row,value:{...row.value,
    stores:[...row.value.stores,{...row.value.stores[0],id:'spacing-demo-2',name:'Second Fictional Store'}],
    standards:{...row.value.standards,'spacing-demo-2':row.value.standards?.['sage-demo']}}}
    :second && row?.value ? {...row,key:row.key?.replace('sage-demo','spacing-demo-2'),value:{...row.value,__storeId:'spacing-demo-2'}}:row;
  const fixture=row=>{
    row=addStore(row);
    if(!dockFixture || !row?.value)return row;
    if(row.value.stores)return {...row,value:{...row.value,stores:row.value.stores.map(st=>({...st,rooms:{floor:true,line:dockFixture.rooms===2}}))}};
    if(row.value.months){
      const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date()), month=day.slice(0,7);
      const m=row.value.months[month]||{};
      return {...row,value:{...row.value,months:{...row.value.months,[month]:{...m,imports:{...m.imports,[day]:dockFixture.done===2?{appointment:true,video:true,activity:true}:dockFixture.done===1?{appointment:true}:{}}}}}};
    }
    return row;
  };
  await route.fulfill({response,json:Array.isArray(data)?data.map(fixture):fixture(data)});
});
const page = await context.newPage(), errors = [];
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);
await page.addInitScript(() => localStorage.setItem('lpc:last-view','sage-demo'));
page.on('pageerror', e => errors.push(e.message));

await mkdir('color-phone',{recursive:true});
const results=[];
const APPROVED_DOCK_SHA='c8ace8b5eea3a5ab16fd4aa47cadaf09ef88b5bf';
const APPROVED_ASSOCIATE_SHA='c1c0a488ad823ac7c255b8fc1c39438240f042f4';
const APPROVED_DASHBOARD_SHA='6998f614dab8b4e1350ca2b2f0e87d2e2d16caf5';
const APPROVED_PEOPLE_SHA='f00eda5756b2e0ad96dfe129c307302ae18142d8';
const APPROVED_TARGETS_SHA='42d838a3e363005c0ff6b94a121b705c21f379ce';
const APPROVED_COACH_SHA='77543bae26b6d88b08dd10f9a1e31f9102ca2cb9';
const APPROVED_IMPORT_SHA='38168fd65c5fed0572f8b5a566e5ca16e57d1df3';
const APPROVED_SCHEDULER_SHA='bf5a71fbfd9fa5718a2eef45c26d8c7e38af0c6d';
const APPROVED_DASHBOARD_PARITY_SHA='ef5c5d550aeb479c842eaf157ff6b88f2b3f7d0c';
const APPROVED_GOAL_ROLLOVER_SHA='568d272af3044f2a8539572bc9ae1c16c388339d';
const APPROVED_RECAP_PRINT_SHA='8ac967c34d7262e95504152f600ceaf6f69280a4';
const APPROVED_ROCKED_ICON_SHA='7eb514dae1ae55eb5f3e866ac766ade1a4f0910f';
const videoRatesRuntime=['fcad5d166fd5f5be7cc4ab6905c4d7bcdc37e415','fc0416c6f15061462273cb1751fc4a0af9c6d0f0','aff5f1b3d33ac5ace45df822c789ef1a5aa3a4bb','f8d0a8cc7c6f88d1e26f5db67df716843046a49d'].includes(process.env.SEARCH_RUNTIME_SHA);
const dashboardHero=[APPROVED_DASHBOARD_SHA,APPROVED_PEOPLE_SHA,APPROVED_TARGETS_SHA,APPROVED_COACH_SHA,APPROVED_IMPORT_SHA,APPROVED_SCHEDULER_SHA,APPROVED_DASHBOARD_PARITY_SHA,APPROVED_GOAL_ROLLOVER_SHA,APPROVED_RECAP_PRINT_SHA,APPROVED_ROCKED_ICON_SHA].includes(process.env.SEARCH_RUNTIME_SHA) || videoRatesRuntime;
const floatingDock=[APPROVED_DOCK_SHA,APPROVED_ASSOCIATE_SHA,APPROVED_DASHBOARD_SHA,APPROVED_PEOPLE_SHA,APPROVED_TARGETS_SHA,APPROVED_COACH_SHA,APPROVED_IMPORT_SHA,APPROVED_SCHEDULER_SHA,APPROVED_DASHBOARD_PARITY_SHA,APPROVED_GOAL_ROLLOVER_SHA,APPROVED_RECAP_PRINT_SHA,APPROVED_ROCKED_ICON_SHA].includes(process.env.SEARCH_RUNTIME_SHA) || videoRatesRuntime;
const DOCK_DELTA=new Set(['.botnav','.botnav-btn','.qpick']);
const NAV_DELTA=new Set(['.sect-strip','.sect-chip','.sage-pages-nav','.sage-pages-rail > button','.sage-pages-panel > button','.manager-context-action']);
async function capture(phase,width,scale,view){
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.screenshot({path:`color-phone/${phase}-${width}-${scale*100}-${view}.png`});
 const data=await page.evaluate(({measureDock,measureHero})=>{
  const sels=['.topbar','.sect-strip','.sect-chip','.sage-pages-nav','.sage-pages-rail > button','.sage-pages-panel > button','.botnav','.botnav-btn','.bp-hero','.manager-context-action','.qpick','.drawer'];
  const boxes=sels.flatMap(sel=>[...document.querySelectorAll(sel)].filter(n=>n.getBoundingClientRect().width).map(n=>{const r=n.getBoundingClientRect();return{sel,text:n.className,x:r.x,y:r.y,w:r.width,h:r.height}}));
  const rgb=s=>s.match(/[\d.]+/g)?.slice(0,3).map(Number);
  const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const l=[lum(rgb(a)),lum(rgb(b))].sort((a,b)=>b-a);return(l[0]+.05)/(l[1]+.05)};
  const bg=n=>{for(;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;}return 'rgb(255, 255, 255)'};
  const colors=['.sect-chip','.sage-pages-rail > button','.sage-pages-panel > button','.botnav-btn','.manager-context-action','.manager-context-action small','.drawer-item','.drawer-tick','.qpick-btn'].flatMap(sel=>[...document.querySelectorAll(sel)].filter(n=>n.getBoundingClientRect().width).map(n=>({sel,text:n.textContent,fg:getComputedStyle(n).color,bg:bg(n),ratio:contrast(getComputedStyle(n).color,bg(n))})));
  const borders=['.sect-strip','.assoc-search-trigger','.view-select','.manager-context-action'].flatMap(sel=>[...document.querySelectorAll(sel)].filter(n=>n.getBoundingClientRect().width).map(n=>({sel,ratio:contrast(getComputedStyle(n).borderTopColor,bg(n))})));
  const hero=document.querySelector('.bp-hero'),upper=hero?.querySelector('.bp-h5'),update=hero?.querySelector('.bp-upd');
  const heroUpperHeight=(upper?.getBoundingClientRect().height||0)+(update?update.getBoundingClientRect().height+parseFloat(getComputedStyle(update).marginBottom||0):0);
  const dock=measureDock?document.querySelector('.botnav'):null;
  const dockCards=[...dock?.querySelectorAll(':scope>.botnav-btn')||[]].map(node=>{
    const r=node.getBoundingClientRect(),label=node.querySelector('.botnav-lbl');
    const range=document.createRange();range.selectNodeContents(label);
    return {label:label.textContent,inside:[...range.getClientRects()].filter(x=>x.width>0).every(x=>x.left>=r.left-1&&x.right<=r.right+1&&x.top>=r.top-1&&x.bottom<=r.bottom+1),
      hittable:node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  const heroParts=measureHero?{
    title:!!hero?.querySelector('.bp-performance-title strong'),
    inside:!!hero&&hero.scrollWidth<=hero.clientWidth+1,
    captions:[...hero?.querySelectorAll('.bp-metric-title')||[]].map(n=>n.firstChild.textContent.trim()),
    targets:[...hero?.querySelectorAll('.bp-five button')||[]].map(n=>{
      const r=n.getBoundingClientRect();
      return {height:r.height,width:r.width,border:parseFloat(getComputedStyle(n).borderTopWidth)};
    }),
  }:null;
  return{boxes,colors,borders,heroUpperHeight,heroParts,dockCards,viewportHeight:innerHeight,
   dockRounded:dock?parseFloat(getComputedStyle(dock).borderTopLeftRadius):0,
   dockSafeBottom:dock?parseFloat(getComputedStyle(dock).bottom):0,stickyHeight:document.querySelector('.topstack').getBoundingClientRect().height,scroll:document.documentElement.scrollWidth,width:innerWidth};
 },{measureDock:floatingDock&&phase==='after',measureHero:dashboardHero&&phase==='after'});
 results.push({phase,width,scale,view,...data});
 assert.ok(data.scroll<=width+1,'no horizontal overflow');
 if(phase==='after'){
  const before=results.find(x=>x.phase==='before'&&x.width===width&&x.scale===scale&&x.view===view);
  // The approved upper-panel compaction has its own before/after assertions.
  // Keep every other bound exact, including the remaining hero height.
  if(before){
  const unchanged=sample=>sample.boxes.filter(b=>!NAV_DELTA.has(b.sel)&&!(floatingDock&&DOCK_DELTA.has(b.sel))).map(b=>b.sel==='.bp-hero'?{...b,text:dashboardHero?b.text.replace(' bp-phone-performance',''):b.text,h:0,y:b.y-sample.stickyHeight}:b);
  assert.deepEqual(unchanged(data),unchanged(before),'unrelated controls retain exact geometry and the hero moves only with the approved sticky stack');
  assert.ok(data.colors.filter(c=>c.sel.startsWith('.sage-pages-rail')).length>=3,'assess new rail contrast rather than vacuous pass');
  const hero=data.boxes.find(b=>b.sel==='.bp-hero'),oldHero=before.boxes.find(b=>b.sel==='.bp-hero');
  if(!dashboardHero)assert.ok(Math.abs((hero.h-data.heroUpperHeight)-(oldHero.h-before.heroUpperHeight))<.05,'hero height outside the approved upper panel is unchanged');
  }else assert.equal(view,'pages-disclosure','only the approved new disclosure lacks a historical equivalent');
  if(dashboardHero){
    const p=data.heroParts;
    assert.ok(p.title&&p.inside,'Store name and all instruments fit within the hero');
    assert.deepEqual(p.captions,['Channels','Video standards']);
    assert.equal(p.targets.length,6,'all channel and video destinations remain');
    assert.ok(p.targets.every(t=>t.width>=44&&t.height>=44&&t.border===0),'tile-free instruments with full tap targets');
  }
  if(floatingDock){
    const dock=data.boxes.find(b=>b.sel==='.botnav'),buttons=data.boxes.filter(b=>b.sel==='.botnav-btn');
    assert.ok(dock && data.dockRounded>=28,'floating dock renders with rounded corners');
    assert.ok(Math.abs(dock.x-11)<1&&Math.abs(dock.x+dock.w-(width-11))<1,'floating dock has both approved edge gaps');
    assert.ok(data.dockSafeBottom>=7&&Math.abs(dock.y+dock.h-(data.viewportHeight-data.dockSafeBottom))<1,'dock clears the safe bottom inset');
    assert.equal(buttons.length,4,'all four manager destinations remain');
    assert.ok(buttons.every(b=>b.h>=48&&b.w>=48&&b.x>=dock.x&&b.x+b.w<=dock.x+dock.w&&b.y>=dock.y&&b.y+b.h<=dock.y+dock.h),'dock targets fit with at least 48px of room');
    assert.ok(data.dockCards.length===buttons.length&&data.dockCards.every(b=>b.label.trim()&&b.inside),'all dock labels remain inside their targets');
    const pick=data.boxes.find(b=>b.sel==='.qpick');
    const oldPick=before?.boxes.find(b=>b.sel==='.qpick');
    assert.equal(!!pick,!!oldPick,'room picker presence matches the same historical view');
    if(pick){
      // This popup is positioned inside the dock's one-pixel side borders.
      assert.equal(pick.h,oldPick.h,'room picker height is unchanged');
      assert.ok(Math.abs(pick.x-dock.x-13)<1&&Math.abs(dock.x+dock.w-pick.x-pick.w-13)<1,'picker stays anchored to both dock edges');
      assert.ok(Math.abs(dock.y-pick.y-pick.h-7)<1,'picker clears the dock by its approved gap');
    }
    if(view==='performance')assert.ok(data.dockCards.every(b=>b.hittable),'all closed-menu dock buttons receive taps');
  }
  for(const c of data.colors)assert.ok(c.ratio>=4.5,`${c.sel} text contrast ${c.ratio}`);
  for(const c of data.borders)assert.ok(c.ratio>=3,`${c.sel} UI contrast ${c.ratio}`);
 }
}
try{
 for(const phase of ['before','after']){
  await page.goto(phase==='before'?'http://127.0.0.1:5180/':url);
  await page.locator('input[type="email"],input[autocomplete="username"]').fill('demo@sageonline.app');await page.locator('input[type="password"]').fill('x');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.locator('.bp-row').first().waitFor();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(1000);
  if(phase==='after')assert.ok(await pagesNav.hasPages(page),'new nav present on candidate only');
  for(const width of [320,390])for(const scale of [1,2]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(scale=>{document.documentElement.style.fontSize=`${16*scale}px`;document.querySelectorAll('.sect-chip').forEach(n=>{n.style.removeProperty('font-size');if(scale===2)n.style.fontSize=`${parseFloat(getComputedStyle(n).fontSize)*2}px`})},scale);
   await page.evaluate(()=>scrollTo(0,0));await capture(phase,width,scale,'performance');
   if(phase==='after'){
    await pagesNav.openPages(page);await pagesNav.geometry(page,{drawer:true});
    await capture(phase,width,scale,'pages-disclosure');await pagesNav.closePages(page);
   }

   for(const view of ['Rooms','More']){await page.locator('.botnav').getByRole('button',{name:view,exact:true}).click();await page.waitForTimeout(250);await capture(phase,width,scale,view.toLowerCase());await page.keyboard.press('Escape');}
  }
 }
 assert.deepEqual(errors,[]);
}finally{await writeFile('color-phone/evidence.json',JSON.stringify({engine,results,errors},null,2));await browser.close();}
