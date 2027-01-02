import React from "react";
import { freshShort, freshText, lastUpload, whenText } from "./report-freshness.mjs";
import "./group-upload.css";

/* The hero's one line about reports. It used to be the loudest button on the
   card, amber and breathing until two files were in. Nobody at a store pulls
   those files now, so it says how fresh the figures are and opens the page. */
export function ReportsFresh({ data, Icon, onOpen }) {
  return (
    <button type="button" className="rs-fresh" onClick={onOpen} title={freshText(data)}>
      <Icon glyph="doc" size={11} /><span>{freshShort(data)}</span>
    </button>
  );
}

/* What each report last brought in. A time where there is one and plain words
   where there isn't: no boxes to tick, because there is nothing here to do. */
export function ReportsList({ data, month, thisMonth, imports = {}, Icon }) {
  const live = month === thisMonth;
  const when = (type, none) => {
    if (!live) return imports[type === "delivery-summary" ? "delivery" : type] ? "On file" : "Not on file";
    const u = lastUpload(data, type);
    return u ? `Updated ${whenText(u.t)}` : none;
  };
  const rows = [
    ["appointment", "Appointment", when("appointment", "Nothing yet this month")],
    ["video", "Video", when("video", "Nothing yet this month")],
    ["delivery", "Delivery Summary", when("delivery-summary", "Comes in by email")],
    ["delivery-campaign", "Campaign Delivery Summary", when("delivery-campaign", "Optional")],
  ];
  return (
    <ul className="rs-list">
      {rows.map(([k, name, text]) => (
        <li key={k}><Icon glyph="doc" size={13} /><b>{name}</b><span>{text}</span></li>
      ))}
    </ul>
  );
}
