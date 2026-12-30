import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { SalesActivitySheet, SalesPaceSelection } from "../../src/SalesHomeDetails.jsx";

const january = "store-a/associate-a/2027-01";
const rows = [
  { day: "2027-01-01", row: { units: 0 } },
  { day: "2027-01-02", row: { units: 0.5 } },
  { day: "2027-01-03", row: { units: null } },
];
const report = { scope: january, status: "ready", rows };
const activityReport = { scope: january, status: "ready", row: { calls: 0, contacted: null, video: 2, tasks: 4, tasksPosted: 5 } };
const monthly = { scope: january, month: "2027-01", newUnits: 0, usedUnits: 2.5, total: 2.5 };
const graph = { viewBox: "0 0 350 146", top: 14, bottom: 120, width: 320, x: (day) => (day - 1) * 320 / 30 };
document.body.style.cssText = "margin:0;background:#15372a;color:#fff;padding:16px;font:14px system-ui";

function Fixture() {
  const [state, setState] = useState({ scope: january, date: "2027-01-04", report, activityReport, monthly });
  const [activity, setActivity] = useState(null);
  const [scale, setScale] = useState(1);
  const [reduceMotion, setReduceMotion] = useState(false);
  window.fixture = { setState, setScale, setReduceMotion, report, activityReport, monthly };
  return <main style={{ fontSize: `${14 * scale}px` }}>
    <SalesPaceSelection businessDay={state.date} scope={state.scope} report={state.report}
      monthly={state.monthly} graph={graph}>
      <svg style={{ display: "block", width: "100%" }} viewBox={graph.viewBox} role="img" aria-label="Existing monthly graph">
        <path d="M0 120H320" stroke="#aac9a9" />
      </svg>
    </SalesPaceSelection>
    {["Calls", "Videos", "Tasks"].map((name) => <button key={name} type="button"
      onClick={(event) => setActivity({ name, opener: event.currentTarget, scope: state.scope })}>{name}</button>)}
    {activity?.scope === state.scope && activity && <SalesActivitySheet activity={activity.name}
      scope={state.scope} report={state.activityReport} goal={activity.name === "Calls" ? 16 : 2}
      reduceMotion={reduceMotion} opener={activity.opener} dismiss={() => setActivity(null)} />}
  </main>;
}
createRoot(document.getElementById("root")).render(<Fixture />);
