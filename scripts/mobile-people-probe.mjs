import assert from "node:assert/strict";
const { chromium, webkit } = await import(process.env.PEOPLE_PLAYWRIGHT || "playwright");

const engine = process.env.FEEL_BROWSER || "chromium";
const path = process.env.FEEL_EXECUTABLE;
const browser = await ({ chromium, webkit }[engine]).launch(path ? { executablePath: path } : {});
const url = new URL(process.env.FEEL_URL || "http://127.0.0.1:4179");
assert.equal(url.hostname, "127.0.0.1", "probe only accepts a local fixture");
const mock = "http://127.0.0.1:5433";
const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()).slice(0, 7);

try {
  for (const [width, scale] of [[390, 100], [320, 200]]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    const writes = [], errors = [], rosterReads = [];
    await context.route("**/*", (route) => {
      const req = route.request(), at = new URL(req.url());
      if (at.hostname !== "127.0.0.1") return route.abort();
      if (at.pathname === "/api/link-person" || (at.pathname === "/rest/v1/profiles" && at.searchParams.has("order"))) rosterReads.push(at.pathname);
      if (at.pathname.startsWith("/rest/") && !["GET", "HEAD", "OPTIONS"].includes(req.method())) { writes.push({path:at.pathname,method:req.method(),key:req.postDataJSON()?.key}); return route.abort(); }
      return route.continue();
    });
    await context.route(mock + "/rest/v1/profiles?**", async route => {
      if (new URL(route.request().url()).searchParams.has("order")) rosterReads.push("/rest/v1/profiles");
      const response = await route.fetch(), d = await response.json();
      const p = x => ({ ...x, role: "admin", wants: "manager", onboarded: true, stores: ["sage-demo", "people-demo-2"] });
      await route.fulfill({ response, json: Array.isArray(d) ? d.map(p) : p(d) });
    });
    await context.route(mock + "/rest/v1/app_data?**", async route => {
      if (route.request().method() !== "GET") return route.fallback();
      const u = route.request().url(), second = u.includes("people-demo-2");
      const response = await route.fetch({ url: second ? u.replaceAll("people-demo-2", "sage-demo") : u });
      const d = await response.json();
      const amend = row => {
        if (row?.key === "lpc:config:v2" && Array.isArray(row?.value?.stores)) return { ...row, value: { ...row.value,
          stores: [...row.value.stores, { ...row.value.stores[0], id: "people-demo-2", name: "People Demo Two" }],
          standards: { ...row.value.standards, "people-demo-2": row.value.standards?.["sage-demo"] },
        } };
        if (!/^lpc:store:sage-demo:v[12]$/.test(row?.key || "") || !row?.value?.months) return row;
        const storeId = second ? "people-demo-2" : "sage-demo", v = row.value, current = v.months[month] || {};
        const roster = [
          ...v.roster,
          { id: "split-" + storeId, name: "Split Example", roleId: "service", status: "active" },
          { id: "not-on-board", name: "Split Example Admin", roleId: "manager", status: "active" },
          { id: "no-figures", name: "No Figures Example", roleId: "sales", status: "active" },
        ];
        return { ...row, key: second ? row.key.replace("sage-demo", storeId) : row.key, value: { ...v, __storeId: storeId, roster,
          months: { ...v.months, [month]: { ...current, stats: { ...current.stats,
            "split example": { serviceUnits: second ? 2 : 0.5, opps: second ? 19 : 4, apptVideoDayPct: 0.25 },
            "split example admin": { serviceUnits: 70 },
          } } },
        } };
      };
      await route.fulfill({ response, json: Array.isArray(d) ? d.map(amend) : amend(d) });
    });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("lpc:last-view", "sage-demo"));
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url.href);
    await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
    await page.locator("input[type=password]").fill("x");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.locator(".bp-row").first().waitFor();
    await page.locator("html:is(.sage-cover-active,.sage-assemble,.refresh-hold)").waitFor({ state: "detached" });
    if (scale > 100) await page.addStyleTag({ content: `html{font-size:${scale}%!important}` });
    const openPeople = async () => {
      const people = page.getByRole("button", { name: "People", exact: true });
      if (!(await people.count())) await page.getByRole("button", { name: "More", exact: true }).last().click();
      await people.last().click();
      await page.getByRole("searchbox", { name: "Search associates" }).waitFor();
    };
    await page.waitForTimeout(500);
    rosterReads.length = 0;
    writes.length = 0; // Sign-in may write existing app bookkeeping to the mock.
    await openPeople();
    const people = page.locator(".mp-people"), search = people.getByRole("searchbox");
    await people.getByRole("heading", { name: /^Sales Associate/ }).waitFor();
    await people.getByRole("heading", { name: /^Service to Sales/ }).waitFor();
    assert.ok(await people.getByRole("button", { name: /No Figures Example.*Sales not reported/ }).count());
    assert.equal(await page.getByText("Add person", { exact: true }).count(), 0);
    await search.fill("split example");
    const row = people.locator(".mp-people-row");
    assert.equal(await row.count(), 1);
    assert.match(await row.innerText(), /Split Example/);
    assert.equal(await row.locator(".mp-people-units").innerText(), "0.5");
    assert.ok(await row.locator(".mp-people-usage").count(), "actual lead usage");
    await row.click();
    const card = page.getByRole("dialog", { name: "Split Example", exact: true });
    await card.waitFor();
    assert.equal(await card.locator(".ac-sold strong").innerText(), "0.5");
    await card.getByRole("button", { name: "Close", exact: true }).click();
    await card.waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.matches(".mp-people-row"));
    assert.ok(await people.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "People viewport");
    assert.deepEqual(rosterReads, [], "performance does not open roster-specific reads");
    await people.getByRole("button", { name: "Roster", exact: true }).click();
    await people.getByRole("button", { name: "Add person", exact: true }).waitFor();
    for (let i = 0; !rosterReads.length && i < 30; i++) await page.waitForTimeout(100);
    assert.ok(rosterReads.length, "Roster still requests account details");
    await people.getByRole("button", { name: "Associates", exact: true }).click();
    assert.equal(await search.inputValue(), "split example");
    assert.deepEqual(writes, []);
    await page.locator("select.view-select").selectOption("people-demo-2");
    await page.waitForFunction(() => document.querySelector("select.view-select")?.value === "people-demo-2");
    if (!await search.count()) await openPeople();
    await search.waitFor();
    assert.equal(await search.inputValue(), "", "store switch clears first-store search");
    assert.equal(await card.count(), 0);
    await search.fill("split example");
    await page.waitForFunction(() => document.querySelector(".mp-people-units")?.textContent === "2");
    assert.equal(await row.count(), 1);
    await row.click();
    await card.waitFor();
    assert.equal(await card.locator(".ac-sold strong").innerText(), "2");
    await card.getByRole("button", { name: "Close", exact: true }).click();
    await card.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    if (process.env.PEOPLE_SHOT && width === 390) {
      await search.fill("");
      await page.screenshot({ path: process.env.PEOPLE_SHOT });
    }
    console.log(`${engine} ${width}px/${scale}%: grouped search, half credit, card focus, separate Roster, isolated store switch`);
    await context.close();
  }
} finally {
  await browser.close();
}
