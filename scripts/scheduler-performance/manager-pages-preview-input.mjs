import { createHash } from "node:crypto";
import { dailyReportPreviewInput } from "./daily-report-preview-input.mjs";

const sha = (source) => createHash("sha256").update(source).digest("hex");
const WITH_NAV = "6602c799a7aefd3ab20d9a154d652611081de038cf9536ab58126887f1232fac";
const WITHOUT_NAV = "e16d2029b921b9cbab0a674484df5df6894bf67d85b8f22bece60aaa3381aeda";

// A production shell slot is not part of the frozen synthetic preview.
const shell = [
  ["  storeData, storeName, brand, children, corner, rooms, sectionNav,\n",
    "  storeData, storeName, brand, children, corner, rooms,\n"],
  ['      {sectionNav || <SectionStrip items={navItems} value={navValue} onChange={navOnChange}\n' +
    '        appModule={appModule} storeData={storeData} />}',
    '      <SectionStrip items={navItems} value={navValue} onChange={navOnChange}\n' +
    '        appModule={appModule} storeData={storeData} />'],
];
export function managerPagesPreviewInput(source) {
  const original = source;
  source = dailyReportPreviewInput(source);
  if (sha(source) !== WITH_NAV) return original;
  for (const [from, to] of shell) {
    if (source.split(from).length !== 2) throw Error("Manager pages preview anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== WITHOUT_NAV) throw Error("Manager pages preview did not restore the approved source.");
  return source;
}
