import { createHash } from "node:crypto";
import { CURRENT_MANAGER_SHA } from "./historical-manager-fixture.mjs";

const sha = (source) => createHash("sha256").update(source).digest("hex");
const PEOPLE_MANAGER_SHA = "7cea2cdd796540bad375fb2a7bce66180a2d67ee073ad1247daade0080352246";

// Undo only the two reviewed People expressions in memory, before handing the
// original approved input to the historical fixture. No other source qualifies.
const inverses = [
  [
    "          out[k] = deliveredUnits(st);",
    "          out[k] = (st?.internetUnits ?? 0) + (st?.phoneUnits ?? 0)\n" +
    "                 + (st?.showroomUnits ?? 0) + (st?.campaignUnits ?? 0);",
  ],
  [
    "    if (!st) return 0;\n    return deliveredUnits(st);\n  };\n  const strangers = useMemo(() => unclaimed(data), [data]);",
    "    if (!st) return 0;\n" +
    "    return (st.internetUnits ?? 0) + (st.phoneUnits ?? 0) + (st.showroomUnits ?? 0) + (st.campaignUnits ?? 0);\n" +
    "  };\n  const strangers = useMemo(() => unclaimed(data), [data]);",
  ],
];

export function peoplePreviewInput(source) {
  // All other inputs go through the original fixture gate unchanged.
  if (sha(source) !== PEOPLE_MANAGER_SHA) return source;

  for (const [from, to] of inverses) {
    if (source.split(from).length !== 2) throw Error("People preview input anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== CURRENT_MANAGER_SHA) throw Error("People preview did not restore the approved Manager input.");
  return source;
}
