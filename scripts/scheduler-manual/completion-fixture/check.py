"""Use a loopback Vite server with VITE_SCHEDULER_CALENDAR=1 and
VITE_SCHEDULER_DRAFT_LOCAL=1 in scheduler-local-test mode on port 4196.
Run with Python Playwright. FEEL_BROWSER selects chromium or webkit.
FEEL_CHROME may point to a system Chromium binary.
"""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    engine = os.environ.get("FEEL_BROWSER", "chromium")
    chrome = os.environ.get("FEEL_CHROME")
    launch = {"executable_path": chrome} if engine == "chromium" and chrome else {}
    browser = getattr(playwright, engine).launch(**launch)
    width, height = int(os.getenv("PROBE_WIDTH", "390")), int(os.getenv("PROBE_HEIGHT", "844"))
    evidence = os.getenv("PROBE_EVIDENCE_DIR")
    for mode in ("direct", "lost", "failed", "refused", "stale", "missing", "short", "late", "scope"):
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.goto(f"http://127.0.0.1:4196/scripts/scheduler-manual/completion-fixture/?mode={mode}")
        opener = page.get_by_title("Open schedule")
        opener.click()
        dialog = page.get_by_role("dialog").first
        dialog.get_by_role("button", name="Publish January", exact=True).click()
        dialog.get_by_role("button", name="Publish", exact=True).click()
        done = dialog.get_by_role("button", name="Done", exact=True)
        if mode in ("lost", "failed"):
            check = dialog.get_by_role("button", name="Check again")
            expect(check).to_be_visible()
            expect(done).to_have_count(0)
            check.click()
        if mode in ("direct", "lost"):
            expect(dialog.get_by_role("heading", name="January schedule published")).to_be_visible()
            expect(done).to_be_focused()
            button = done.bounding_box()
            assert button and button["height"] >= 44 and button["y"] + button["height"] <= height
            if evidence and mode == "direct":
                Path(evidence).mkdir(parents=True, exist_ok=True)
                page.screenshot(path=f"{evidence}/{engine}-{width}.png")
            page.keyboard.press("Tab")
            expect(done).to_be_focused()
            done.click()
            expect(dialog).to_have_count(0)
            expect(opener).to_be_focused()
            opener.click()
            expect(dialog.get_by_role("button", name="Close")).to_be_visible()
            expect(done).to_have_count(0)
        elif mode in ("late", "scope"):
            page.wait_for_function("typeof window.releasePublish === 'function'")
            if mode == "scope":
                page.evaluate("window.switchPrincipal()")
            else:
                dialog.get_by_role("button", name="Close").click()
            expect(dialog).to_have_count(0)
            page.evaluate("window.releasePublish()")
            page.wait_for_function("window.publishAnswered === true")
            if mode == "late":
                opener.click()
                expect(dialog.get_by_role("button", name="Close")).to_be_visible()
            else:
                expect(dialog).to_have_count(0)
            expect(done).to_have_count(0)
        elif mode in ("missing", "short"):
            expect(dialog.get_by_role("status").filter(has_text="Mon 4" if mode == "missing" else "Jan 4")).to_be_visible()
        else:
            expect(dialog.get_by_text("didn't publish", exact=False)).to_be_visible()
        calls = page.evaluate("window.calls")
        publishes = [cmd for cmd in calls if cmd.get("action") == "publish"]
        outcomes = [cmd for cmd in calls if cmd.get("action") == "outcome"]
        assert len(publishes) == (0 if mode in ("missing", "short", "stale") else 1), calls
        if mode in ("lost", "failed"):
            assert len(outcomes) == 2
            assert all(cmd["requestId"] == publishes[0]["requestId"] for cmd in outcomes)
        assert not errors, errors
        print(engine, mode, "passed")
        page.close()
