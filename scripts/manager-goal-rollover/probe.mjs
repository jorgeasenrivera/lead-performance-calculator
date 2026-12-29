import assert from 'node:assert/strict';
import { createServer } from 'vite';
const { chromium, webkit } = await import(process.env.SAGE_PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({
  optimizeDeps: { entries: ["index.html"] },
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'manager-goal-rollover-fixture',
    enforce: 'pre',
    transform(source, id) {
      if (id.endsWith('/src/Manager.jsx')) return source + '\nexport { StoreWizard, saveMonthGoal };\n';
    },
  }],
});
await server.listen();
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
try {
const baseline=process.argv.includes('--baseline');
for(const type of [chromium,webkit]){
 const browser=await type.launch({executablePath:type===chromium?process.env.SAGE_CHROMIUM:process.env.SAGE_WEBKIT});
 try{
  const page=await browser.newPage({reducedMotion:"reduce"});
  page.on('pageerror',e=>console.error(e.message));
  const before=new Date('2027-01-01T04:59:59Z'), after=new Date('2027-01-01T05:00:01Z');
  async function open(query){await page.clock.setFixedTime(before); await page.goto(origin+'/scripts/manager-goal-rollover/rollover.html?'+query+(baseline?'&baseline':''));}
  for(const surface of ['hero','compact']){
   await open(surface+"&nojan");

   await page.locator(surface==='hero'?'.s2-goalask':'.bp-l2').click({timeout:20000});
   const input=page.getByRole('spinbutton',{name:surface==='hero'?'Units to deliver this month':'Units goal for the month',exact:true});
   await input.fill('290',{timeout:20000});
   await page.clock.setFixedTime(after);
   await page.getByRole('button',{name:surface==='hero'?'Set':'Set the goal',exact:true}).click({timeout:20000});
   if(baseline){
     assert.equal(await page.evaluate(()=>window.saved.audit.action),'Set the monthly unit goal');
     assert.equal(await page.evaluate(()=>window.saved.draft.stores[0].goal.byMonth['2027-01']),290);
     continue;
   }
   await page.getByRole('status').filter({hasText:'The month changed'}).waitFor({timeout:20000});
   assert.equal(await input.inputValue(),'290');
   assert.equal(await page.evaluate(()=>window.saved),undefined);
  }
  for(const surface of ['hero','compact']){
   await open(surface+'&filled&nojan');
   const opener=page.locator(surface==='hero'?'.s2-goaledit':'.bp-l2');
   await opener.waitFor();
   await page.clock.setFixedTime(after);
   await opener.click();
   const input=page.getByRole('spinbutton',{name:surface==='hero'?'Units to deliver this month':'Units goal for the month',exact:true});
   if(baseline){
    if(surface==='hero') assert.equal(await input.inputValue(),'282');
    else {
     assert.equal(await input.getAttribute('placeholder'),'85');
     assert.equal(await page.evaluate(()=>window.saved),undefined);
     continue;
    }
    await page.getByRole('button',{name:'Set',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.saved.draft.stores[0].goal.byMonth['2027-01']),282);
   }else{
    await page.getByRole('status').filter({hasText:'The month changed'}).waitFor();
    assert.equal(await input.count(),0);
    assert.equal(await page.evaluate(()=>window.saved),undefined);
    await page.locator(surface==='hero'?'.s2-goalask':'.bp-l2').click();
    assert.equal(await input.inputValue(),'');
    assert.notEqual(await input.getAttribute('placeholder'),'282');
    assert.equal(await page.evaluate(()=>window.saved),undefined);
   }
  }
  for(const filled of [false,true]){
    await open(filled?'filled':'');
    const grace=page.getByRole('spinbutton',{name:'Grace days',exact:true});
    await grace.fill('13');
    await page.clock.setFixedTime(after);
    await page.getByRole('button',{name:'Save changes'}).click();
    if(baseline){
      assert.equal(await page.evaluate(()=>window.saved.goal.byMonth['2027-01']),filled?282:undefined);
    }else{
      assert.equal(await page.evaluate(()=>window.saved),undefined);
      assert.equal(await grace.inputValue(),'13');
      await page.getByText('Reopen store settings for the new month before saving.',{exact:false}).waitFor();
    }
  }
  await open('');
  await page.getByRole('spinbutton',{name:'Grace days',exact:true}).fill('13');
  await page.getByRole('button',{name:'Save changes'}).click();
  assert.equal(await page.evaluate(()=>window.saved.graceDays),13);
  assert.deepEqual(await page.evaluate(()=>window.saved.goal),baseline?{pct:100,byMonth:{'2027-01':325}}:undefined);
  await open('hero');
  await page.locator('.s2-goalask').click();
  await page.getByRole('spinbutton',{name:'Units to deliver this month'}).fill('290');
  await page.getByRole('button',{name:'Set',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.saved.draft.stores[0].goal.byMonth),{'2026-12':290,'2027-01':325});
  assert.equal(await page.evaluate(()=>window.saved.audit.action),'Set the monthly unit goal');
  await open('filled');
  await page.getByRole('spinbutton',{name:'Goal (units)'}).fill('');
  await page.getByRole('button',{name:'Save changes'}).click();
  assert.deepEqual(await page.evaluate(()=>window.saved.goal.byMonth),{'2027-01':325});
  await open('filled');
  await page.getByRole('spinbutton',{name:'Goal (units)'}).fill('290');
  await page.evaluate(()=>window.refreshGoalMap());
  await page.getByRole('button',{name:'Save changes'}).click();
  assert.deepEqual(await page.evaluate(()=>window.saved.goal.byMonth),{'2026-12':290,'2027-01':baseline?325:350});
  await open('filled');
  await page.evaluate(()=>{window.result=window.testHeld()});
  await page.waitForFunction(()=>!!window.release);
  assert.equal(await page.evaluate(async()=>{window.release(true);return window.result}),true);
  assert.equal(await page.evaluate(()=>window.saved.audit.action),'Changed the monthly unit goal');
  await open('filled');
  await page.evaluate(()=>{window.result=window.testHeld()});
  await page.waitForFunction(()=>!!window.release);
  await page.clock.setFixedTime(after);
  assert.equal(await page.evaluate(async()=>{window.release(true);return window.result}),baseline);
  if(baseline)assert.equal(await page.evaluate(()=>window.saved.draft.stores[0].goal.byMonth['2026-12']),290);
  else assert.equal(await page.evaluate(()=>window.saved),undefined);
  console.log(type.name(),'hero, compact, first save, intentional clear and held confirmation passed');
 }finally{await browser.close()}
}
} finally { await server.close(); }
