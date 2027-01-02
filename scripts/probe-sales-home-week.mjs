import assert from 'node:assert/strict';
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args: ["--no-sandbox", "--no-proxy-server"],
});
const dir = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-sales-home-week";
await mkdir(dir, { recursive: true });
try {
 for(const width of [390,320]){
  const errors=[];
  const c=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'America/New_York'});
  await c.route("**/rest/v1/app_data?**", async route => {
    const res = await route.fetch();
    const body = await res.json().catch(() => null);
    const withGoal = row => row?.value?.storeId === "sage-demo" && row?.value?.goals
      ? { ...row, value: { ...row.value, goals: { "dev okonjo": 20 }, off: { "dev okonjo": ["2026-12-19"] } } } : row;
    return res.ok() && body ? route.fulfill({ response:res, json:Array.isArray(body) ? body.map(withGoal) : withGoal(body) }) : route.fulfill({ response:res });
  });
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(24000);
  await p.clock.setFixedTime(new Date('2026-12-18T16:00:00Z'));
  await p.addInitScript(()=>localStorage.setItem('lpc:last-view','sage-demo'));
  await p.goto('http://127.0.0.1:5590/');
  await p.locator('input[type=email],input[autocomplete=username]').fill('demo@sageonline.app');
  await p.locator('input[type=password]').fill('x');await p.getByRole('button',{name:'Sign in',exact:true}).click();
  await p.addLocatorHandler(p.getByRole('button',{name:'Close the round-up'}),async x=>x.click());
  const strip=p.locator('.sh-week-scroll');await strip.waitFor();
  await p.evaluate(()=>document.fonts.ready);
  const award = p.getByRole("button", { name: "Back to work", exact: true });
  await award.waitFor();
  assert.equal(await award.evaluate(el => el === document.activeElement), true);
  await p.keyboard.press('Enter');
  await award.waitFor({ state: "detached" });
  const afterDismiss = await p.evaluate(() => document.activeElement.tagName);
  console.log("Immediately after dismissal", afterDismiss);
  assert.notEqual(afterDismiss, "BODY");
  await p.keyboard.press('Tab');
  const next = await p.evaluate(() => {
    const el = document.activeElement;
    return { tag: el.tagName, label: el.getAttribute('aria-label'), inert: Boolean(el.closest('[inert]')) };
  });
  assert.notEqual(next.tag, 'BODY');
  assert.equal(next.inert, false);
  console.log('Keyboard dismissal next Tab', JSON.stringify(next));
  const visible=()=>strip.evaluate(el=>{const b=el.getBoundingClientRect();return [...el.querySelectorAll('button')].filter(x=>{const r=x.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1}).map(x=>x.getAttribute('aria-label'));});
  const week=await visible(); assert.equal(week.length,7,JSON.stringify(week));assert.match(week[0],/December 13/);assert.match(week[6],/December 19/);
  assert.equal(await p.locator('.sh-week-day[aria-current=date]').textContent(),'Fri18');
  assert.match(await p.locator(".sh-pace-title").innerText(), /Goal 20/);
  assert.match(await p.locator('.sh-pace path.pace').getAttribute('d'), /^M[^L]+L[^L]+$/);
  const todayTile = p.locator('.sh-week-day[aria-current="date"]');
  assert.equal(await p.locator('.sh-week-tools, .sh-week-open').count(), 0);
  assert.equal(await todayTile.getAttribute('aria-haspopup'), 'dialog');
  assert.ok((await todayTile.boundingBox()).height >= 57);
  await todayTile.focus();
  assert.equal(await todayTile.evaluate(el => el === document.activeElement), true);
  await p.keyboard.press('Enter');
  await p.getByRole('button',{name:'Next month'}).waitFor();
  assert.match(await p.locator('.sc-days button[aria-pressed=true]').getAttribute('aria-label'),/December 18/);
  await p.getByRole('button',{name:'Next month'}).click();
  assert.match(await p.locator('.sc-tools').innerText(),/January 2027/);
  assert.match(await p.locator('.sc-selected').innerText(),/No shift data/);
  await p.getByRole('button',{name:'Home',exact:true}).click();
  await strip.evaluate(el=>el.scrollLeft+=el.clientWidth);await p.waitForTimeout(200);
  const future=await visible();assert.equal(future.length,7); assert.match(future[0],/December 20/);
  await p.getByRole('button',{name:future[2],exact:true}).click();
  assert.match(await p.locator('.sc-days button[aria-pressed=true]').getAttribute('aria-label'),/December 22/);
  await p.screenshot({path:`${dir}/calendar-${engine.name()}-${width}.png`});
  await p.getByRole('button',{name:'Home',exact:true}).click();
  await strip.evaluate(el=>el.scrollLeft-=el.clientWidth);await p.waitForTimeout(200);
  await p.getByRole('button',{name:'Position',exact:true}).click();assert.equal(await p.getByRole('button',{name:'Position',exact:true}).getAttribute('aria-pressed'),'true');assert.match(await p.locator('.sh-position').innerText(),/leaderboard position/i);
  await p.getByRole('button',{name:'Pace',exact:true}).click();
  await p.getByRole('button',{name:'Closing detail'}).click();await p.getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await p.locator('.sh-hero-panel:not([inert]) .mc-hero').count(),1);
  await p.screenshot({path:`${dir}/home-${engine.name()}-${width}.png`});
  assert.deepEqual(errors,[]);
  console.log(engine.name(),width,'PASS current week, scroll, selected calendar day, next month, no shift data, Position, Pace, Closing Rates');
  await c.close();
 }
} finally {await browser.close();}
