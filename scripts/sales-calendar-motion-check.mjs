import assert from "node:assert/strict";

// Synchronous layout snapshots at the React commit boundary keep the test
// independent of frame rate and of the length of the settle token.
export async function checkCalendarMotion(page, reduced) {
  const result = await page.evaluate(async () => {
    const root = document.querySelector(".sc-page");
    const snapshot = async index => {
      const buttons = root.querySelectorAll(".sc-segments button");
      buttons[index].click();
      await Promise.resolve();
      const old = root.querySelector(".sc-base");
      const transfer = root.querySelector(".sc-transfer");
      const thumb = root.querySelector(".sc-segments i");
      const motion = transfer?.getAnimations().length > 0;
      const sliding = thumb.getAnimations().length > 0;
      let blocked = true;
      if (old) {
        const candidate = old.querySelector("button");
        const before = root.querySelector(".sc-body > :not(.sc-base) .sc-selected").textContent;
        candidate.focus();
        candidate.click();
        blocked = old.inert && old.hasAttribute("inert") && old.getAttribute("aria-hidden")==="true"
          && !old.contains(document.activeElement) && !root.querySelector(".sc-detail");
        await Promise.resolve();
        blocked &&= before === root.querySelector(".sc-body > :not(.sc-base) .sc-selected").textContent;
      }
      return { motion, sliding, blocked, old:!!old };
    };
    // Reverse before the outgoing animation can resolve. Then immediately
    // reverse again, so a stale completion could accidentally commit Month.
    const forward = await snapshot(0);
    await snapshot(1);
    await snapshot(0);
    return forward;
  });
  assert.deepEqual(result, {motion:!reduced, sliding:!reduced, blocked:true, old:!reduced});
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".sc-body > div").count(),1);
  assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Week");
  const reverse = await page.evaluate(async () => {
    const root = document.querySelector(".sc-page");
    const buttons = root.querySelectorAll(".sc-segments button");
    buttons[1].click();
    await Promise.resolve();
    const old = root.querySelector(".sc-base");
    if (!old) return null;
    const day = old.querySelector(".stw-week-head button");
    day.focus();
    day.click();
    return old.inert && !old.contains(document.activeElement);
  });
  assert.equal(reverse,reduced ? null : true);
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-body > div").count(),1);
  assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Month");
}
