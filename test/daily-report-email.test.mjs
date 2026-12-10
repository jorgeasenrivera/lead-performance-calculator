import test from "node:test";
import assert from "node:assert/strict";
import { dailyReportFormats, copyDailyReport, selectedDayReportFormats } from "../src/daily-report-email.mjs";
const fixture = {
  storeName: "Store <A> & B", dateLabel: "Tuesday, December 8, 2026",
  rows: [
    { a: { name: 'One & "Two"' }, calls: 12, video: 3, tasks: 0, tasksPosted: 10, qual: "yes", points: 0, hasData: true, text: 99, email: 98 },
    { a: { name: "Actual zero" }, calls: 0, video: null, tasks: 0, tasksPosted: 0, hasData: true, points: 1 },
    { a: { name: "Doesn't count" }, calls: 51, text: 99, off: true, points: 3 },
    { a: { name: "No data" }, hasData: false, calls: null, video: undefined },
  ],
};
test("HTML is an editable table escaped for the email recipient", () => {
  const { html } = dailyReportFormats(fixture);
  assert.match(html, /<table style=.*<thead>.*<tbody>/);
  assert.equal((html.match(/<tr>/g) || []).length, 5);
  assert.match(html, /Store &lt;A&gt; &amp; B \| Tuesday, December 8, 2026/);
  assert.match(html, /One &amp; &quot;Two&quot;/);
  assert.doesNotMatch(html, /<img|<script/);
});
test("plain export is aligned as a table and distinguishes 0, unknown, and off", () => {
  const { plain } = dailyReportFormats(fixture);
  assert.match(plain, /Associate +\| Tasks +\| Calls +\| Videos +\| Status/);
  assert.match(plain, /Actual zero +\| – +\| 0 +\| – +\| 1 point/);
  assert.match(plain, /Doesn't count +\| – +\| – +\| – +\| Off/);
  assert.match(plain, /No data +\| – +\| – +\| – +\| No activity on file/);
});
test("outreach is store-specific and task completion does not affect points or RockEd", () => {
  const enabled = dailyReportFormats({ ...fixture, outreach: true }).plain;
  assert.match(enabled, /Texts +\| Emails/);
  assert.match(enabled, /0\/10 +\| 12 +\| 3 +\| 99 +\| 98 +\| RockEd qualified/);
  assert.doesNotMatch(dailyReportFormats(fixture).plain, /Texts|Emails|\b99\b/);
});
test("partial-report note stays attached to both formats", () => {
  const f = dailyReportFormats({ ...fixture, reportNote: "No & report yet" });
  assert.match(f.html, /No &amp; report yet/);
  assert.match(f.plain, /No & report yet/);
});
test("rich clipboard starts in the original call and carries both formats", async () => {
  let sent = null;
  const formats = dailyReportFormats(fixture);
  class Item { constructor(data) { this.data = data; } }
  const task = copyDailyReport(formats, { Item, clipboard: { write: async (items) => { sent = items[0].data; } } });
  assert.ok(sent);
  assert.equal(await task, "rich");
  assert.equal(await sent["text/html"].text(), formats.html);
  assert.equal(await sent["text/plain"].text(), formats.plain);
});
test("plain and selectable fallbacks retain table contents when rich clipboard is blocked", async () => {
  const formats = dailyReportFormats(fixture);
  let text = null;
  class Item { constructor() { throw new Error("Unsupported type"); } }
  assert.equal(await copyDailyReport(formats, { Item, clipboard: { write() {}, writeText: async (str) => { text = str; } } }), "plain");
  assert.equal(text, formats.plain);
  assert.equal(await copyDailyReport(formats, {}), "manual");
});

test("selected store, date and report roster drive both formats across the month boundary", () => {
  const row = (name, calls) => ({a: {name}, calls, video: null, hasData: calls != null, points: 0});
  const nov = selectedDayReportFormats({
    store: {name: "Sample North"}, day: "2026-11-30",
    reportRows: [row("North Alex", 0), row("North Jo", null)],
    visibleRows: [row("North Alex", 0)], offenders: [{a: {name: "December coaching name"}, points: 9}],
    reportNote: "Backfilled report",
  });
  const dec = selectedDayReportFormats({
    store: {name: "Sample South"}, day: "2026-12-01", reportRows: [row("South Avery", 7)], outreach: true,
  });
  for (const format of [nov.html, nov.plain]) {
    assert.match(format, /Sample North \| Monday, November 30, 2026/);
    assert.match(format, /North Jo/);
    assert.match(format, /Backfilled report/);
    assert.doesNotMatch(format, /December coaching name|South Avery|Texts|Emails/);
  }
  for (const format of [dec.html, dec.plain]) {
    assert.match(format, /Sample South \| Tuesday, December 1, 2026/);
    assert.match(format, /South Avery/);
    assert.match(format, /Texts/);
    assert.doesNotMatch(format, /North Alex|Backfilled report/);
  }
});

test("invalid dates do not silently roll into the next month", () => {
  for (const day of ["2026-11-31", "2026-13-01", "Dec 1"]) {
    assert.throws(() => selectedDayReportFormats({store:{name:"Sample"}, day, reportRows:[]}), /report day/);
  }
});

test("the mobile image paints a neutral no-import or partial-report notice instead of saying all completed", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const { mobileReportImageNotice } = await import("../src/daily-report-email.mjs");
  const source = await readFile(new URL("../src/Manager.jsx", import.meta.url), "utf8");
  const start = source.indexOf("function drawDayReport(");
  const end = source.indexOf("\nfunction DayReportStreak(", start);
  assert.ok(start >= 0 && end > start);
  const text = [];
  const context = new Proxy({
    measureText: (value) => ({ width: String(value).length * 7 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText: (value) => text.push(String(value)),
  }, { get: (value, property) => value[property] ?? (() => {}) });
  const draw = runInNewContext(source.slice(start, end) + "\ndrawDayReport", {
    document: { createElement: () => ({ getContext: () => context }) },
  });
  const base = {
    store: { name: "Fictional Store" }, dayLabel: "Thursday, December 10",
    clean: [], flagged: [], off: [], offenders: [], streaks: {},
    monthName: "December", takenAt: "9:00 am",
  };
  const banner = "All salespeople have completed responsibilities";
  const checking = { a: { id: "missing", name: "Missing" }, calls: 0, video: null, off: false };
  const reported = { a: { id: "reported", name: "Reported" }, calls: 15, video: 2, off: false };
  for (const [rows, waiting, notice] of [
    [[], true, "No activity report has landed today."],
    [[checking], false, "Some salespeople do not have a complete report."],
    [[{ ...checking, calls: null }], false, "No calls or videos are on file for this day."],
  ]) {
    text.length = 0;
    const imageNotice = mobileReportImageNotice(rows, waiting);
    assert.equal(imageNotice, notice);
    const image = draw({ ...base, imageNotice });
    assert.equal(image.width, 2160);
    assert.ok(image.height > 0 && text.includes(notice));
    assert.ok(!text.includes(banner));
  }
  text.length = 0;
  assert.equal(mobileReportImageNotice([{ ...reported, calls: 0, video: 0 }], false), "");
  draw({ ...base, clean: [reported], imageNotice: mobileReportImageNotice([reported], false) });
  assert.ok(text.includes(banner));
  assert.match(source.slice(end), /const imageNotice = compact \? mobileReportImageNotice\(rows, !showTable\) : ""/);
});
