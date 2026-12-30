"""Fictional Sales checkout. Start the Sales mock on 5433 and Vite on 5663."""
from datetime import datetime
import json
import os
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

with urlopen("http://127.0.0.1:5433/rest/v1/floor_public?store=eq.sage-demo") as response:
    day = json.load(response)[0]["id"].split(":")[1]
with urlopen("http://127.0.0.1:5433/rest/v1/floor_people") as response:
    person = json.load(response)[0]["person_id"]

engine = os.getenv("FEEL_BROWSER", "chromium")
with sync_playwright() as pw:
    executable = os.getenv("FEEL_CHROME" if engine == "chromium" else "SAGE_WEBKIT")
    browser = getattr(pw, engine).launch(**({"executable_path": executable} if executable else {}))
    for mode in ("app", "system", "ordinary", "cancel", "route", "failed"):
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                                timezone_id="America/New_York", service_workers="block",
                                reduced_motion="reduce" if mode == "system" else "no-preference")
        page.set_default_timeout(12000)
        page.clock.set_fixed_time(datetime.fromisoformat(day + "T16:00:00+00:00"))
        page.add_init_script("""(() => {
            localStorage.setItem('lpc:last-view','sage-demo');
            localStorage.setItem('lpcf:pref:mile','0');
            window.checkoutTimers = [];
            const schedule = window.setTimeout;
            window.setTimeout = function(callback, delay, ...args) {
                if (String(callback).includes('checkoutSnapshot()')) window.checkoutTimers.push(delay);
                return schedule.call(this, callback, delay, ...args);
            };
        })()""")
        writes = []

        def record_checkout(route):
            request = route.request
            if request.method == "GET":
                response = route.fetch()
                value = response.json()
                def seed(row):
                    if not isinstance(row, dict) or not isinstance(row.get("data"), dict):
                        return row
                    data = row["data"]
                    data["line"] = [entry for entry in data.get("line", []) if entry["id"] != person] + [
                        {"id": person, "label": "Dev Okonjo", "status": "customer", "table": 3, "joinedAt": day + "T15:30:00Z"}
                    ]
                    return row
                route.fulfill(response=response, json=[seed(row) for row in value] if isinstance(value, list) else seed(value))
                return
            if request.method not in ("PATCH", "POST"):
                route.continue_()
                return
            body = request.post_data_json
            records = (body.get("data") or {}).get("checkouts") or []
            if not any(row["id"] == person for row in records):
                route.continue_()
                return
            writes.append(records)
            if mode == "failed":
                route.fulfill(status=500, json={"message": "Fictional checkout failure"})
            else:
                # Return a successful CAS receipt without persisting across cases.
                route.fulfill(json=[{"data": body["data"], "updated_at": body["updated_at"]}])

        page.route("**/rest/v1/floor_public?**", record_checkout)
        page.goto("http://127.0.0.1:5663/")
        page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app")
        page.locator("input[type=password]").fill("x")
        page.get_by_role("button", name="Sign in", exact=True).click()
        for name in ("Close the round-up", "Back to work"):
            page.add_locator_handler(page.get_by_role("button", name=name, exact=True), lambda item: item.click())
        page.get_by_role("button", name="You and help").click()
        settings = page.get_by_role("dialog", name="Settings")
        if mode == "app":
            settings.get_by_role("switch", name="Reduce Motion").click()
        settings.get_by_role("button", name="Leave the floor", exact=False).click()
        choice = page.locator(".sales-room-confirm")
        expect(choice).to_be_visible()
        assert not writes and not page.evaluate("window.checkoutTimers")
        choice.get_by_role("button", name="Go back").click()
        # Printed receipts still enter through the existing lot exit event.
        page.evaluate("window.dispatchEvent(new Event('lpc:lot'))")
        page.get_by_role("button", name="Yes, I'm done for the day").click()
        dialog = page.get_by_role("dialog", name="End-of-day checkout")
        page.wait_for_function("window.checkoutTimers.length === 1")
        assert page.evaluate("window.checkoutTimers") == [0 if mode in ("app", "system") else 940]
        if mode in ("cancel", "route", "ordinary"):
            expect(dialog).to_have_attribute("data-phase", "printing")
            assert not writes
        if mode == "cancel":
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
        elif mode == "route":
            page.reload()
        else:
            if mode == "ordinary":
                page.emulate_media(reduced_motion="reduce")
            expect(dialog).to_have_attribute("data-phase", "failed" if mode == "failed" else "sent")
            expect(dialog.get_by_role("button", name="Good night")).to_be_enabled()
            assert len(writes) == 1
            assert sum(row["id"] == person for row in writes[0]) == 1
        page.wait_for_timeout(1100)
        assert len(writes) == (0 if mode in ("cancel", "route") else 1)
        if mode != "route":
            assert page.evaluate("window.checkoutTimers.length") == 1
        print(engine, mode, "passed", flush=True)
        page.close()
    browser.close()
