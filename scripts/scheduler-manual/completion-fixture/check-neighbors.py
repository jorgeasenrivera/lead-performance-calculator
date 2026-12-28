"""Use the same loopback Vite fixture and browser environment as check.py."""

import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    engine = os.getenv("FEEL_BROWSER", "chromium")
    chrome = os.getenv("FEEL_CHROME")
    browser = getattr(playwright, engine).launch(**({"executable_path": chrome} if chrome and engine == "chromium" else {}))
    width = int(os.getenv("PROBE_WIDTH", "390"))
    for mode in ("both", "mixed", "absent", "unknown", "changed"):
        page = browser.new_page(viewport={"width": width, "height": 844})
        page.goto(f"http://127.0.0.1:4196/scripts/scheduler-manual/completion-fixture/?mode=neighbor-{mode}")
        page.get_by_title("Open schedule").click()
        dialog = page.get_by_role("dialog").first
        section = dialog.get_by_role("region", name="Weeks shared with nearby months")
        publish = dialog.get_by_role("button", name="Publish December")
        if mode in ("both", "mixed", "absent"):
            expect(dialog.get_by_text("Published Dec 21, 11:59 AM")).to_be_visible()
            expect(publish).to_have_count(0)
        elif mode == "unknown":
            expect(dialog.get_by_text("Not sure if published")).to_be_visible()
            expect(publish).to_be_visible()
        else:
            expect(dialog.get_by_text("Changed since published")).to_be_visible()
            expect(publish).to_be_enabled()
        if mode == "absent":
            page.wait_for_function("window.calls.filter(c => c.action === 'load').length >= 3")
            expect(section).to_have_count(0)
        if mode in ("both", "mixed"):
            january = section.get_by_role("button", name="Review January")
            november = section.get_by_role("button", name="Review November")
            expect(january).to_be_visible()
            if mode == "both":
                expect(november).to_be_visible()
                expect(section.get_by_role("button", name="Retry", exact=False)).to_have_count(0)
                evidence = os.getenv("PROBE_EVIDENCE_DIR")
                if evidence:
                    Path(evidence).mkdir(parents=True, exist_ok=True)
                    page.screenshot(path=f"{evidence}/neighbors-{engine}-{width}.png")
            else:
                expect(november).to_have_count(0)
                retry = section.get_by_role("button", name="Retry November")
                retry.click()
                page.wait_for_function("window.calls.filter(c => c.action === 'load' && c.month === '2026-11').length === 2")
                expect(retry).to_be_visible()
                assert page.evaluate("window.calls.filter(c => c.action === 'load' && c.month === '2027-01').length") == 1
            january.click()
            expect(dialog.get_by_role("button", name="Close", exact=True)).to_be_focused()
            review = dialog.get_by_role("button", name="Review existing schedule", exact=True)
            expect(review).to_be_enabled()
            expect(dialog.get_by_role("button", name="Include reviewed facts")).to_have_count(0)
            review.click()
            expect(dialog.get_by_role("button", name="Include reviewed facts")).to_be_visible()
            dialog.get_by_role("button", name="Cancel", exact=True).click()
            expect(review).to_be_enabled()
        assert page.evaluate("window.calls.every(c => !['save','publish','review'].includes(c.action))")
        print(engine, width, mode, "passed")
        page.close()
