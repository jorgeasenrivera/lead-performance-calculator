// Candidate for Sage's DayReportModal. Pure formatting, no imports, writes or network.
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const printable = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const quantity = (value) => Number.isFinite(value) && value >= 0 ? String(value) : "–";
const points = (value) => value === 0 ? "" : Number.isInteger(value) && value > 0 ? value + (value === 1 ? " point" : " points") : "";
const taskCount = (r) => Number.isFinite(r.tasksPosted) && r.tasksPosted > 0 && Number.isFinite(r.tasks) && r.tasks >= 0 ? quantity(r.tasks) + "/" + quantity(r.tasksPosted) : "–";

export function dailyReportFormats({ storeName, dateLabel, rows, outreach = false, reportNote = "", includeTasks = true }) {
  const heading = "Daily Activity | " + printable(storeName) + " | " + printable(dateLabel);
  const labels = ["Associate", ...(includeTasks ? ["Tasks"] : []), "Calls", "Videos", ...(outreach ? ["Texts", "Emails"] : []), "Status"];
  const entries = rows.map((r) => {
    const status = r.off ? "Off" : [
      r.hasData ? points(r.points) : "No activity on file",
      r.qual === "yes" ? "RockEd qualified" : r.qual === "no" ? "RockEd not yet" : "",
    ].filter(Boolean).join(" · ");
    return [
      printable(r.a?.name),
      ...(includeTasks ? [r.off ? "–" : taskCount(r)] : []),
      r.off ? "–" : quantity(r.calls),
      r.off ? "–" : quantity(r.video),
      ...(outreach ? ["text", "email"].map((k) => r.off ? "–" : quantity(r[k])) : []),
      status || "–",
    ];
  });
  const style = "border:1px solid #c9c7bd;padding:6px 9px;font:13px Arial,sans-serif;";
  const cell = (tag, value, i) => "<" + tag + (tag === "th" ? ' scope="col"' : "") + ' style="' + style +
    "text-align:" + (i === 0 || i === labels.length - 1 ? "left" : "right") + ";" +
    (tag === "th" ? "background:#f2efe5;" : "") + '">' + escapeHtml(value) + "</" + tag + ">";
  const note = printable(reportNote);
  const html = '<div style="font:13px Arial,sans-serif;color:#142e23"><p><strong>' +
    escapeHtml(heading) + "</strong></p>" + (note ? "<p>" + escapeHtml(note) + "</p>" : "") +
    '<table style="border-collapse:collapse"><thead><tr>' + labels.map((h, i) => cell("th", h, i)).join("") +
    "</tr></thead><tbody>" + entries.map((row) => "<tr>" + row.map((v, i) => cell("td", v, i)).join("") + "</tr>").join("") +
    "</tbody></table></div>";
  const widths = labels.map((h, i) => Math.max(h.length, ...entries.map((row) => row[i].length)));
  const line = (row) => row.map((v, i) => v.padEnd(widths[i])).join(" | ").trimEnd();
  const plain = [heading, ...(note ? [note] : []), "", line(labels), widths.map((w) => "-".repeat(w)).join("-+-"), ...entries.map(line)].join("\n");
  return { html, plain, labels, entries };
}

// In the rich case, start write synchronously from the button handler (Safari gesture).
export async function copyDailyReport(formats, { clipboard, Item, BlobType = Blob }) {
  if (clipboard?.write && typeof Item === "function") {
    try {
      const item = new Item({
        "text/html": new BlobType([formats.html], { type: "text/html" }),
        "text/plain": new BlobType([formats.plain], { type: "text/plain" }),
      });
      await clipboard.write([item]);
      return "rich";
    } catch { /* Plain-text tables remain useful in email. */ }
  }
  if (clipboard?.writeText) {
    try { await clipboard.writeText(formats.plain); return "plain"; }
    catch { /* Caller displays a selectable plain-text table. */ }
  }
  return "manual";
}

// Caller supplies the selected report's full role-filtered roster, not the
// search-filtered panel or the current-month coaching aggregate.
export function selectedDayReportFormats({ store, day, reportRows, outreach, reportNote }) {
  if (typeof store?.name !== "string" || !store.name.trim() || !Array.isArray(reportRows) ||
      typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new Error("Choose a store and report day.");
  }
  const date = new Date(day + "T12:00:00Z");
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== day) {
    throw new Error("Choose a valid report day.");
  }
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric",
  }).format(date);
  return dailyReportFormats({ storeName: store.name, dateLabel, rows: reportRows, outreach, reportNote, includeTasks: false });
}

export function mobileReportImageNotice(rows, awaitingReport) {
  if (awaitingReport) return "No activity report has landed today.";
  const working = rows.filter((row) => !row.off);
  if (!working.length) return "No salespeople on the report.";
  const reported = (row) => Number.isFinite(row.calls) && Number.isFinite(row.video);
  if (!working.some((row) => Number.isFinite(row.calls) || Number.isFinite(row.video))) {
    return "No calls or videos are on file for this day.";
  }
  if (!working.every(reported)) return "Some salespeople do not have a complete report.";
  return "";
}
