/* The line on the lock screen, from JavaScript. One shape for two platforms:
   an iOS Live Activity, and on Android a Live Update, which is Android 16's
   name for the same idea drawn as a promoted ongoing notification. Absent on
   the simulator's older images and on any iOS before 16.2, in which case every
   call here is a quiet no-op and `available` is false. On an Android before 16
   the module is there and posts the same ongoing notification with the same
   buttons; it simply is not promoted to the status bar chip, which is what
   `enabled()` reports. */
import { requireOptionalNativeModule } from "expo-modules-core";

const Native = requireOptionalNativeModule("SageLive");

export const available = !!Native;

export async function enabled() {
  if (!Native) return false;
  try { return !!(await Native.enabled()); } catch (e) { return false; }
}

/** Start the line on the lock screen, or move the one already there. */
export async function start(attrs, state) {
  if (!Native) return null;
  try { return await Native.start(attrs || {}, state || {}); } catch (e) { return null; }
}

export async function update(state) {
  if (!Native) return false;
  try { return !!(await Native.update(state || {})); } catch (e) { return false; }
}

export async function end() {
  if (!Native) return false;
  try { return !!(await Native.end()); } catch (e) { return false; }
}

/** iOS only. kind is "pts" (push-to-start, iOS 17.2+) or "activity" (a running
    one). Android has no equivalent: the card is posted by the app, and the
    server reaches an Android phone with the ordinary push it already sends. */
export function addTokenListener(fn) {
  if (!Native) return { remove() {} };
  return Native.addListener("onToken", fn);
}

/** A button pressed on the Live Activity: { action } with one of the floor's
    words (lunch, away, back, take, pass, fly, to, done, ack, ...) or the phone
    lane's (take-desk, pass-desk, leave-desk, lunch-desk, lunch-line, away-line,
    back-line). */
export function addActionListener(fn) {
  if (!Native) return { remove() {} };
  return Native.addListener("onAction", fn);
}

/** A press that happened while nobody was listening, once. */
export async function pendingAction() {
  if (!Native) return null;
  try { return (await Native.pendingAction()) || null; } catch (e) { return null; }
}

/** The page's session and whereabouts, for the buttons to act through the API:
    { token, exp, apiBase, store, date }. */
export function setSession(s) {
  if (!Native) return;
  try { Native.setSession(s || {}); } catch (e) {}
}

/** Whether an activity is on the lock screen right now. */
export async function isRunning() {
  if (!Native) return false;
  try { return !!(await Native.isRunning()); } catch (e) { return false; }
}

/* ---- leaving the lot (iOS) ----
   One circle around the lot while somebody is on the floor; iOS says when the
   phone leaves it, app closed or not, and the app marks them away with the lot
   pass (api/_lot-pass.mjs). No-ops on Android and wherever the module is
   older than this, which is how an older build behaves. */
const lotHere = () => !!(Native && typeof Native.watchLot === "function");

export function watchLot({ lat, lng, radius }, pass, apiBase) {
  if (!lotHere()) return false;
  try { Native.watchLot(Number(lat), Number(lng), Number(radius) || 150, pass || null, apiBase || null); return true; } catch (e) { return false; }
}

export function setLotPass(pass) {
  if (!lotHere()) return;
  try { Native.setLotPass(pass || null); } catch (e) {}
}

export function stopLot() {
  if (!lotHere()) return;
  try { Native.stopLot(); } catch (e) {}
}

/** The upgrade to Always, which iOS shows once. */
export function askLotAlways() {
  if (!lotHere()) return;
  try { Native.askLotAlways(); } catch (e) {}
}

/** { permission: "always" | "inUse" | "denied" | "undetermined", watching } */
export async function lotStatus() {
  if (!lotHere()) return { permission: "undetermined", watching: false };
  try { return await Native.lotStatus(); } catch (e) { return { permission: "undetermined", watching: false }; }
}
