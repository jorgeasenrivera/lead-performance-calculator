"""Run with the Sales mock on 5433 and the Vite fixture on 5594."""
import os
import json
from urllib.request import Request, urlopen
from datetime import datetime
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

with urlopen("http://127.0.0.1:5433/rest/v1/floor_public?store=eq.sage-demo") as response:
    business_day = json.load(response)[0]["id"].split(":")[1]

def assert_light(page, selector, property_name, moving):
    light = page.locator(selector).first
    expect(light).to_be_visible()
    page.wait_for_function(
        "(args) => Boolean(document.querySelector(args[0])?.style[args[1]])",
        arg=[selector, property_name],
    )
    values = light.evaluate("""async (el, name) => {
        const samples = [];
        for (let i = 0; i < 16; i++) {
            samples.push(el.style[name]);
            await new Promise(resolve => setTimeout(resolve, 80));
        }
        return samples;
    }""", property_name)
    assert (len(set(values)) > 1) == moving, (selector, moving, values)


# A full fictional Phone Line exposes the cord; a seated account cannot.
with urlopen("http://127.0.0.1:5433/rest/v1/queue_public?store=eq.sage-demo") as response:
    queue = json.load(response)[0]
with urlopen("http://127.0.0.1:5433/rest/v1/floor_people") as response:
    linked_person = json.load(response)[0]["person_id"]
queue_data = queue["data"]
assert any(row["id"] == linked_person and row["status"] == "waiting" for row in queue_data["line"])
queue_data["stations"] = {
    str(n): {"id": f"fixture-desk-{n}", "label": f"Fixture {n}", "at": business_day + "T15:00:00Z"}
    for n in range(1, 7)
}
queue_data["offers"] = {}
with urlopen(Request("http://127.0.0.1:5433/rest/v1/queue_public?id=eq." + queue["id"],
                     json.dumps({"data": queue_data, "updated_at": datetime.now().astimezone().isoformat()}).encode(),
                     {"content-type": "application/json"}, method="PATCH")):
    pass

engine = os.getenv("FEEL_BROWSER", "chromium")
evidence = Path(os.getenv("PROBE_EVIDENCE_DIR", "/tmp/sage-motion-proof"))
evidence.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    launch = {}
    if engine == "chromium" and os.getenv("FEEL_CHROME"):
        launch["executable_path"] = os.environ["FEEL_CHROME"]
    browser = getattr(pw, engine).launch(**launch)
    for width, scale, denied in [(320, 100, False), (320, 200, False),
                                 (390, 100, False), (390, 200, False),
                                 (390, 200, True)]:
        page = browser.new_page(viewport={"width": width, "height": 844},
                                is_mobile=True, has_touch=True, reduced_motion="no-preference",
                                timezone_id="America/New_York", service_workers="block")
        page.set_default_timeout(10000)
        page.clock.set_fixed_time(datetime.fromisoformat(business_day + "T16:00:00+00:00"))
        page.add_init_script("""localStorage.setItem('lpc:last-view','sage-demo');""")
        if denied:
            page.add_init_script("""const write = Storage.prototype.setItem;
                Storage.prototype.setItem = function(key, value) {
                    if (key.startsWith('lpcf:pref:reduce-motion:')) throw Error('storage denied');
                    return write.call(this, key, value);
                };""")
        page.goto("http://127.0.0.1:5594/")
        page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app")
        page.locator("input[type=password]").fill("x")
        page.get_by_role("button", name="Sign in", exact=True).click()
        for name in ("Close the round-up", "Back to work"):
            page.add_locator_handler(page.get_by_role("button", name=name, exact=True), lambda item: item.click())
        opener = page.get_by_role("button", name="You and help")
        opener.click()
        settings = page.get_by_role("dialog", name="Settings")
        toggle = settings.get_by_role("switch", name="Reduce Motion")
        haptics = settings.get_by_role("switch", name="Haptics")
        original_haptics = haptics.get_attribute("aria-checked")
        if scale == 200:
            settings.evaluate("""sheet => {
                for (const el of sheet.querySelectorAll('.mc-set-row > span:not(.ic):not(.mc-sw)')) {
                    el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * 2) + 'px';
                }
            }""")
        expect(toggle).to_have_attribute("aria-checked", "false")
        expect(page.locator("[data-sales-motion-root]")).to_have_count(0)
        toggle.click()
        expect(toggle).to_have_attribute("aria-checked", "true")
        expect(haptics).to_have_attribute("aria-checked", original_haptics)
        expect(page.locator("[data-sales-motion-root]")).to_have_count(1)
        assert settings.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        assert toggle.bounding_box()["height"] >= 44
        expect(toggle).to_be_focused()
        if not denied:
            page.screenshot(path=str(evidence / f"settings-{engine}-{width}-{scale}.png"))
        toggle.click()
        page.emulate_media(reduced_motion="reduce")
        expect(toggle).to_have_attribute("aria-checked", "false")
        expect(page.locator("[data-sales-motion-root]")).to_have_count(1)
        page.emulate_media(reduced_motion="no-preference")
        expect(page.locator("[data-sales-motion-root]")).to_have_count(0)
        toggle.click()
        settings.get_by_role("button", name="Close", exact=True).click()
        floor = page.get_by_role("tab", name="Live Floor")
        floor.click()
        expect(floor).to_have_attribute("aria-selected", "true")
        home = page.get_by_role("tab", name="Home")
        home.click()
        expect(home).to_have_attribute("aria-selected", "true")
        if scale == 100:
            assert_light(page, ".mc-rail > .sh-rail-light", "transform", False)
            opener.click()
            toggle.click()
            settings.get_by_role("button", name="Close", exact=True).click()
            assert_light(page, ".mc-rail > .sh-rail-light", "transform", True)
            phone = page.get_by_role("tab", name="Phone Line")
            phone.click()
            assert_light(page, ".sfc-lit", "strokeDashoffset", True)
            page.emulate_media(reduced_motion="reduce")
            assert_light(page, ".sfc-lit", "strokeDashoffset", False)
            page.emulate_media(reduced_motion="no-preference")
            assert_light(page, ".sfc-lit", "strokeDashoffset", True)
            home.click()
            opener.click()
            toggle.click()
            settings.get_by_role("button", name="Close", exact=True).click()
            phone.click()
            assert_light(page, ".sfc-lit", "strokeDashoffset", False)
            home.click()
        opener.click()
        expect(toggle).to_have_attribute("aria-checked", "true")
        assert page.evaluate("""() => Object.keys(localStorage).some(k =>
            k.startsWith('lpcf:pref:reduce-motion:') && localStorage.getItem(k) === '1')""") != denied
        if width == 390 and scale == 100 and not denied:
            settings.get_by_role("button", name="Close", exact=True).click()
            mock = "http://127.0.0.1:5433/rest/v1/"
            with urlopen(mock + "floor_people") as response:
                person = json.load(response)[0]["person_id"]
            with urlopen(mock + "floor_public?store=eq.sage-demo") as response:
                record = json.load(response)[0]
            address = mock + "floor_public?id=eq." + record["id"]
            data = record["data"]
            line = [entry for entry in data["line"] if entry["id"] != person]
            line.append({"id": person, "label": "Dev Demo", "status": "customer", "table": 3})
            payload = {"data": {**data, "assists": [], "line": line}, "updated_at": datetime.now().astimezone().isoformat()}
            with urlopen(Request(address, json.dumps(payload).encode(), {"content-type": "application/json"}, method="PATCH")):
                pass
            floor.click()
            page.locator(".fba-btn.fly").click()
            page.get_by_role("button", name="Request Flyby", exact=True).click()
            receipt = page.locator(".fba-receipt")
            expect(receipt.get_by_role("status")).to_contain_text("FlyBy requested")
            receipt.get_by_role("button", name="Never mind").click()
            page.get_by_role("button", name="Cancel request", exact=True).click()
            expect(receipt).to_have_count(0)
        print(engine, width, scale, denied, "PASS", flush=True)
        page.close()
    browser.close()
