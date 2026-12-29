import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { useSalesHomeMonth } from "../../src/sales-home-month.mjs";

const pending = [];
const read = store => new Promise(resolve => pending.push({ store, resolve }));
const first = { store: "first", account: "a", associate: "a", month: "2027-01" };
function Harness() {
  const [scope, setScope] = useState(first);
  const result = useSalesHomeMonth({ ...scope, active: true, read });
  window.monthProbe = { pending, setScope };
  return <output>{result ? JSON.stringify(result) : "Unavailable"}</output>;
}
createRoot(document.getElementById("root")).render(<Harness />);
