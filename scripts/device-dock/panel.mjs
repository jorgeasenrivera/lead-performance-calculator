import { dockReport } from "./report.mjs";

const TARGETS = {
  "Live Floor": '.ar-room[data-room="floor"] .sf-seg-btn',
  "Phone Line": ".sfl-title",
};
const LIMIT_MS = 45000;
const TAP_LIMIT = 12;
const TAP_TIMEOUT_MS = 3000;

const panel = document.createElement("aside");
panel.setAttribute("aria-label", "Dock timing diagnostic");
Object.assign(panel.style, {
  position: "fixed", zIndex: "2147483647", left: "50%",
  top: "calc(env(safe-area-inset-top, 0px) + 2px)", transform: "translateX(-50%)",
  color: "#fff", background: "#172621", borderRadius: "8px", padding: "4px",
  maxWidth: "min(280px, calc(100vw - 16px))", width: "max-content", font: "12px system-ui",
  textAlign: "center",
});
const startButton = document.createElement("button");
startButton.type = "button";
startButton.textContent = "Start dock check";
startButton.style.minHeight = "44px";
const message = document.createElement("div");
message.setAttribute("role", "status");
message.textContent = "Open Phone Line. Hold still briefly, then tap Live Floor and Phone Line about five times each. Times are DOM estimates.";
const output = document.createElement("textarea");
output.readOnly = true;
output.hidden = true;
output.rows = 6;
output.setAttribute("aria-label", "Anonymous dock timing report");
const copy = document.createElement("button");
copy.type = "button";
copy.textContent = "Copy report";
copy.hidden = true;
copy.style.minHeight = "44px";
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
panel.append(startButton, copy, message, output);
document.body.append(panel);

let stop;
startButton.addEventListener("click", () => {
  if (stop) return stop("manual");
  const dock = document.querySelector(".sales-room-dock");
  const stack = document.querySelector(".ar-stack");
  if (!dock || !stack || document.hidden) {
    message.textContent = "Open a Sales room before starting";
    return;
  }

  const samples = [], frames = [];
  let pending, raf, deadline;
  const selected = () => dock.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute("aria-label");
  function settle(outcome, now) {
    if (!pending) return;
    Object.assign(pending, { outcome, end: now });
    pending = null;
    dom.disconnect();
  }
  const nav = new MutationObserver(() => {
    if (!pending) return;
    const active = selected();
    if (active === pending.to) pending.selected ??= performance.now();
    else if (pending.selected != null || (active && active !== pending.from)) settle("interrupted", performance.now());
  });
  const dom = new MutationObserver(() => {
    if (pending && pending.targetMutation == null) {
      const target = stack.querySelector(TARGETS[pending.to]);
      if (target && !target.closest("[hidden]")) pending.targetMutation = performance.now();
    }
  });
  const click = event => {
    const tab = event.target.closest?.('.sales-room-dock [role="tab"]');
    if (!event.isTrusted || !tab || !dock.contains(tab)) return;
    const now = performance.now();
    const from = selected(), to = tab.getAttribute("aria-label");
    if (pending && pending.to !== to) settle("interrupted", now);
    if (pending || from === to || !Object.hasOwn(TARGETS, from) || !Object.hasOwn(TARGETS, to)) return;
    if (samples.length === TAP_LIMIT) return;
    pending = { direction: to === "Live Floor" ? "Phone to Floor" : "Floor to Phone", from, to, start: now };
    samples.push(pending);
    dom.observe(stack, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
  };
  const frame = time => {
    frames.push(time);
    if (pending) {
      const now = performance.now();
      pending.firstFrame ??= now;
      if (now - pending.start >= TAP_TIMEOUT_MS) settle("timeout", now);
      else if (!dock.isConnected || !stack.isConnected) settle("interrupted", now);
      else if (pending.selected != null) {
        // Same target and visibility predicate as Feel. No geometry reads on
        // click or while idle. This callback is a DOM proxy, not a paint time.
        const target = document.querySelector(TARGETS[pending.to]);
        if (target) {
          const box = target.getBoundingClientRect();
          if (box.width > 0 && box.height > 0 && !target.closest("[hidden]")) {
            pending.visible = performance.now();
            settle("visible", pending.visible);
          }
        }
      }
    }
    raf = requestAnimationFrame(frame);
  };
  const hidden = () => { if (document.hidden) stop("page hidden"); };

  stop = reason => {
    settle("stopped", performance.now());
    clearTimeout(deadline);
    cancelAnimationFrame(raf);
    nav.disconnect();
    dom.disconnect();
    document.removeEventListener("click", click, true);
    document.removeEventListener("visibilitychange", hidden);
    stop = null;
    output.value = JSON.stringify(dockReport(samples, frames, reason));
    startButton.textContent = "Start dock check";
    message.textContent = "DOM and frame callback estimate only. Recording may affect timing.";
    output.hidden = copy.hidden = false;
  };
  output.hidden = copy.hidden = true;
  output.value = "";
  startButton.textContent = "Stop dock check";
  message.textContent = "Hold still briefly, then alternate Phone Line and Live Floor.";
  nav.observe(dock, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  document.addEventListener("click", click, { capture: true, passive: true });
  document.addEventListener("visibilitychange", hidden);
  deadline = setTimeout(() => stop("time limit"), LIMIT_MS);
  raf = requestAnimationFrame(frame);
});
