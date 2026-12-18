import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium,webkit}=await import(pathToFileURL(process.env.FEEL_PLAYWRIGHT||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'));
const engine=process.env.FEEL_BROWSER==='webkit'?webkit:chromium;
const b=await engine.launch(engine===chromium?{executablePath:process.env.FEEL_CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']}:{});
const dest=process.env.PROBE_EVIDENCE_DIR||'/tmp/sage-dashboard-evidence';
await mkdir(dest,{recursive:true});
const local=process.env.FEEL_URL||'http://127.0.0.1:5651/';
assert.match(local,/^http:\/\/127\.0\.0\.1:\d+\/?$/,'fixture must use local app');
try {
 for(const [width,at,month,prior,hasData] of [
  [390,'2026-12-18T20:00:00Z','November 2026','2026-11',true],
  [320,'2027-01-01T04:59:00Z','November 2026','2026-11',false],
  [390,'2027-01-01T05:00:00Z','December 2026','2026-12',true]
 ]){
  const c=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'America/Los_Angeles',serviceWorkers:'block'});
  const fakeUser='00000000-0000-4000-8000-000000000001';
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const exp=Math.floor(new Date(at).getTime()/1000)+3600;
  await c.route('http://127.0.0.1:5433/auth/v1/token?**',r=>r.fulfill({json:{access_token:b64({alg:'none',typ:'JWT'})+'.'+b64({sub:fakeUser,session_id:'11111111-1111-4111-8111-111111111111',exp})+'.x',token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'synthetic-refresh',user:{id:fakeUser,email:'demo@sageonline.app',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}}}));
  await c.route('**/rest/v1/profiles?**',async route=>{const response=await route.fetch();const value=await response.json();const f=x=>({...x,role:'manager',wants:'manager',onboarded:true,stores:['sage-demo']});await route.fulfill({response,json:Array.isArray(value)?value.map(f):f(value)});});
  await c.route('**/rest/v1/app_data?**',async route=>{
    if(route.request().method()!=='GET') return route.continue();
    const response=await route.fetch(), value=await response.json();
    const f=row=>{
      if(!row?.key?.startsWith('lpc:store:')||!Array.isArray(row.value?.roster))return row;
      const val=row.value, name='Fixture Returning';
      val.roster=[...val.roster,{id:'recap-returning',name,roleId:'sales'},{id:'recap-new',name:'Fixture New Hire',roleId:'sales'}];
      val.months={...val.months,[prior]:{stats:hasData?{'fixture returning':{internetUnits:2,deliveredPct:.2}}:{}}};
      return row;
    };
    await route.fulfill({response,json:Array.isArray(value)?value.map(f):f(value)});
  });
  const p=await c.newPage();let openings=0;
  await p.clock.setFixedTime(new Date(at));
  await p.addInitScript(()=>localStorage.setItem('lpc:last-view','sage-demo'));
  p.on('popup',()=>openings++);
  await p.goto(local);
  await p.locator('input[type=email],input[autocomplete=username]').fill('demo@sageonline.app');
  await p.locator('input[type=password]').fill('x');
  await p.getByRole('button',{name:'Sign in',exact:true}).click();
  const roundup=p.getByRole('button',{name:'Close the round-up'});
  await p.addLocatorHandler(roundup,async()=>roundup.click());
  const open=p.getByRole('button',{name:/Open recap/});
  await open.waitFor({timeout:20000});
  const standard=p.locator('.bp-weak-standard');
  await standard.waitFor();
  const sc=p.locator('.bp-dashboard-actions .sc-toggle'); await sc.waitFor();
  assert.equal(await sc.count(),1);
  assert.equal(await sc.evaluate(e=>getComputedStyle(e).color),'rgb(23, 59, 42)');
  await sc.click({timeout:7000}); assert.equal(await sc.getAttribute('aria-expanded'),'true');
  await sc.click({timeout:7000}); assert.equal(await sc.getAttribute('aria-expanded'),'false');
  if(at.startsWith('2026')) await p.locator('.bp-page').screenshot({path:join(dest,'Manager-Dashboard-candidate.png')});
  await open.click();
  const recap=p.getByRole('dialog',{name:'Month-end recap'});
  await recap.waitFor(); assert.match(await recap.innerText(),new RegExp(month));
  assert.equal(openings,0);
  if(hasData) {
    await recap.getByRole('button',{name:'Print all 1',exact:true}).waitFor();
    await p.keyboard.press('Shift+Tab'); assert.equal(await p.evaluate(()=>document.activeElement.textContent.trim()),'Print all 1');
    if(at.startsWith('2026')) await recap.screenshot({path:join(dest,'Manager-recap-candidate.png')});
  } else {
    assert.match(await recap.innerText(),/No associate reports/);
    assert.equal(await recap.getByRole('button',{name:/Print all/}).count(),0);
  }
  await p.keyboard.press('Escape');await recap.waitFor({state:'hidden'});
  assert.equal(await open.evaluate(e=>e===document.activeElement),true);
  console.log(width,at,month,hasData?'one eligible print':'empty state','launch/no auto-print/focus pass');
  await c.close();
 }
} finally {await b.close();}
