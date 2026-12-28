"""Run against the same loopback fixture as check.py."""
import os

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    engine = os.getenv("FEEL_BROWSER", "chromium")
    chrome = os.getenv("FEEL_CHROME")
    browser = getattr(playwright, engine).launch(**({"executable_path": chrome} if chrome and engine == "chromium" else {}))
    for mode in ("same", "adjacent", "form", "lost"):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(f"http://127.0.0.1:4196/scripts/scheduler-manual/completion-fixture/?mode=race-{mode}")
        page.get_by_title("Open schedule").click()
        dialog = page.get_by_role("dialog").first
        dialog.get_by_role("button", name="Publish January", exact=True).click()
        dialog.get_by_role("button", name="Publish", exact=True).click()
        if mode == "lost":
            dialog.get_by_role("button", name="Check again").click()
        page.wait_for_function("typeof window.releasePublish === 'function'")
        editor = page.frame_locator(".sc-planner-body iframe")
        if mode == "adjacent":
            editor.locator("#previous").click()
        workspace = editor.locator("#workspace")
        if workspace.get_attribute("aria-label") != "Return to manager view":
            workspace.click()
        editor.locator("[data-view-switch]:visible").select_option("month")
        date = "2026-12-15" if mode == "adjacent" else "2027-01-15"
        editor.locator(f"#day-{date}").click()
        off = editor.locator('#sheet [data-set-status="Off"]').first
        expect(off).to_be_visible()
        off.click()
        if mode in ("same", "adjacent"):
            editor.locator("#sheet .day-commit button.primary").click()
        if mode == "same":
            page.wait_for_timeout(950)
            assert page.evaluate("window.calls.every(c=>c.action!=='save')")
        page.evaluate("window.releasePublish()")
        expect(dialog.get_by_role("button", name="Done", exact=True)).to_have_count(0)
        expect(dialog.locator(".sc-planner-body iframe")).to_be_visible()
        if mode in ("form", "lost"):
            expect(editor.locator("#cancel-day")).to_be_visible()
            expect(dialog.get_by_text("The earlier draft was published. Your draft is still open.")).to_be_visible()
            editor.locator("#cancel-day").click()
            assert page.evaluate("window.calls.every(c=>c.action!=='save')")
        else:
            page.wait_for_function("window.calls.some(c=>c.action==='save')")
            save = page.evaluate("window.calls.find(c=>c.action==='save')")
            assert save["draft"]["overrides"][date]["off"] == ["a"], save
            assert save["baseRev"] == (1 if mode == "adjacent" else 2), save
        assert page.evaluate("window.calls.filter(c=>c.action==='publish').length") == 1
        expect(dialog.get_by_role("button", name="Done", exact=True)).to_have_count(0)
        print(engine, mode, "passed")
        page.close()
