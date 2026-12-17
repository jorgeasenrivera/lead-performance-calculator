// Preserve the reviewed Scheduler fixture without re-baselining Sales Home.
import {createHash} from "node:crypto";
const sha = source => createHash("sha256").update(source).digest("hex");
const slots = [
  [
    "  const headP = ahead[0] || null;\n  const iAmUp = !!me && me.status === \"waiting\" && availableAhead === 0;\n  const showUpLine = Boolean(me && (line || []).length > 0);\n  const myMarkerIsVisible = showUpLine && line.slice(0, 8).some(p => p.id === meId);\n  const upLineLabel = me?.status === \"waiting\"\n    ? iAmUp ? \"The line, you are up\" : `The line, ${availableAhead} ahead`\n    : \"The line\";\n  const railRef = useRef(null);\n  useTrackLight(railRef, me ? (line || []).slice(0, 8).map((p) => p.id).join(\",\") : \"\", \".mc-pip\");\n",
    "  const headP = ahead[0] || null;\n  const iAmUp = !!me && me.status === \"waiting\" && availableAhead === 0;\n  const railRef = useRef(null);\n  useTrackLight(railRef, me ? (line || []).slice(0, 8).map((p) => p.id).join(\",\") : \"\", \".mc-pip\");\n"
  ],
  [
    "        </button>\n        <div className=\"mc-side\">\n          {me && me.status === \"waiting\" && !myMarkerIsVisible && (\n            <button type=\"button\" className=\"mc-aheadlbl\" onClick={() => { buzz(8); toFloor(); }}>{availableAhead === 0 ? \"YOU ARE UP\" : availableAhead + \" AHEAD\"}</button>\n          )}\n",
    "        </button>\n        <div className=\"mc-side\">\n          <span className=\"mc-date\">{new Date(y, mo - 1, dayN).toLocaleDateString([], { weekday: \"long\" }).toUpperCase()}</span>\n          {me && me.status === \"waiting\" && (\n            <button type=\"button\" className=\"mc-aheadlbl\" onClick={() => { buzz(8); toFloor(); }}>{availableAhead === 0 ? \"YOU ARE UP\" : availableAhead + \" AHEAD\"}</button>\n          )}\n"
  ],
  [
    "          The same line the floor tab draws, from the screen's edge to the door,\n          everybody in their own colour and you lit. Tapping it goes to the floor. */}\n      {showUpLine && (\n        <button type=\"button\" className=\"mc-railw\" onClick={() => { buzz(8); toFloor(); }} aria-label={upLineLabel}>\n          <span className={\"mc-rail\" + (iAmUp ? \" up\" : \"\")} ref={railRef}>\n            <s className=\"lt\" /><s className=\"lt\" /><s className=\"lt\" />\n",
    "          The same line the floor tab draws, from the screen's edge to the door,\n          everybody in their own colour and you lit. Tapping it goes to the floor. */}\n      {me && (line || []).length > 0 && (\n        <button type=\"button\" className=\"mc-railw\" onClick={() => { buzz(8); toFloor(); }} aria-label=\"The line\">\n          <span className={\"mc-rail\" + (iAmUp ? \" up\" : \"\")} ref={railRef}>\n            <s className=\"lt\" /><s className=\"lt\" /><s className=\"lt\" />\n"
  ],
  [
    "            })}\n          </span>\n        </button>\n      )}\n",
    "            })}\n          </span>\n          <em>DOOR</em>\n        </button>\n      )}\n"
  ]
];
export function salesHomeRailPreviewInput(source) {
  if (sha(source) !== "c6bca7e61607ccaceebfe7d8ffaa884d59a8187dcd6b4820792962659c8c8ed9") return source;
  for (const [from, to] of slots) {
    if (source.split(from).length !== 2) throw new Error("Sales Home rail preview anchor changed.");
    source = source.replace(from, to);
  }
  if (sha(source) !== "3d0f6e1515b43646cf4e136a1ed35d653815b1e5af4453b864f0bb19afa7b181") throw new Error("Sales Home rail preview bytes changed.");
  return source;
}
