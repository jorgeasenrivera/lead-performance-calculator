/**
 * Sage, the phone app.
 * -------------------------------------------------------------------------
 * The whole product already lives on the site: the corner, the line, the floor,
 * the ticket. This shell gives it the two things a browser tab cannot be: an
 * icon on the phone that opens straight into it, and a way to be reached when
 * the screen is off. Everything else is the site, loaded full screen.
 *
 * What the shell does, and nothing more:
 *   - loads the site in a WebView that keeps its own storage, so signing in
 *     happens once and the account door does the rest every morning after;
 *   - asks for notification permission, fetches the device's own push token
 *     (APNs on iOS, FCM on Android) and hands it to the page, which registers
 *     it against the signed-in account through /api/register-device. The
 *     shell never sees the session; the page never sees anything it did not
 *     already have;
 *   - on iOS, hands the page the Live Activity tokens too (push-to-start, and
 *     each running activity's own), and puts the line on the lock screen the
 *     moment the page says where the person stands, so the server only has to
 *     keep it moving;
 *   - turns the page's "buzz" into a real haptic, which WebViews swallow;
 *   - opens outside links in the phone's browser rather than inside itself.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as Application from "expo-application";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import Constants from "expo-constants";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as SageLive from "./modules/sage-live";

SplashScreen.preventAutoHideAsync().catch(() => {});

/* ---- a push that redraws the card ----
   Android's Live Update is posted by the app, not by the server, so a phone
   whose app the system has since killed would otherwise keep showing whatever
   the line looked like when it was last awake. The server already sends a
   data-only message on every change for exactly this reason; it now carries the
   same content state the iOS activity is sent, and this task, which the system
   starts whether or not the app is running, redraws the card from it. iOS does
   not come through here: ActivityKit moves its own card.

   A registration that fails is not worth a crash. The card then goes stale
   while the app is gone and is right again the moment it is opened. */
const PUSH_TASK = "sage-push";
TaskManager.defineTask(PUSH_TASK, async ({ data, error }) => {
  try {
    if (error || Platform.OS !== "android" || !SageLive.available) return;
    const d = (data && (data.data || data)) || {};
    const body = d.notification && d.notification.data ? d.notification.data : d;
    const kind = String(body.kind || "");
    if (kind === "end") { await SageLive.end(); return; }
    if (!body.state) return;
    let state = null;
    try { state = JSON.parse(String(body.state)); } catch (e) { return; }
    if (!state || typeof state !== "object") return;
    // start rather than update: the card may have been ended, or never posted
    // on this launch, and start is the call that copes with both.
    await SageLive.start({ store: String(body.store || ""), date: "", kind: String(body.kind || "floor") }, state);
  } catch (e) { /* a card that did not redraw is not worth a crash */ }
});

/* ---- the lot ----
   Jorge, 10 December: an associate who leaves the lot comes off Live Floor and
   the phone line, because they went to lunch or forgot to clock out.

   The phone used to watch the lot through expo-location's geofencing, which
   only runs with the location background mode in the plist, and App Review
   turned build 54 down for that mode on 14 November (guideline 2.5.4). The
   watch now lives in the native module (SageLot.swift): plain iOS region
   monitoring, which launches the app on the crossing by itself with location
   "Always" and no background mode. See the lot pass below for how a closed
   app acts.

   A phone updated from build 54 may still have the old expo-location fence
   registered, and iOS keeps a region across an update. It is cleared at
   launch. The old task name stays defined, as a no-op, so a wake that lands
   before the clear finds something to run. */
const LOT_TASK = "sage-lot";
TaskManager.defineTask(LOT_TASK, async () => {});
async function clearOldLotWatch() {
  try {
    if (await Location.hasStartedGeofencingAsync(LOT_TASK)) await Location.stopGeofencingAsync(LOT_TASK);
  } catch (e) { /* nothing registered, or nothing to clear it with */ }
}

/* The lot pass: the page's session lasts about an hour, and a crossing comes
   hours later with no page. So while somebody is on the floor the shell trades
   the fresh session for a pass that can only mark this person away on this
   store's day (api/_lot-pass.mjs), and hands it to the native watch. Null when
   it could not be had; the watch then only asks them to open Sage. */
async function fetchLotPass(session) {
  try {
    const s = session || {};
    if (!s.token || !s.apiBase || !s.store || !s.date) return null;
    const r = await fetch(String(s.apiBase).replace(/\/$/, "") + "/api/queue-action", {
      method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.token },
      body: JSON.stringify({ store: s.store, date: s.date, action: "lot-pass" }),
    });
    const j = r.ok ? await r.json() : null;
    return j && typeof j.pass === "string" ? j.pass : null;
  } catch (e) { return null; }
}

const SITE = (Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.siteUrl) || "https://www.sageonline.io";
/* The site's own name, with or without www: sageonline.io redirects to
   www.sageonline.io and both are inside. Anything else is outside. */
const SITE_HOST = (() => { try { return new URL(SITE).hostname.replace(/^www\./, ""); } catch (e) { return ""; } })();
const isOurs = (url) => {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === SITE_HOST || h.endsWith("." + SITE_HOST);
  } catch (e) { return false; }
};
const INK = "#15211B";

/* A notification that arrives while the app is open still shows: a salesperson
   with the corner up and the phone face-up on the desk is exactly who "you're
   up" is for. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

/* The phone's own push token, the kind the API already speaks: raw APNs on iOS
   and raw FCM on Android. Null on a simulator, or when the person said no. */
async function readPushToken() {
  if (!Device.isDevice) return null;
  const { status: had } = await Notifications.getPermissionsAsync();
  let status = had;
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("floor", {
      name: "The floor", importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250], lightColor: "#E9CE96",
    });
  }
  const t = await Notifications.getDevicePushTokenAsync();
  return t && t.data ? String(t.data) : null;
}

async function readDeviceId() {
  try {
    if (Platform.OS === "android") return Application.getAndroidId() || "android";
    const id = await Application.getIosIdForVendorAsync();
    return id || "ios";
  } catch (e) { return Platform.OS; }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const web = useRef(null);
  /* The phone's own insets: the notch or island, the home bar, and on Android
     the three-button bar, measured natively and handed to the page as CSS
     variables. iOS pages can read these through env() as well; Android's
     WebView cannot, so this is how edge to edge stays tappable there. */
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  /* The page could not be fetched at all: no signal on the lot, or the site
     down. The splash used to sit there for good. Now it comes down and says
     so, with the one thing to press. A failure after the page is up is the
     page's own to handle; it remembers its data and says when it is stale. */
  const [failed, setFailed] = useState(false);
  /* The build number travels with the rest of the handoff. iOS Settings shows
     only the marketing version, which is 1.0.0 for every build ever made, so
     "which build is this?" has cost this project several hours and one whole
     afternoon of chasing a bug that was simply an old binary. The page stamps
     it in the corner beside its own version; a screenshot of any screen now
     answers the question. */
  const [native, setNative] = useState({ loc: true, platform: Platform.OS, deviceId: null, pushToken: null, ptsToken: null, activityToken: null,
    build: Application.nativeBuildVersion || null });
  /* ---- the safe areas belong to the page ----
     The page runs under the clock and the home bar, the way it does in Safari
     with the toolbars hidden, and pads itself with env(safe-area-inset-*):
     the ground stays continuous instead of meeting a flat strip of a nearly
     matching colour, and the header is pushed below the strip iOS keeps for
     itself so it can still be tapped. The colour the page reports (its
     theme-color meta) decides only whether the clock is drawn light or dark. */
  const [chrome, setChrome] = useState(INK);
  const lightChrome = (() => {
    const m = /^#([0-9a-f]{6})$/i.exec(chrome);
    if (!m) return false;
    const v = parseInt(m[1], 16);
    const lum = 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
    return lum > 140;
  })();

  useEffect(() => {
    let dead = false;
    (async () => {
      const deviceId = await readDeviceId();
      let pushToken = null;
      try { pushToken = await readPushToken(); } catch (e) { pushToken = null; }
      if (!dead) setNative((n) => ({ ...n, platform: Platform.OS, deviceId, pushToken }));
    })();
    return () => { dead = true; };
  }, []);

  /* ---- location, asked once ----
     Asked here, at the first open, while the app is in use. The upgrade to
     Always waits for the moment somebody first gets on the floor (the lot,
     below), so the question comes next to its reason. The page asked the WebView's own question at every join once, which is the
     prompt Jorge kept seeing (18 September). The page asks this shell for a
     fix now ("loc" below), so inside the app the WebView never asks at all. */
  useEffect(() => {
    clearOldLotWatch();
    (async () => {
      try {
        await Location.requestForegroundPermissionsAsync();
      } catch (e) { /* no permission is no fix, and the page treats no fix as no answer */ }
    })();
  }, []);

  /* ---- the prompt to come back ----
     The line lives on the lock screen whether the app is open or not, as long
     as an activity is running. If the app goes to the background while the
     person is in line and no activity is up (an older iOS, or they dismissed
     it), a note fifteen minutes later asks them to open Sage so the line comes
     back. Coming back to the foreground cancels it. */
  const inLine = useRef(false);
  useEffect(() => {
    if (!SageLive.available) return;
    let noteId = null;
    const sub = AppState.addEventListener("change", async (st) => {
      try {
        if (st === "active") {
          if (noteId) { await Notifications.cancelScheduledNotificationAsync(noteId); noteId = null; }
          return;
        }
        if (st !== "background" || !inLine.current) return;
        if (await SageLive.isRunning()) return;
        noteId = await Notifications.scheduleNotificationAsync({
          content: { title: "You're still in line", body: "Open Sage so the line stays on your lock screen.", sound: false },
          trigger: { seconds: 15 * 60 },
        });
      } catch (e) { /* a note that fails to schedule is not worth a crash */ }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android" || !SageLive.available) return;
    Notifications.registerTaskAsync(PUSH_TASK).catch(() => {});
  }, []);

  /* ---- the lot, watched while somebody is on the floor ----
     The page sends the lot as one circle while they are on the floor, and
     off when they are not. The circle goes to the native watch with a pass
     minted from the newest session; a new session or a new day mints again.
     iOS only: on Android the module has no watch and every call is a no-op. */
  const sessionRef = useRef(null);
  const lotRef = useRef({ circle: null, minted: "", asked: false });
  const syncLot = useCallback(async () => {
    const L = lotRef.current;
    const c = L.circle;
    if (!c || !c.on || Platform.OS !== "ios") { SageLive.stopLot(); L.minted = ""; return; }
    if (!L.asked) { L.asked = true; SageLive.askLotAlways(); }
    const s = sessionRef.current || {};
    const want = s.token && s.store && s.date ? `${s.store}:${s.date}` : "";
    let pass = null;
    if (want && want !== L.minted) {
      pass = await fetchLotPass(s);
      if (pass) L.minted = want;
    }
    SageLive.watchLot({ lat: c.lat, lng: c.lng, radius: c.radius }, pass, s.apiBase || null);
  }, []);

  /* ---- buttons pressed on the lock screen ----
     The activity's buttons run as App Intents in this process. With a session
     in hand they act through /api/queue-action themselves; only when that is
     not possible do they hand the page one word to do it with its own session,
     which is what arrives here. A press before the page is up waits for it. */
  const pendingAct = useRef([]);
  const relayAct = useCallback((action) => {
    if (!action) return;
    if (!ready || !web.current) { pendingAct.current.push(action); return; }
    web.current.injectJavaScript(`(function(){ try { window.dispatchEvent(new CustomEvent("lpc:action", { detail: { action: ${JSON.stringify(String(action))} } })); } catch (e) {} })(); true;`);
  }, [ready]);
  useEffect(() => {
    if (!SageLive.available) return;
    const sub = SageLive.addActionListener((e) => relayAct(e && e.action));
    SageLive.pendingAction().then((a) => { if (a) relayAct(a); });
    return () => sub.remove();
  }, [relayAct]);

  useEffect(() => {
    if (!ready || !web.current) return;
    const q = pendingAct.current; pendingAct.current = [];
    for (const a of q) relayAct(a);
  }, [ready, relayAct]);

  /* ---- the Live Activity's tokens ----
     Two more ways to reach this phone, both from ActivityKit and both handed to
     the page like the device token: the push-to-start token lets the server put
     the line on the lock screen unasked (iOS 17.2+); a running activity's own
     token lets it move that one. Either arriving re-sends the handoff, and the
     page registers whatever is new. */
  useEffect(() => {
    if (Platform.OS !== "ios" || !SageLive.available) return;
    const sub = SageLive.addTokenListener((e) => {
      if (!e || !e.token) return;
      setNative((n) => (e.kind === "pts" ? { ...n, ptsToken: e.token } : { ...n, activityToken: e.token }));
    });
    return () => sub.remove();
  }, []);

  /* Handed to the page as a plain object plus an event, so a page that loaded
     before the token arrived still hears about it. The page does the
     registering, with its own session. */
  const handoff = useMemo(() => `
    (function(){
      try {
        window.__lpcNative = ${JSON.stringify(native)};
        window.dispatchEvent(new CustomEvent("lpc:native", { detail: window.__lpcNative }));
      } catch (e) {}
    })(); true;`, [native]);
  useEffect(() => { if (ready && web.current) web.current.injectJavaScript(handoff); }, [handoff, ready]);
  const insetJs = useMemo(() => `
    (function(){
      try {
        var r = document.documentElement.style;
        r.setProperty("--shell-inset-top", "${Math.round(insets.top)}px");
        r.setProperty("--shell-inset-bottom", "${Math.round(insets.bottom)}px");
        r.setProperty("--shell-inset-left", "${Math.round(insets.left)}px");
        r.setProperty("--shell-inset-right", "${Math.round(insets.right)}px");
      } catch (e) {}
    })(); true;`, [insets.top, insets.bottom, insets.left, insets.right]);
  useEffect(() => { if (ready && web.current) web.current.injectJavaScript(insetJs); }, [insetJs, ready]);

  /* Android's back button walks the site's history rather than leaving. */
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (web.current) { web.current.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((e) => {
    let msg = null;
    try { msg = JSON.parse(e.nativeEvent.data); } catch (err) { return; }
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "theme" && typeof msg.payload === "string" && /^#[0-9a-f]{6}$/i.test(msg.payload)) {
      setChrome(msg.payload);
      return;
    }
    /* The page's session, kept for the Live Activity's buttons: they act
       through the site's API with it, so a press works with the app closed. */
    if (msg.type === "session" && msg.payload && typeof msg.payload === "object") {
      sessionRef.current = msg.payload;
      if (SageLive.available) SageLive.setSession(msg.payload);
      if (lotRef.current.circle) syncLot();
      return;
    }
    /* Where the lot is, while they are on the floor; off when they are not. */
    if (msg.type === "fence") {
      const c = msg.payload && typeof msg.payload === "object" ? msg.payload : null;
      const ok = c && c.on && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng));
      lotRef.current.circle = ok ? { on: true, lat: Number(c.lat), lng: Number(c.lng), radius: Number(c.radius) || 150 } : null;
      syncLot();
      return;
    }
    /* A fix for the page, from the app's own permission rather than the
       WebView's. Answered with the request's id, so two asks cannot cross,
       and with an error rather than silence when there is nothing to give. */
    if (msg.type === "loc") {
      const id = msg.payload && msg.payload.id != null ? String(msg.payload.id) : "";
      (async () => {
        let detail = { id, error: "no fix" };
        try {
          const perm = await Location.getForegroundPermissionsAsync();
          if (!perm.granted) detail = { id, error: "denied" };
          else {
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            if (pos && pos.coords) detail = { id, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
          }
        } catch (e) { detail = { id, error: "no fix" }; }
        if (web.current) web.current.injectJavaScript(`(function(){ try { window.dispatchEvent(new CustomEvent("lpc:loc", { detail: ${JSON.stringify(detail)} })); } catch (e) {} })(); true;`);
      })();
      return;
    }
    /* The page's haptic vocabulary, played as Apple's tuned types rather than
       a motor duration: a name comes with the pattern, and the name wins here.
       A bare pattern (an older page, or a tap) plays as before. */
    if (msg.type === "buzz") {
      const p = msg.payload;
      const name = p && typeof p === "object" && !Array.isArray(p) ? p.name : null;
      const pat = p && typeof p === "object" && !Array.isArray(p) ? p.pattern : p;
      const H = Haptics;
      const then = (ms, f) => new Promise((r) => setTimeout(r, ms)).then(f);
      const play = {
        tick: () => H.selectionAsync(),
        taken: () => H.notificationAsync(H.NotificationFeedbackType.Success),
        sent: () => H.impactAsync(H.ImpactFeedbackStyle.Medium).then(() => then(90, () => H.impactAsync(H.ImpactFeedbackStyle.Light))),
        asked: () => H.notificationAsync(H.NotificationFeedbackType.Warning),
        up: () => H.impactAsync(H.ImpactFeedbackStyle.Light).then(() => then(90, () => H.impactAsync(H.ImpactFeedbackStyle.Light))).then(() => then(90, () => H.impactAsync(H.ImpactFeedbackStyle.Heavy))),
        refused: () => H.notificationAsync(H.NotificationFeedbackType.Error),
      }[name];
      if (play) { play().catch(() => {}); return; }
      const heavy = Array.isArray(pat) ? pat.length > 1 : Number(pat) >= 20;
      H.impactAsync(heavy ? H.ImpactFeedbackStyle.Heavy : H.ImpactFeedbackStyle.Light).catch(() => {});
      return;
    }
    /* "queue" carries the person's standing: which line, how many ahead, and
       whether they are up. The page sends it whenever it changes while they are
       on the line, so this is the fastest way onto the lock screen: the server's
       push follows a moment later and finds the activity already there. Off the
       line (with a customer, lunch, away) takes it down; the server does the same
       for a phone that was not open. */
    if (msg.type === "queue" && SageLive.available) {
      const q = msg.payload || {};
      inLine.current = ["waiting", "up", "customer", "lunch", "away"].includes(String(q.status || ""));
      /* Standing with a customer keeps the card up now: that is where the FlyBy
         and T.O. buttons live. Lunch and away stay too, with the way back. */
      const waiting = ["waiting", "up", "customer", "lunch", "away"].includes(String(q.status || ""));
      const state = { ahead: Number(q.ahead) || 0, up: q.status === "up", status: q.status === "up" ? "waiting" : String(q.status || "waiting"), label: String(q.rep || ""),
        line: Array.isArray(q.line) ? q.line : [], nudge: !!q.nudge, table: q.table == null ? null : String(q.table), since: q.since || null,
        ask: q.ask || null, askAt: q.askAt || null, askBy: q.askBy || null };
      /* Contract v2 (api/_live-standing.mjs): the two lanes and which leads,
         carried whole. The card draws the phone line and the blended card
         from these; the fields above are the leading lane's for the rest. */
      if (Number(q.v) === 2) {
        state.v = 2; state.hot = q.hot || null;
        if (q.floor && typeof q.floor === "object") state.floor = q.floor;
        if (q.phone && typeof q.phone === "object") state.phone = q.phone;
      }
      if (waiting) {
        const d = new Date(), date = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
        const kind = Number(q.v) === 2 ? (q.hot === "phone" || (!q.floor && q.phone) ? "queue" : "floor")
          : /up next|queue/i.test(String(q.queue || "")) ? "queue" : "floor";
        SageLive.start({ store: String(q.store || ""), date, kind }, state);
      } else {
        SageLive.end();
        /* Gone for the day: nothing left to reopen the app for either. The
           only notes this shell schedules are its own. */
        if (q.status === "gone") {
          Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
          lotRef.current.circle = null; SageLive.stopLot();
        }
      }
    }
  }, []);

  /* The site stays inside; everything else goes to the phone's browser or
     dialler. */
  const onShouldStart = useCallback((req) => {
    const url = req.url || "";
    if (isOurs(url) || url.startsWith("about:")) return true;
    Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: chrome }]}>
      <StatusBar style={lightChrome ? "dark" : "light"} translucent backgroundColor="transparent" />
      {failed && (
        <View style={styles.stall} pointerEvents="box-none">
          <View style={styles.stallCard}>
            <Text style={styles.stallH}>Slow connection</Text>
            <Text style={styles.stallP}>Sage couldn&apos;t load. Check your signal, or try again.</Text>
            <Pressable style={styles.stallBtn} onPress={() => { setFailed(false); if (web.current) web.current.reload(); }}>
              <Text style={styles.stallBtnT}>Try again</Text>
            </Pressable>
          </View>
        </View>
      )}
      <WebView
        ref={web}
        source={{ uri: SITE }}
        style={styles.web}
        onLoadEnd={() => { setReady(true); SplashScreen.hideAsync().catch(() => {}); }}
        onError={() => { if (!ready) setFailed(true); SplashScreen.hideAsync().catch(() => {}); }}
        onHttpError={(e) => { const st = e && e.nativeEvent && e.nativeEvent.statusCode; if (!ready && st >= 500) setFailed(true); SplashScreen.hideAsync().catch(() => {}); }}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        injectedJavaScriptBeforeContentLoaded={handoff + insetJs}
        /* Sign in once. The page's own storage is what keeps the session. */
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled
        /* No second window, no zoom, no bounce: it is an app. */
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures
        bounces={false}
        overScrollMode="never"
        scalesPageToFit={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        geolocationEnabled
        /* App-bound: iOS runs the site's service worker (the files that let
           Sage open with no signal) only for domains named in the plist, and
           only in a WebView that says it stays on them. Outside links already
           go to the phone's browser. */
        limitsNavigationsToAppBoundDomains
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: INK },
  web: { flex: 1, backgroundColor: "transparent" },
  stall: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 10, alignItems: "center", justifyContent: "center" },
  stallCard: { width: 300, backgroundColor: "#0D130F", borderRadius: 18, padding: 20, alignItems: "center",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  stallH: { color: "#EDF2EA", fontSize: 17, fontWeight: "800" },
  stallP: { color: "rgba(237,242,234,0.75)", fontSize: 13.5, lineHeight: 19, textAlign: "center", marginTop: 8, marginBottom: 14 },
  stallBtn: { minHeight: 44, paddingHorizontal: 22, borderRadius: 12, backgroundColor: "#8FD8AF", alignItems: "center", justifyContent: "center" },
  stallBtnT: { color: "#12251B", fontWeight: "700", fontSize: 14 },
});
