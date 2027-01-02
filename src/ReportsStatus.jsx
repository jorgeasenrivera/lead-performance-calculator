import React from "react";
import { freshShort, freshText } from "./report-freshness.mjs";
import "./group-upload.css";

/* The hero's one line about reports. It used to be the loudest button on the
   card, amber and breathing until two files were in. One person uploads
   them for every store now, so it says how fresh the figures are and opens the page. */
export function ReportsFresh({ data, Icon, onOpen }) {
  return (
    <button type="button" className="rs-fresh" onClick={onOpen} title={freshText(data)}>
      <Icon glyph="doc" size={11} /><span>{freshShort(data)}</span>
    </button>
  );
}
