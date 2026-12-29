// Run the fictional manager mock on 5433 and Vite dev with the mock URL
// and key. Point FEEL_URL at that loopback app and FEEL_PLAYWRIGHT at the
// installed Playwright module. FEEL_BROWSER selects the browser.
// For WebKit run each RECAP_CASE (0–2) in a fresh process.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium,webkit}=await import(pathToFileURL(process.env.FEEL_PLAYWRIGHT||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'));
const engine=process.env.FEEL_BROWSER==='webkit'?webkit:chromium;
const b=await engine.launch(engine===chromium?{executablePath:process.env.FEEL_CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']}:{executablePath:process.env.SAGE_WEBKIT});
const dest=process.env.PROBE_EVIDENCE_DIR||'/tmp/sage-recap-print-month-evidence';
await mkdir(dest,{recursive:true});
const local=process.env.FEEL_URL||'http://127.0.0.1:5651/';
assert.match(local,/^http:\/\/127\.0\.0\.1:\d+\/?$/,'fixture must use local app');
try {
 for(const [at,month,hold,units,goal,legacyHeading] of [
  ['2027-01-01T05:15:00Z','December 2026',null,12,16,'November'],
  ['2027-01-01T05:15:00Z','December 2026','2027-02-01T08:15:00Z',12,16,'January'],
  ['2026-12-18T20:00:00Z','November 2026',null,7,20,'November']
 ].filter((_,index)=>process.env.RECAP_CASE==null || index===Number(process.env.RECAP_CASE))){
  const width=390;
  const c=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'America/Los_Angeles',serviceWorkers:'block'});
  const fakeUser='00000000-0000-4000-8000-000000000001';
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const exp=Math.floor(new Date(at).getTime()/1000)+90*86400;
  await c.route('http://127.0.0.1:5433/auth/v1/token?**',r=>r.fulfill({json:{access_token:b64({alg:'none',typ:'JWT'})+'.'+b64({sub:fakeUser,session_id:'11111111-1111-4111-8111-111111111111',exp})+'.x',token_type:'bearer',expires_in:7776000,expires_at:exp,refresh_token:'synthetic-refresh',user:{id:fakeUser,email:'demo@sageonline.app',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}}}));
  await c.route('**/rest/v1/profiles?**',async route=>{const response=await route.fetch();const value=await response.json();const f=x=>({...x,role:'manager',wants:'manager',onboarded:true,stores:['sage-demo']});await route.fulfill({response,json:Array.isArray(value)?value.map(f):f(value)});});
  await c.route('**/rest/v1/app_data?**',async route=>{
    if(route.request().method()!=='GET') return route.continue();
    const response=await route.fetch(), value=await response.json();
    const f=row=>{
      if(!row?.key?.startsWith('lpc:store:')||!Array.isArray(row.value?.roster))return row;
      const val=row.value, name='Fixture Returning';
      val.roster=[...val.roster,{id:'recap-returning',name,roleId:'sales'},{id:'recap-new',name:'Fixture New Hire',roleId:'sales'}];
      val.months={
        '2026-11':{stats:{'fixture returning':{internetUnits:7,deliveredPct:.2}}},
        '2026-12':{stats:{'fixture returning':{internetUnits:12,deliveredPct:.2}}},
        '2025-12':{stats:{'fixture returning':{internetUnits:99,deliveredPct:.2}}}
      };
      val.goals={...val.goals,'recap-returning':{byMonth:{'2026-11':20,'2026-12':16,'2025-12':99}}};
      return row;
    };
    await route.fulfill({response,json:Array.isArray(value)?value.map(f):f(value)});
  });
  const p=await c.newPage();
  await p.clock.setFixedTime(new Date(at));
  await p.addInitScript(()=>{
    localStorage.setItem('lpc:last-view','sage-demo');
    window.captures=[];
    window.open=()=>{
      const record={html:'',prints:0};
      window.captures.push(record);
      return {document:{open(){},write(html){record.html=html},close(){}},focus(){},print(){record.prints++}};
    };
  });
  await p.goto(local);
  await p.locator('input[type=email],input[autocomplete=username]').fill('demo@sageonline.app');
  await p.locator('input[type=password]').fill('x');
  await p.getByRole('button',{name:'Sign in',exact:true}).click();
  const roundup=p.getByRole('button',{name:'Close the round-up'});
  await p.addLocatorHandler(roundup,async()=>roundup.click());
  const open=p.getByRole('button',{name:/Open recap/});
  await open.click({timeout:30000});
  const recap=p.getByRole('dialog',{name:'Month-end recap'});
  await recap.waitFor();
  assert.match(await recap.innerText(),new RegExp(month));
  assert.equal(await p.evaluate(()=>window.captures.length),0);
  if(hold) await p.clock.setFixedTime(new Date(hold));
  await recap.getByRole('button',{name:'Print all 1',exact:true}).click();
  await p.waitForFunction(()=>window.captures[0]?.prints===1,null,{timeout:12000});
  const result=await p.evaluate(()=>{
    const doc=new DOMParser().parseFromString(window.captures[0].html,'text/html');
    return {heading:doc.querySelector('.kick')?.textContent,goal:doc.querySelector('.goal b')?.textContent,
      units:doc.querySelector('.big b')?.textContent,mast:doc.querySelector('.mast')?.textContent, count:window.captures.length, html:window.captures[0].html};
  });
  assert.equal(result.count,1);
  assert.equal(result.heading,(process.env.BASELINE?legacyHeading:month.split(' ')[0])+' Review');
  assert.equal(result.goal,String(goal));
  assert.equal(result.units,String(units));
  const defaultHeading=await p.evaluate(async()=>{
    const {printMonthEndRecap}=await import('/src/Manager.jsx');
    const {sheet}=printMonthEndRecap({store:{name:'Fictional'},a:{name:'Direct fixture'},stats:{internetUnits:7},
      ev:null,mtd:{apptShowed:0},base:{},ratios:{},goalLast:20,returnHtml:true});
    return new DOMParser().parseFromString(sheet,'text/html').querySelector('.kick').textContent;
  });
  assert.equal(defaultHeading,legacyHeading+' Review');
  const {writeFile}=await import('node:fs/promises');
  await writeFile(join(dest,`${engine.name()}-${units}-${hold?'held':'same'}.html`),result.html);
  console.log(engine.name(),at,hold||'immediate',result.heading,result.mast);
  if (process.env.RECAP_CASE==null) { await p.close();await c.close(); }
 }
} finally {await b.close();}
