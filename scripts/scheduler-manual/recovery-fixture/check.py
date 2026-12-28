"""Run from the repository root with Python Playwright and a local Vite server.

VITE_SCHEDULER_CALENDAR=1 VITE_SCHEDULER_DRAFT_LOCAL=1 npm run dev -- --mode scheduler-local-test --host 127.0.0.1 --port 4179
FEEL_BROWSER=chromium FEEL_CHROME=/usr/bin/chromium python scripts/scheduler-manual/recovery-fixture/check.py
FEEL_BROWSER=webkit python scripts/scheduler-manual/recovery-fixture/check.py
"""
import os
import re

from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    engine = os.environ.get("FEEL_BROWSER", "chromium")
    assert engine in ("chromium", "webkit"), engine
    chrome = os.environ.get("FEEL_CHROME")
    launch = {"executable_path": chrome} if engine == "chromium" and chrome else {}
    browser = getattr(playwright, engine).launch(**launch)
    for mode in ("sparse", "complete", "foreign", "invalid", "stale", "forbidden"):
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.goto(f"http://127.0.0.1:4179/scripts/scheduler-manual/recovery-fixture/?mode={mode}")
        page.get_by_title("Open schedule").click(timeout=8000)
        dialog = page.get_by_role("dialog").first
        if mode == "complete":
            expect(dialog.get_by_text("Draft loaded for this month.", exact=False)).to_be_visible(timeout=8000)
            expect(dialog.get_by_role("button", name="Review existing schedule")).to_have_count(0)
        elif mode in ("sparse", "stale", "forbidden"):
            review = dialog.get_by_role("button", name="Review existing schedule", exact=True)
            review.click(timeout=8000)
            expect(dialog.get_by_role("button", name="Include reviewed facts")).to_be_visible()
            dialog.get_by_role("button", name="Cancel", exact=True).click()
            review.click()
            dialog.get_by_role("button", name="Include reviewed facts").click()
            save = dialog.get_by_role("button", name="Save recovered draft")
            if mode == "sparse":
                expect(save).to_be_enabled()
                expect(dialog.get_by_role("button", name="Publish January")).to_be_disabled()
            elif mode == "forbidden":
                expect(dialog.get_by_text("Recovering this draft requires permission to check whether it was published.")).to_be_visible()
                expect(save).to_have_count(0)
            else:
                reload = dialog.get_by_role("button", name="Reload draft")
                expect(reload).to_be_visible()
                reload.click()
                expect(review).to_be_enabled()
                expect(dialog.get_by_role("button", name="Include reviewed facts")).to_have_count(0)
                expect(save).to_have_count(0)
            page.wait_for_timeout(1050)
        else:
            expect(dialog.get_by_text("Draft not loaded. Your changes are still here.", exact=False)).to_be_visible(timeout=8000)
            expect(dialog.get_by_role("button", name="Review existing schedule")).to_be_disabled()
        strict = page.evaluate("window.strict")
        assert strict["ok"] == (mode == "complete"), strict
        if mode == "sparse":
            assert strict["reason"] == "source-not-materialized", strict
        calls = page.evaluate("window.calls")
        assert any(command.get("action") == "load" and command["month"] == "2027-01" for _, command in calls)
        assert all(command.get("action") in (None, "load", "status") and command.get("op") in (None, "read", "status") for _, command in calls), calls
        if mode == "sparse":
            save.click()
            page.wait_for_function("window.calls.some(([,command]) => command.action === 'save')")
            command = page.evaluate("window.calls.find(([,command]) => command.action === 'save')[1]")
            assert command["baseRev"] == 1
            assert command["draft"]["store"]["rules"][0]["open"] == 9
            assert command["draft"]["overrides"]["2027-01-01"]["off"] == ["a"]
            assert command["draft"]["overrides"]["2027-01-04"]["on"] == []
            assert "a" in command["draft"]["overrides"]["2027-01-04"]["unknownNotes"]
            expect(dialog.get_by_role("status").filter(has_text=re.compile(r"^Saved "))).to_be_visible()
            expect(save).to_have_count(0)
            page.on("dialog", lambda prompt: (errors.append(prompt.message), prompt.dismiss()))
            dialog.get_by_role("button", name="Close", exact=True).click()
            expect(dialog).to_have_count(0)
            page.get_by_title("Open schedule").click()
            expect(dialog.get_by_text("Draft loaded for this month.", exact=False)).to_be_visible()
            expect(dialog.get_by_role("button", name="Review existing schedule")).to_have_count(0)
            reopened = page.evaluate("window.calls.filter(([,command]) => command.action === 'load' && command.month === '2027-01').length")
            assert reopened == 3, reopened
            initial, reviewed, reloaded = page.evaluate("window.januaryReads")
            assert [r["revision"] for r in (initial, reviewed, reloaded)] == [1, 1, 2]
            assert list(initial["schedule"]["overrides"]) == ["2027-01-01", "2027-01-02", "2027-01-03"]
            assert reloaded["schedule"] == command["draft"]
            assert reloaded["schedule"]["store"] == initial["schedule"]["store"]
            for date, record in initial["schedule"]["overrides"].items():
                assert reloaded["schedule"]["overrides"][date] == record
            assert page.evaluate("window.calls.filter(([,command]) => command.action === 'save').length") == 1
            assert page.evaluate("window.calls.every(([,command]) => !['review','publish'].includes(command.action))")
        assert not errors, errors
        print(engine, mode, strict.get("reason", "hydrated"), "passed")
        page.close()
