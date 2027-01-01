import { frameReport, IDLE_MS, LIMIT_MS } from "./report.mjs";

const rooms = new Map([["Home", "Home"], ["Live Floor", "Floor"], ["Phone Line", "Phone"]]);
const panel = document.createElement("aside");
panel.setAttribute("aria-label", "Device frame diagnostic");
Object.assign(panel.style, {
  position: "fixed", zIndex: "2147483647", left: "50%",
  top: "calc(env(safe-area-inset-top, 0px) + 4px)", transform: "translateX(-50%)",
  color: "#fff", background: "#172621", borderRadius: "8px",
  padding: "4px", font: "13px system-ui", textAlign: "center",
});
const button = document.createElement("button");
button.type = "button";
button.textContent = "Start frame check";
button.style.minHeight = "44px";
const message = document.createElement("div");
message.setAttribute("role", "status");
const output = document.createElement("textarea");
output.readOnly = true;
output.hidden = true;
output.rows = 7;
output.setAttribute("aria-label", "Anonymous frame report");
const copy = document.createElement("button");
copy.type = "button";
copy.textContent = "Copy report";
copy.hidden = true;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    message.textContent = "Report copied";
  } catch {
    output.focus();
    output.select();
    message.textContent = "Select and copy the report manually";
  }
});
panel.append(button, copy, message, output);
document.body.append(panel);

let stop;
button.addEventListener("click", () => {
  if (stop) return stop("stopped");
  const dock = document.querySelector(".sales-room-dock");
  if (!dock || document.hidden) {
    message.textContent = "Open a Sales room before starting";
    return;
  }
  const frames = [], events = [], routes = [];
  const began = performance.now();
  let frame, lastRoom, touching = false;
  const roomChanged = () => {
    const room = rooms.get(dock.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute("aria-label"));
    if (!room || room === lastRoom) return;
    lastRoom = room;
    routes.push([performance.now(), room]);
  };
  const observer = new MutationObserver(roomChanged);
  observer.observe(dock, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  roomChanged();
  const sample = time => {
    if (time >= began) frames.push(time);
    frame = requestAnimationFrame(sample);
  };
  const touch = event => {
    if (!event.isTrusted || panel.contains(event.target)) return;
    if (event.type === "touchstart" && !touching) {
      touching = true;
      events.push([performance.now(), "start"]);
    } else if (touching && (event.type === "touchcancel" || !event.touches.length)) {
      touching = false;
      events.push([performance.now(), event.type === "touchcancel" ? "cancel" : "end"]);
    }
  };
  const eventsToWatch = ["touchstart", "touchend", "touchcancel"];
  for (const type of eventsToWatch) document.addEventListener(type, touch, { capture: true, passive: true });
  const hidden = () => { if (document.hidden) stop("page hidden"); };
  document.addEventListener("visibilitychange", hidden);
  output.hidden = copy.hidden = true;
  output.value = "";
  button.textContent = "Stop frame check";
  message.textContent = "Hold still for one second";
  const ready = setTimeout(() => { message.textContent = "Swipe normally"; }, IDLE_MS);
  const deadline = setTimeout(() => stop("time limit"), LIMIT_MS);
  frame = requestAnimationFrame(sample);
  stop = reason => {
    const ended = performance.now();
    clearTimeout(ready);
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    observer.disconnect();
    for (const type of eventsToWatch) document.removeEventListener(type, touch, true);
    document.removeEventListener("visibilitychange", hidden);
    stop = null;
    button.textContent = "Start frame check";
    message.textContent = "Frame check complete";
    output.value = JSON.stringify(frameReport(frames, events, routes, began, ended, reason));
    output.hidden = copy.hidden = false;
  };
});
