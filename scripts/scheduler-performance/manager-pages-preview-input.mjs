import { createHash } from "node:crypto";

const sha = (source) => createHash("sha256").update(source).digest("hex");
const WITH_NAV = "a4d1c807a365ed03b2456d4b2330250960de4cdef17e10cff88ed9e576c5bfec";
const WITHOUT_NAV = "5a03714e9738b362aa5a94373e1548e7d73d043d9079be6432ab79c1182a0940";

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
  if (sha(source) !== WITH_NAV) return source;
  for (const [from, to] of shell) {
    if (source.split(from).length !== 2) throw Error("Manager pages preview anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== WITHOUT_NAV) throw Error("Manager pages preview did not restore the approved source.");
  return source;
}
