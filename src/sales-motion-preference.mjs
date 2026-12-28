export const salesMotionKey = account => typeof account === "string" && account
  ? "lpcf:pref:reduce-motion:" + encodeURIComponent(account) : null;

export function readSalesMotion(storage, key) {
  try { return Boolean(key && storage()?.getItem(key) === "1"); }
  catch { return false; }
}

export function writeSalesMotion(storage, key, enabled) {
  if (!key) return false;
  try { storage().setItem(key, enabled ? "1" : "0"); return true; }
  catch { return false; }
}

export function reduceSalesMotion(preference, matchMedia) {
  if (preference) return true;
  try { return Boolean(matchMedia?.("(prefers-reduced-motion: reduce)").matches); }
  catch { return false; }
}
