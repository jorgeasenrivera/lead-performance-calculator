// Keep historical fixtures anchored to their original executable input.
import { createHash } from "node:crypto";
import { dailyActivitySummaryPreviewInput } from "./daily-activity-summary-preview-input.mjs";
const sha = source => createHash("sha256").update(source).digest("hex");
const CANDIDATE = "66811a3e49c8069590597ccb5896622493304e30fa6a8cd085555fa64413bfac";
const BASE = "6602c799a7aefd3ab20d9a154d652611081de038cf9536ab58126887f1232fac";
const reviewedInverse = [
  [
    "import { selectedDayReportFormats, copyDailyReport, mobileReportImageNotice } from \"./daily-report-email.mjs\";\nimport \"./daily-report-mobile.css\";\nimport managerSignalCSS from \"./manager-signal.css?inline\";\nimport { ownManagerSignalSurface, recapDue, recapPresented } from \"./manager-signal.mjs\";\nimport { MK, mkLand } from \"./motion-kit.mjs\";\n",
    "import managerSignalCSS from \"./manager-signal.css?inline\";\nimport { ownManagerSignalSurface, recapDue, recapPresented } from \"./manager-signal.mjs\";\nimport { MK, mkLand } from \"./motion-kit.mjs\";\n"
  ],
  [
    "          {fig(r.video ?? 0, std.minVideos, r.videoMet, \"videos\", nd)}\n          {outreach && fig(r.text, null, null, \"texts\", nd)}\n          {outreach && fig(r.email, null, null, \"emails\", nd)}\n          <button type=\"button\" className={\"co-f co-frq \" + (r.qual === \"yes\" ? \"co-yes\" : \"co-no\")} onClick={() => cycleQualified(k)} aria-pressed={r.qual === \"yes\"} aria-label={r.qual === \"yes\" ? \"RockEd qualified. Tap for not yet.\" : \"RockEd not yet. Tap to mark qualified.\"}>\n            <span className=\"co-rqp co-rocked-rocket\"><img src=\"/pix/rocked-mark.svg\" width=\"24\" height=\"24\" alt=\"\" />{r.qual === \"yes\" && <span aria-hidden=\"true\">✓</span>}</span><small className=\"co-case\">RockEd</small>\n          </button>\n        </div>\n      </div>\n",
    "          {fig(r.video ?? 0, std.minVideos, r.videoMet, \"videos\", nd)}\n          {outreach && fig(r.text, null, null, \"texts\", nd)}\n          {outreach && fig(r.email, null, null, \"emails\", nd)}\n          <button type=\"button\" className={\"co-f co-frq \" + (r.qual === \"yes\" ? \"co-yes\" : \"co-no\")} onClick={() => cycleQualified(k)} aria-label={r.qual === \"yes\" ? \"RockEd qualified. Tap for not yet.\" : \"RockEd not yet. Tap to mark qualified.\"}>\n            <span className=\"co-rqp\"><PixIcon glyph={r.qual === \"yes\" ? \"check\" : \"nope\"} size={14} /></span><small className=\"co-case\">RockEd</small>\n          </button>\n        </div>\n      </div>\n"
  ],
  [
    "    mtdMiss[a.id] = miss;\n  }\n\n  const reportRows = roster.map((a) => {\n    const dp = dayPoints(data, a, day, std);\n    const rec = dayData[norm(a.name)] || {};\n    const qual = qualState(norm(a.name));\n",
    "    mtdMiss[a.id] = miss;\n  }\n\n  const rows = roster.map((a) => {\n    const dp = dayPoints(data, a, day, std);\n    const rec = dayData[norm(a.name)] || {};\n    const qual = qualState(norm(a.name));\n"
  ],
  [
    "      mtd: mtdPoints[a.id] || 0,\n      worked: daysWorkedThisMonth(data, a),\n    };\n  });\n  const rows = reportRows.filter((r) => !q || norm(r.a.name).includes(q));\n\n  // Biggest Loser: most month-to-date points first. Only people with points show.\n  const offenders = roster\n",
    "      mtd: mtdPoints[a.id] || 0,\n      worked: daysWorkedThisMonth(data, a),\n    };\n  }).filter((r) => !q || norm(r.a.name).includes(q));\n\n  // Biggest Loser: most month-to-date points first. Only people with points show.\n  const offenders = roster\n"
  ],
  [
    "    {showRoom && <ScheduleRoom store={store} config={config} data={data} onChange={onChange} onClose={() => setShowRoom(false)} />}\n    {showSchedule && <ScheduleUpload store={store} roster={roster} data={data} onClose={() => setShowSchedule(false)} onChange={onChange} />}\n    {showReport && (\n      <DayReportModal store={store} day={day} rows={reportRows} offenders={offenders} compact outreach={outreach}\n        streaks={Object.fromEntries(roster.map((a) => [a.id, currentStreak(data, a, std)]))}\n        freshness={reportFreshness(store, (data.activity || {})[day])}\n        onClose={() => setShowReport(false)} />\n",
    "    {showRoom && <ScheduleRoom store={store} config={config} data={data} onChange={onChange} onClose={() => setShowRoom(false)} />}\n    {showSchedule && <ScheduleUpload store={store} roster={roster} data={data} onClose={() => setShowSchedule(false)} onChange={onChange} />}\n    {showReport && (\n      <DayReportModal store={store} day={day} rows={rows} offenders={offenders}\n        streaks={Object.fromEntries(roster.map((a) => [a.id, currentStreak(data, a, std)]))}\n        freshness={reportFreshness(store, (data.activity || {})[day])}\n        onClose={() => setShowReport(false)} />\n"
  ],
  [
    "  );\n}\n\nfunction DayReportModal({ store, day, rows, offenders, streaks = {}, freshness, onClose, compact = false, outreach = false }) {\n  const dayLabel = new Date(day + \"T12:00\").toLocaleDateString(\"en-US\", { weekday: \"long\", month: \"long\", day: \"numeric\" });\n  const withData = rows.filter((r) => r.hasData && !r.off);\n  const clean = withData.filter((r) => r.points === 0);\n",
    "  );\n}\n\nfunction DayReportModal({ store, day, rows, offenders, streaks = {}, freshness, onClose }) {\n  const dayLabel = new Date(day + \"T12:00\").toLocaleDateString(\"en-US\", { weekday: \"long\", month: \"long\", day: \"numeric\" });\n  const withData = rows.filter((r) => r.hasData && !r.off);\n  const clean = withData.filter((r) => r.points === 0);\n"
  ],
  [
    "  const monthName = new Date(day + \"T12:00\").toLocaleDateString(\"en-US\", { month: \"long\" });\n  const [imgState, setImgState] = useState(null);   // null | working | copied | error\n  const [imgErr, setImgErr] = useState(\"\");\n  const [copyState, setCopyState] = useState(null);\n  const note = day !== today()\n    ? \"Backfilled report for \" + dayLabel + \".\"\n    : freshness?.missed || freshness?.waiting ? \"No activity report has landed today.\"\n      : freshness?.lateButCounted ? \"Report arrived after the \" + freshness.cutoffLabel + \" cutoff.\" : \"\";\n  const showTable = !freshness || day !== today() || (!freshness.missed && !freshness.waiting);\n  const compactReport = compact && showTable ? selectedDayReportFormats({ store, day, reportRows: rows, outreach, reportNote: note }) : null;\n  const copy = async () => {\n    if (!compactReport) return;\n    setCopyState(await copyDailyReport(compactReport, { clipboard: navigator.clipboard, Item: window.ClipboardItem }));\n  };\n\n  // The date in the image header is selected, but the coaching totals are current MTD.\n  const imageMonthName = compact\n    ? new Date(today() + \"T12:00\").toLocaleDateString(\"en-US\", { month: \"long\" })\n    : monthName;\n  const imageNotice = compact ? mobileReportImageNotice(rows, !showTable) : \"\";\n  const build = () => drawDayReport({ store, dayLabel, clean, flagged, off, offenders, streaks, monthName: imageMonthName, imageNotice,\n    takenAt: new Date().toLocaleTimeString([], { hour: \"numeric\", minute: \"2-digit\" }).toLowerCase() });\n",
    "  const monthName = new Date(day + \"T12:00\").toLocaleDateString(\"en-US\", { month: \"long\" });\n  const [imgState, setImgState] = useState(null);   // null | working | copied | error\n  const [imgErr, setImgErr] = useState(\"\");\n\n  const build = () => drawDayReport({ store, dayLabel, clean, flagged, off, offenders, streaks, monthName,\n    takenAt: new Date().toLocaleTimeString([], { hour: \"numeric\", minute: \"2-digit\" }).toLowerCase() });\n"
  ],
  [
    "    try { await ready(); build().toBlob((b) => b && download(b), \"image/png\"); }\n    catch (e) { setImgErr(\"Could not build the image: \" + String(e.message || e)); }\n  };\n\n  if (compact) return (\n    <div className=\"modal-backdrop\" onClick={onClose}>\n      <div className=\"modal dayreport-modal dr-email-mobile\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"dr-email-title\" onClick={(e) => e.stopPropagation()}>\n        <header className=\"dr-email-head\">\n          <h2 id=\"dr-email-title\">Daily report</h2>\n          <button type=\"button\" className=\"btn-x\" autoFocus onClick={onClose} aria-label=\"Close\"><PixIcon glyph=\"close\" size={15} /></button>\n        </header>\n        <p className=\"dr-email-meta\"><strong>{store.name}</strong><time dateTime={day}>{dayLabel}</time></p>\n        {note && <p className=\"dr-email-note\">{note}</p>}\n        {compactReport && <>\n          <div className=\"dr-email-scroll\" role=\"region\" aria-label=\"Daily report table\" tabIndex={0}>\n            <table className=\"dr-email-table\">\n              <thead><tr>{compactReport.labels.slice(0, -1).map((label) => <th key={label} scope=\"col\">{label}</th>)}</tr></thead>\n              <tbody>{compactReport.entries.map(([name, ...values], i) => (\n                <tr key={rows[i].a.id}><th scope=\"row\">{name}{values.at(-1) !== \"–\" && <small>{values.at(-1)}</small>}</th>{values.slice(0,-1).map((value, j) => <td key={compactReport.labels[j+1]}>{value}</td>)}</tr>\n              ))}</tbody>\n            </table>\n          </div>\n          <p className=\"dr-email-status\" role=\"status\">{copyState === \"rich\" ? \"Report copied. Paste it into your email.\" : copyState === \"plain\" ? \"Copied as a plain-text table.\" : copyState === \"manual\" ? \"Select and copy the table below.\" : \"\"}</p>\n          {copyState === \"manual\" && <textarea readOnly value={compactReport.plain} aria-label=\"Daily report plain-text table\" rows={6} onFocus={(e) => e.target.select()} />}\n        </>}\n        <div className=\"dr-email-actions\">\n          {compactReport && <button type=\"button\" className=\"btn\" onClick={copy}>Copy report</button>}\n          <button type=\"button\" className=\"btn secondary\" onClick={saveImage}>Save image</button>\n        </div>\n        {imgErr && <p className=\"sched-err\">{imgErr}</p>}\n      </div>\n    </div>\n  );\n\n  return (\n    <div className=\"modal-backdrop\" onClick={onClose}>\n",
    "    try { await ready(); build().toBlob((b) => b && download(b), \"image/png\"); }\n    catch (e) { setImgErr(\"Could not build the image: \" + String(e.message || e)); }\n  };\n\n  return (\n    <div className=\"modal-backdrop\" onClick={onClose}>\n"
  ],
  [
    "function drawDayReport({ store, dayLabel, clean, flagged, off, offenders, streaks, monthName, takenAt, imageNotice = \"\" }) {",
    "function drawDayReport({ store, dayLabel, clean, flagged, off, offenders, streaks, monthName, takenAt }) {"
  ],
  [
    "    + (flagged.length ? 26 + flagged.length * ROW + 10 : 0)\n    + (imageNotice || !flagged.length ? 66 : 0)",
    "    + (flagged.length ? 26 + flagged.length * ROW + 10 : 66)"
  ],
  [
    "  if (imageNotice) {\n    c.fillStyle = \"#F2F3F5\"; round(PAD, y - 6, colW, 52, 14); c.fill();\n    c.fillStyle = INK2; c.font = `700 15px ${DISPLAY}`;\n    c.fillText(imageNotice, PAD + 16, y + 25, colW - 32);\n    y += 66;\n  } else if (!flagged.length) {\n    // Worth a line of its own.",
    "  if (!flagged.length) {\n    // Worth a line of its own."
  ]
];
export function dailyReportPreviewInput(source) {
  source = dailyActivitySummaryPreviewInput(source);
  if (sha(source) !== CANDIDATE) return source;
  for (const [reviewed, original] of reviewedInverse) {
    if (source.split(reviewed).length !== 2) throw Error("Daily report reviewed anchor changed.");
    source = source.replace(reviewed, original);
  }
  if (sha(source) !== BASE) throw Error("Daily report inverse did not restore the reviewed baseline.");
  return source;
}
