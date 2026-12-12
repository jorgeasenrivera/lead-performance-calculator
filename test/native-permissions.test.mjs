/* The app asks for what it uses and nothing else (C93, B2, 24 September).
   The camera permission sat in app.json with no camera code anywhere: the
   floor's QR is read by the phone's own Camera app, which then opens Sage. A
   reviewer who finds a permission the app never asks for can ask why, and the
   store listing would declare something Sage does not do. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = JSON.parse(fs.readFileSync(new URL("../native/app.json", import.meta.url), "utf8")).expo;
const pkg = JSON.parse(fs.readFileSync(new URL("../native/package.json", import.meta.url), "utf8"));

test("no camera permission without a camera to use it", () => {
  const usesCamera = Object.keys(pkg.dependencies || {}).some((d) => /camera|barcode/i.test(d));
  if (usesCamera) return;   // a real camera feature brings its own permission back
  assert.equal(app.ios.infoPlist.NSCameraUsageDescription, undefined, "iOS declares a camera it never opens");
  assert.ok(!(app.android.permissions || []).includes("CAMERA"), "Android declares a camera it never opens");
});

test("the lot is watched by region monitoring, never with the location background mode", () => {
  /* Build 54 was turned down under guideline 2.5.4 (14 November): the location
     background mode, used only to know when staff left the lot. Leaving the
     lot is now plain iOS region monitoring (SageLot.swift), which launches the
     app on the crossing with Always and needs no background mode. So the plist
     must not declare the mode, nothing may turn it back on, and nothing may
     ask for a stream of positions with the app closed. */
  const plist = app.ios.infoPlist;
  assert.ok(!(plist.UIBackgroundModes || []).includes("location"), "iOS declares the location background mode");
  assert.ok(plist.NSLocationAlwaysAndWhenInUseUsageDescription && plist.NSLocationWhenInUseUsageDescription,
    "region monitoring needs Always, and iOS needs the reason for it");
  const loc = (app.plugins || []).find((p) => Array.isArray(p) && p[0] === "expo-location");
  assert.ok(loc, "expo-location is configured");
  assert.equal(loc[1].isIosBackgroundLocationEnabled, false, "the plugin would add the background mode back");
  assert.equal(loc[1].locationAlwaysAndWhenInUsePermission, plist.NSLocationAlwaysAndWhenInUseUsageDescription,
    "the plugin and the plist give iOS the same reason");
  assert.ok(!(app.android.permissions || []).includes("ACCESS_BACKGROUND_LOCATION"), "Android asks for background location it never uses");
  const shell = fs.readFileSync(new URL("../native/App.js", import.meta.url), "utf8");
  assert.ok(!/requestBackgroundPermissionsAsync|startGeofencingAsync|startLocationUpdatesAsync/.test(shell),
    "the shell starts expo-location's background work, which needs the mode");
  const lot = fs.readFileSync(new URL("../native/modules/sage-live/ios/SageLot.swift", import.meta.url), "utf8");
  assert.ok(/startMonitoring\(for: r\)/.test(lot) && /notifyOnExit = true/.test(lot), "the lot is a monitored region");
  assert.ok(!/startUpdatingLocation|allowsBackgroundLocationUpdates|startMonitoringSignificantLocationChanges|CLBackgroundActivitySession/.test(lot),
    "and nothing in it follows the phone");
  const cfg = JSON.parse(fs.readFileSync(new URL("../native/modules/sage-live/expo-module.config.json", import.meta.url), "utf8"));
  assert.ok((cfg.apple.appDelegateSubscribers || []).includes("SageLotAppDelegate"),
    "the watch is made at launch, so a relaunch for a crossing finds it");
});
