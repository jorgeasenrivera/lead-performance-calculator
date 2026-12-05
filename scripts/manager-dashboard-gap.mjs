import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const engine = process.env.FEEL_BROWSER || 'chromium';
const browser = await { chromium, webkit }[engine].launch();
const url = 'http://127.0.0.1:5178/';
const out = process.env.GAP_EVIDENCE_DIR;
if (out) await mkdir(out, { recursive: true });

async function dashboard(width, mobile = false) {
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    localStorage.setItem('lpc:last-view', 'sage-demo');
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
    localStorage.setItem('lpc:roundup:sage-demo:' + day, '1');
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('input[type="email"],input[autocomplete="username"]').fill('demo@sageonline.app');
  await page.locator('input[type="password"]').fill('x');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('.sage-page-pinned[aria-current="page"]').filter({ hasText: /^Dashboard$/ }).waitFor();
  await page.locator('html:is(.sage-cover-active,.sage-assemble,.refresh-hold)').waitFor({ state: 'detached' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // The page itself can still be translating into place after the sign-in shell settles.
    const nodes = ['.page', '.board-page', '.s2-hero.s2-hasrail', '.bp-hero', '.sage-pages-nav'];
    const finite = nodes.flatMap(selector => document.querySelector(selector)?.getAnimations() || [])
      .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime));
    await Promise.allSettled(finite.map(animation => animation.finished));
  });
  return { context, page };
}

function geometry(page) {
  return page.evaluate(() => {
    const box = selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r && { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      bar: box('.topbar'), rail: box('.sage-pages-rail'),
      hero: box('.board-page .s2-hero, .board-page .bp-hero'),
      search: box('.search-top .search-input'),
    };
  });
}

try {
  for (const width of [1200, 1536, 1920]) {
    const { page, context } = await dashboard(width);
    try {
      const g = await geometry(page);
      console.log(engine + ' ' + width + ': ' + JSON.stringify(g));
      if (out) await page.screenshot({ path: out + '/before-assert-' + width + '.png' });
      assert.ok(g.hero && g.search, 'store hero and associate search are visible');
      assert.ok(g.scrollWidth <= g.width + 1, 'desktop does not overflow');
      assert.ok(g.search.left > g.rail.right + 20, 'search has its own space beside Pages');
      assert.ok(Math.abs((g.search.top + g.search.bottom - g.rail.top - g.rail.bottom) / 2) <= 3, 'search is centered on the Pages row');
      assert.ok(g.hero.top - g.rail.bottom >= 12 && g.hero.top - g.rail.bottom <= 20, 'hero has the intended gap below the row');
      const search = page.getByRole('searchbox', { name: 'Search associates' });
      const pages = page.getByRole('button', { name: 'Pages', exact: true });
      await pages.focus();
      await page.keyboard.press('Tab');
      assert.equal(await search.evaluate(n => n === document.activeElement), true, 'keyboard order stays Pages then search');
      await search.click();
      await search.fill('No fictional match at all');
      assert.equal(await search.inputValue(), 'No fictional match at all');
      await page.getByRole('button', { name: 'Clear search' }).click();
      assert.equal(await search.inputValue(), '');
      await pages.click();
      assert.equal(await pages.getAttribute('aria-expanded'), 'true');
      await pages.press('Escape');
      assert.equal(await pages.getAttribute('aria-expanded'), 'false');
      await search.blur();
      if (out && width === 1536) await page.screenshot({ path: out + '/desktop.png' });
    } finally { await context.close(); }
  }
  const narrow = await dashboard(1024);
  try {
    const g = await geometry(narrow.page);
    assert.ok(g.search.top >= g.rail.bottom, 'narrow desktop keeps the separate search row');
  } finally { await narrow.context.close(); }

  const mobile = await dashboard(390, true);
  try {
    const { page } = mobile;
    const trigger = page.getByRole('button', { name: 'Search associates' });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await trigger.click();
    const search = page.getByRole('searchbox', { name: 'Search associates' });
    await search.waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await search.waitFor({ state: 'hidden' });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    if (out) await page.screenshot({ path: out + '/phone.png' });
    console.log(engine + ': narrow desktop and phone search passed');
  } finally { await mobile.context.close(); }
} finally { await browser.close(); }
