// Add shift's store-hours default, on a phone-sized screen. Fictional store, no network.
// Jorge approved it on 17 Dec: the confirmed opening time and eight hours after it, capped at closing,
// both editable. No guess on a closed day. A grid tap and an existing shift keep their own times.
import {mkdtemp,writeFile,symlink,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const repo=resolve(fileURLToPath(new URL('../..',import.meta.url))),dir=await mkdtemp(join(tmpdir(),'sage-new-shift-'));
const evidence=process.env.NEW_SHIFT_EVIDENCE||null;if(evidence)await mkdir(evidence,{recursive:true});
// Mounted the way the live editor mounts it: a local draft, not the synthetic preview.
// Opens at 9 through Friday 18 Dec and at 11 from Saturday 19 Dec. Sundays are closed.
const fixture=`import {mountMonthApp} from '/scripts/scheduler-performance/month-app-core.mjs';
const people=[{id:'sam',name:'Sam',roleId:'sales',start:0,end:24,off:[],maxHours:45},{id:'alex',name:'Alex',roleId:'sales',start:0,end:24,off:[],maxHours:45}];
const rule=(effective,open)=>({effective,open,close:20,minimum:1,capacity:8,useCapacity:false,closedDays:[0],holidays:{}});
const store={id:'fictional',name:'Fictional',timezone:'America/New_York',people,teams:[],memberships:[],rules:[rule('2014-01-01',9),rule('2026-12-19',11)],history:[]};
const day='2026-12-18',shift={storeId:store.id,personId:'sam',date:day,endDate:day,timezone:store.timezone,startMinute:655,endMinute:1135};
// Everyone's week is known, so the weekly-hours check can pass. Saturday leaves Alex open for the new shift.
const off={on:[],off:['sam','alex']},week={'2026-12-14':off,'2026-12-15':off,'2026-12-16':off,'2026-12-17':off,[day]:{on:['sam'],off:['alex'],shifts:[shift]},'2026-12-19':{on:[],off:['sam']}};
window.confirms=0;
mountMonthApp({root:document.querySelector('#one'),stores:[store],preview:false,localDraft:true,requireMaterializedSources:true,isCurrent:()=>true,strictHours:true,assignmentForDay:()=>null,explicitAssignmentForDay:d=>week[d]?{storeId:store.id,day:d,record:week[d]}:null,today:()=>day,embedded:true,keyTarget:document.querySelector('#one'),confirm:()=>{window.confirms++;return true;}});`;
let server,browser;
try{
 await symlink(join(repo,'scripts'),join(dir,'scripts'),'dir');
 await writeFile(join(dir,'index.html'),'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/scheduler-performance/planner.css"></head><body><div id="month-picker" popover></div><main id="one"></main><script type="module" src="/fixture.mjs"></script></body></html>');
 await writeFile(join(dir,'fixture.mjs'),fixture);
 server=await createServer({root:dir,configFile:false,logLevel:'silent',server:{host:'127.0.0.1',port:0,fs:{allow:[repo,dir]}}});await server.listen();
 const url=`http://127.0.0.1:${server.httpServer.address().port}/`;
 const pw=await import(process.env.FEEL_PLAYWRIGHT?pathToFileURL(process.env.FEEL_PLAYWRIGHT).href:'playwright');
 const engine=String(process.env.FEEL_BROWSER||'chromium').toLowerCase();if(!['chromium','webkit'].includes(engine))throw Error('FEEL_BROWSER must be chromium or webkit');
 browser=engine==='webkit'?await pw.webkit.launch():await pw.chromium.launch({args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,...(engine==='chromium'?{isMobile:true}:{})});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));process.on('exit',code=>{if(code)console.error('page errors:',errors);});
 await page.route('**/*',route=>new URL(route.request().url()).origin===url.slice(0,-1)?route.continue():route.abort());
 const shot=name=>evidence?page.screenshot({path:join(evidence,`${engine}-${name}.png`)}):null;
 await page.goto(url);await page.locator('#workspace').waitFor();
 // The planner opens on the month. The phone's Add shift works from the week, where a day is picked without a sheet.
 await page.locator('#workspace').click();await page.locator('#direct-add').waitFor();
 await page.locator('[data-view-switch]:visible').selectOption('week');await page.locator('#week-schedule').waitFor();
 const fields=async()=>({title:await page.locator('#shift-sheet h2').innerText(),start:await page.locator('#direct-start').inputValue(),end:await page.locator('#direct-end').inputValue()});
 const cancel=async()=>{await page.locator('#direct-cancel').click();await page.locator('#direct-start').waitFor({state:'detached'});};
 const addOn=async(day,name)=>{await page.locator(`[data-week-day="${day}"]`).first().click();await page.locator('#direct-add').click();await page.locator('#direct-start').waitFor();const value=await fields();await shot(name);return value;};
 const report=[];const check=(label,actual,expected)=>{assert.deepEqual(actual,expected,label);report.push(`ok ${label}`);};

 check('Add shift on Friday 18 Dec opens at 9:00 AM and ends at 5:00 PM',await addOn('2026-12-18','add-friday'),{title:'Add shift',start:'09:00',end:'17:00'});
 await cancel();
 check('Add shift on Saturday 19 Dec, the later opening, starts at 11:00 AM and ends at 7:00 PM',await addOn('2026-12-19','add-saturday'),{title:'Add shift',start:'11:00',end:'19:00'});
 // Both times stay editable.
 await page.locator('#direct-start').fill('11:30');await page.locator('#direct-end').fill('18:00');
 check('the default can be edited',{start:await page.locator('#direct-start').inputValue(),end:await page.locator('#direct-end').inputValue()},{start:'11:30',end:'18:00'});
 await cancel();
 check('Add shift on Sunday 20 Dec, a closed day, guesses nothing',await addOn('2026-12-20','add-sunday'),{title:'Add shift',start:'',end:''});
 await cancel();
 check('only the edited form asked before closing',await page.evaluate(()=>window.confirms),1);

 const existing=page.locator('[data-agenda-day="2026-12-18"][data-agenda-shift="sam"]').first();
 await page.locator('[data-week-day="2026-12-18"]').first().click();await existing.click();await page.locator('#direct-start').waitFor();
 check('the existing 10:55 AM to 6:55 PM shift opens with its own times',await fields(),{title:'Adjust shift',start:'10:55',end:'18:55'});
 await shot('adjust-existing');await cancel();

 const column=page.locator('.timeline-column[data-grid-day="2026-12-17"]').first();await column.scrollIntoViewIfNeeded();
 const box=await column.boundingBox();await page.mouse.click(box.x+box.width/2,box.y+Math.min(box.height-4,box.height*0.6));await page.locator('#direct-start').waitFor();
 const tapped=await fields();
 check('a grid tap keeps its own start and leaves the end empty',{title:tapped.title,hasStart:/^\d\d:\d\d$/.test(tapped.start),end:tapped.end},{title:'Add shift',hasStart:true,end:''});
 await cancel();

 await addOn('2026-12-19','apply-saturday');await page.locator('#direct-person').selectOption('alex');
 // One Save change button checks and saves in a single tap (fix 1). A problem stays in the form.
 await page.locator('#direct-save').click();await Promise.race([page.locator('#direct-start').waitFor({state:'detached'}),page.locator('#direct-error:not(:empty)').waitFor()]);
 check('the default saves without an error',await page.locator('#direct-error').count()?await page.locator('#direct-error').innerText():'','');
 check('the message names the saved shift',await page.locator('#message').innerText(),'Added Alex, 11:00 AM to 7:00 PM.');
 await page.locator('[data-week-day="2026-12-19"]').first().click();
 const added=page.locator('[data-agenda-day="2026-12-19"][data-agenda-shift="alex"]').first();
 check('Alex now works 11:00 AM to 7:00 PM on Saturday',[await added.getAttribute('data-start'),await added.getAttribute('data-end')],['660','1140']);
 const kept=page.locator('[data-agenda-day="2026-12-18"][data-agenda-shift="sam"]').first();
 check('Sam keeps 10:55 AM to 6:55 PM on Friday',[await kept.getAttribute('data-start'),await kept.getAttribute('data-end')],['655','1135']);
 await shot('after-apply');
 check('no page errors',errors,[]);
 console.log(`${engine}, 390 by 844\n${report.join('\n')}`);
} catch(error){if(evidence&&browser)for(const p of browser.contexts().flatMap(c=>c.pages()))await p.screenshot({path:join(evidence,`failure-${process.env.FEEL_BROWSER||'chromium'}.png`)}).catch(()=>{});throw error;} finally {await browser?.close();await server?.close();await rm(dir,{recursive:true,force:true});}
