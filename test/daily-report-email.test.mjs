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
