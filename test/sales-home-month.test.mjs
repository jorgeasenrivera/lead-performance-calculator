import { test } from "node:test";
import assert from "node:assert/strict";
import { currentSalesHomeMonth, salesHomeMonthScope, salesHomeMonthSnapshot } from "../src/sales-home-month.mjs";

const own = { id: "own", name: "Dev Okonjo" };
const competing = { id: "other", name: "Dev O." };
const sameInitial = { id: "other", name: "Dev Owens" };
const month = "2027-01";
const make = (stats, goals, peers = []) => ({
  storeId: "store", ym: month, roster: [own, ...peers], people: [own, ...peers],
  months: { [month]: { stats } }, goals,
});
const snapshot = (stats, goals, peers) => salesHomeMonthSnapshot(make(stats, goals, peers), "store", month, "own");

test("one linked report key serves stats, goals and rank including zero", () => {
  const other = { internetUnits: 16 };
  for (const value of [0, 0.5]) {
    const selected = snapshot({ "dev o.": other, "dev okonjo": { internetUnits: value } }, { "dev o.": 77 }, [competing]);
    assert.equal(selected.reportKey, "dev okonjo");
    assert.equal(selected.stats[selected.reportKey].internetUnits, value);
    assert.equal(selected.goals[selected.reportKey], undefined);
  }
  assert.equal(snapshot({ "dev o.": other }, { "dev o.": 77 }, [competing]).reportKey, null);
  assert.equal(snapshot({ "dev o.": other }, {}, [sameInitial]).reportKey, null);
  assert.equal(snapshot({ "dev okonjo": { internetUnits: 0.5 } }, {}, [{ ...own, id: "other" }]), null);
});

test("short key is accepted only when unique in the roster and across report keys", () => {
  assert.equal(snapshot({ "dev o.": {} }, { "dev o.": 23 }).reportKey, "dev o.");
  assert.equal(snapshot({ "dev o.": {}, "dev owens": {} }, {}, []).reportKey, null);
  assert.equal(snapshot({ "dev o.": {} }, { "Dev O.": 23 }).reportKey, null);
  assert.equal(snapshot({ "dev okonjo": {}, "dev o.": {} }, { "dev o.": 23 }).reportKey, "dev okonjo");
});

test("a late snapshot cannot fill another store, month, account or associate", () => {
  const response = make({ "dev okonjo": {} }, {});
  const captured = salesHomeMonthSnapshot(response, "store", month, "own");
  assert.ok(currentSalesHomeMonth(captured, salesHomeMonthScope("store", month, "own"), "own", "own"));
  assert.equal(salesHomeMonthSnapshot(response, "another", month, "own"), null);
  assert.equal(salesHomeMonthSnapshot(response, "store", "2027-02", "own"), null);
  assert.equal(currentSalesHomeMonth(null, captured.scope, "own", "own"), null);
  assert.equal(currentSalesHomeMonth(captured, captured.scope, "own", "other"), null);
  for (const scope of [salesHomeMonthScope("another", month, "own"),
    salesHomeMonthScope("store", "2027-02", "own"), salesHomeMonthScope("store", month, "other")])
    assert.equal(currentSalesHomeMonth(captured, scope, "own", "own"), null);
});

test("the daily name identity rejects unlinked and duplicate normalized roster names", () => {
  assert.equal(snapshot({ "dev okonjo": {} }, {}).linkedFullName, "dev okonjo");
  assert.equal(snapshot({ "dev okonjo": {} }, {}, [
    { id: "other", name: "  DEV   OKONJO  " },
  ]), null);
  assert.equal(snapshot({ "dev okonjo": {} }, {}, [
    { id: "own", name: "A different name" },
  ]), null);
  assert.equal(salesHomeMonthSnapshot(make({ "dev okonjo": {} }, {}), "store", month, "unlinked"), null);
});

test("shared badge identity uses only unique exact or existing unambiguous short report keys", () => {
  const bob = {id:"bob",name:"Bob García"};
  assert.equal(snapshot({"dev okonjo":{}, "bob garcía":{}}, {}, [bob]).reportPeople.get("bob garcía"),"bob");
  assert.equal(snapshot({"dev okonjo":{}, "bob g.":{}}, {}, [bob]).reportPeople.get("bob g."),"bob");
  assert.equal(snapshot({"dev okonjo":{}, "bob g.":{}}, {}, [bob,{id:"another",name:"Bob Gordon"}]).reportPeople.has("bob g."),false);
  assert.equal(snapshot({"dev okonjo":{}, "bob garcía":{}}, {}, [bob,{...bob,id:"another"}]).reportPeople.has("bob garcía"),false);
  assert.equal(snapshot({"dev okonjo":{}, "bob garcía":{}}, {}, []).reportPeople.has("bob garcía"),false);
});
