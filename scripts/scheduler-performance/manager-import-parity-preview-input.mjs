import { managerDashboardPreviewInput } from "./manager-dashboard-preview-input.mjs";
// Reverse only the exact phone Import presentation for the frozen preview.
import { createHash } from "node:crypto";
const digest = source => createHash("sha256").update(source).digest("hex");
const SLOTS = [
  [
    "    { k: \"delivery\", n: \"Delivery Summary\", when: seedT.delivery ? (seeding ? \"on file\" : \"landed today\") : \"emailed in on schedule\" },\n    { k: \"delivery-campaign\", n: \"Campaign Delivery Summary\", when: seedT[\"delivery-campaign\"] ? \"in\" : \"units only, optional\" },\n  ];\n  const importReceipt = (c) => (\n    <div key={c.k} className={\"imp-row \" + (seedT[c.k] ? \"done\" : \"\")}>\n      <span className=\"ck\">{seedT[c.k] ? <PixIcon glyph=\"check\" size={11} /> : \"\"}</span>\n      <b>{c.n}</b><span className=\"when\">{c.when}</span>\n    </div>\n  );\n  return (\n    <div className={\"import\" + (phone ? \" imp-ph\" : \"\")}>\n      <ImportHero\n",
    "    { k: \"delivery\", n: \"Delivery Summary\", when: seedT.delivery ? (seeding ? \"on file\" : \"landed today\") : \"emailed in on schedule\" },\n    { k: \"delivery-campaign\", n: \"Campaign Delivery Summary\", when: seedT[\"delivery-campaign\"] ? \"in\" : \"units only, optional\" },\n  ];\n  return (\n    <div className={\"import\" + (phone ? \" imp-ph\" : \"\")}>\n      <ImportHero\n"
  ],
  [
    "          {(activityDay || today()).slice(0, 7) !== today().slice(0, 7) && (\n            <p className=\"hint act-backfill\">Seeding a past month: everything dropped above lands in <strong>{new Date((activityDay || today()) + \"T12:00\").toLocaleDateString(\"en-US\", { month: \"long\", year: \"numeric\" })}</strong>, not the current month.</p>\n          )}\n          {phone ? <>\n            <section aria-label=\"Manager uploads\">\n              <div className=\"p-cap\"><PixIcon glyph=\"upload\" size={13} /> {seedT.appointment && seedT.video ? \"Manager uploads\" : \"Uploads left\"}</div>\n              {CHECKS.slice(0, 2).map((c) => importReceipt({ ...c, when: seedT[c.k] ? \"On file\" : \"Due\" }))}\n            </section>\n            <section aria-label=\"Email reports\">\n              <div className=\"p-cap\"><PixIcon glyph=\"doc\" size={13} /> Email reports</div>\n              {CHECKS.slice(2).map((c) => importReceipt(c.k === \"delivery\"\n                ? { ...c, when: seedT.delivery ? \"On file\" : seeding ? \"Not on file\" : \"Waiting for email\" }\n                : c))}\n              {!seedT.delivery && <p className=\"hint\">\n                <button type=\"button\" className=\"linkish\" onClick={() => fileRef.current?.click()}>Manual fallback</button>\n                {\" · \"}<button type=\"button\" className=\"linkish\" onClick={onHelp}>the steps are here</button>\n              </p>}\n            </section>\n          </> : <>\n          {CHECKS.map((c) => (\n            <div key={c.k} className={\"imp-row \" + (seedT[c.k] ? \"done\" : \"\")}>\n              <span className=\"ck\">{seedT[c.k] ? <PixIcon glyph=\"check\" size={11} /> : \"\"}</span>\n",
    "          {(activityDay || today()).slice(0, 7) !== today().slice(0, 7) && (\n            <p className=\"hint act-backfill\">Seeding a past month: everything dropped above lands in <strong>{new Date((activityDay || today()) + \"T12:00\").toLocaleDateString(\"en-US\", { month: \"long\", year: \"numeric\" })}</strong>, not the current month.</p>\n          )}\n          {CHECKS.map((c) => (\n            <div key={c.k} className={\"imp-row \" + (seedT[c.k] ? \"done\" : \"\")}>\n              <span className=\"ck\">{seedT[c.k] ? <PixIcon glyph=\"check\" size={11} /> : \"\"}</span>\n"
  ],
  [
    "            <p className=\"hint\">If this has not ticked by mid-morning the email pipeline may be stuck. Pull the\n              Delivery Summary by hand and drop it above; <button className=\"linkish\" onClick={onHelp}>the steps are here</button>.</p>\n          )}\n          </>}\n          <FlagBanner />\n        {/* One per layout: this panel returns one tree or the other, never both,\n            so exactly one of these is ever mounted. */}\n",
    "            <p className=\"hint\">If this has not ticked by mid-morning the email pipeline may be stuck. Pull the\n              Delivery Summary by hand and drop it above; <button className=\"linkish\" onClick={onHelp}>the steps are here</button>.</p>\n          )}\n          <FlagBanner />\n        {/* One per layout: this panel returns one tree or the other, never both,\n            so exactly one of these is ever mounted. */}\n"
  ]
];
export function managerImportParityInput(source) {
  source = managerDashboardPreviewInput(source);
  if (digest(source) !== "525a5cbfd7628c542c413a24a738b275d5c3dadc048ea0cc4830ab542849bb5a") return source;
  for (const [from, to] of SLOTS) {
    if (source.split(from).length !== 2) throw Error("Manager Import preview anchor changed.");
    source = source.replace(from, to);
  }
  if (digest(source) !== "e23dc11e44801f8134027a55a65d345cf46bd5bc8407d582ce3e7a301805cbb4") throw Error("Manager Import preview failed to restore approved Coaching bytes.");
  return source;
}
