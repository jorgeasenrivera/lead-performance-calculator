import CoreLocation
import ExpoModulesCore
import UIKit
import UserNotifications

/* Leaving the lot, with the app closed.
   -------------------------------------------------------------------------
   Jorge, 10 December: when an associate leaves the lot, take them off Live
   Floor and the phone line, because they went to lunch or forgot to clock out.

   This is region monitoring, not tracking. iOS is handed one circle around
   the lot while somebody is on the floor and is told to say when the phone
   leaves it; the app never sees a stream of positions and asks for none. iOS
   launches the app for the crossing on its own, which needs location
   "Always" and does NOT need the location background mode. App Review turned
   build 54 down for that mode (14 November, guideline 2.5.4), and it stays
   out of the plist.

   On the crossing there is no page, so the phone sends the lot pass it was
   given while the page was open (api/_lot-pass.mjs) and the server marks the
   person away where they were waiting. A note on the lock screen says so.
   Nothing about where the phone went is sent: the pass and the word "exit". */
final class SageLot: NSObject, CLLocationManagerDelegate {
  static let shared = SageLot()
  static let region = "sage-lot"

  private var manager: CLLocationManager?
  private let d = UserDefaults.standard

  /* A manager with this delegate has to exist for iOS to hand over a crossing
     that relaunched the app. Made at launch by the app delegate subscriber. */
  func wake() {
    if Thread.isMainThread { ensure() } else { DispatchQueue.main.sync { _ = ensure() } }
  }

  @discardableResult
  private func ensure() -> CLLocationManager {
    if let m = manager { return m }
    let m = CLLocationManager()
    m.delegate = self
    manager = m
    return m
  }

  /* While somebody is on the floor: the circle, and the pass to act with. */
  func watch(lat: Double, lng: Double, radius: Double, pass: String?, apiBase: String?) {
    DispatchQueue.main.async {
      let m = self.ensure()
      if let p = pass, !p.isEmpty { self.d.set(p, forKey: "sageLot.pass") }
      if let b = apiBase, !b.isEmpty { self.d.set(b, forKey: "sageLot.apiBase") }
      guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
      let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng),
                               radius: min(max(radius, 150), m.maximumRegionMonitoringDistance),
                               identifier: SageLot.region)
      r.notifyOnEntry = false
      r.notifyOnExit = true
      m.startMonitoring(for: r)   // the same identifier replaces the last circle
    }
  }

  /* Off the floor: stop watching, and forget the pass. */
  func stop() {
    DispatchQueue.main.async {
      let m = self.ensure()
      for r in m.monitoredRegions where r.identifier == SageLot.region { m.stopMonitoring(for: r) }
      self.d.removeObject(forKey: "sageLot.pass")
    }
  }

  func setPass(_ pass: String?) {
    if let p = pass, !p.isEmpty { d.set(p, forKey: "sageLot.pass") } else { d.removeObject(forKey: "sageLot.pass") }
  }

  /* The upgrade to Always, asked once, at the moment somebody gets on the
     floor, so the question arrives next to the reason for it. iOS shows it
     once and remembers the answer. */
  func askAlways() {
    DispatchQueue.main.async { self.ensure().requestAlwaysAuthorization() }
  }

  /* Read from any thread: the manager itself is only ever made on the main one. */
  private var made: CLLocationManager { wake(); return manager! }

  func status() -> String {
    let s: CLAuthorizationStatus
    if #available(iOS 14.0, *) { s = made.authorizationStatus } else { s = CLLocationManager.authorizationStatus() }
    switch s {
    case .authorizedAlways: return "always"
    case .authorizedWhenInUse: return "inUse"
    case .denied, .restricted: return "denied"
    default: return "undetermined"
    }
  }

  func isWatching() -> Bool {
    made.monitoredRegions.contains { $0.identifier == SageLot.region }
  }

  // MARK: CLLocationManagerDelegate

  func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
    guard region.identifier == SageLot.region else { return }
    /* A few seconds of grace to reach the server before iOS suspends us. */
    var task: UIBackgroundTaskIdentifier = .invalid
    task = UIApplication.shared.beginBackgroundTask(withName: "sage-lot") {
      UIApplication.shared.endBackgroundTask(task); task = .invalid
    }
    send { moved in
      self.note(moved: moved)
      if task != .invalid { UIApplication.shared.endBackgroundTask(task); task = .invalid }
    }
  }

  func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
    /* No circle is no lot exit: the page still asks while it is open. */
  }

  /* nil when the server could not be reached; otherwise whether it moved anybody. */
  private func send(_ done: @escaping (Bool?) -> Void) {
    guard let pass = d.string(forKey: "sageLot.pass"), !pass.isEmpty,
          let base = d.string(forKey: "sageLot.apiBase"), !base.isEmpty,
          let url = URL(string: base.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/api/queue-action")
    else { done(nil); return }
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.timeoutInterval = 15
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.httpBody = try? JSONSerialization.data(withJSONObject: ["action": "lot-exit", "pass": pass])
    URLSession.shared.dataTask(with: req) { data, resp, err in
      guard err == nil, let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode), let data = data,
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { done(nil); return }
      done((json["changed"] as? Bool) ?? false)
    }.resume()
  }

  /* Said once, plainly, only when something changed or nothing could be done.
     Somebody already away, or out with a customer, hears nothing. */
  private func note(moved: Bool?) {
    let body: String
    switch moved {
    case .some(true): body = "You left the lot, so you're marked away on Live Floor and the phone line. Tap Back when you're here again."
    case .some(false): return
    case .none: body = "You left the lot. Open Sage to step off the floor."
    }
    let c = UNMutableNotificationContent()
    c.title = "Off the lot"
    c.body = body
    c.userInfo = ["lot": true]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "sage-lot-exit", content: c, trigger: nil))
  }
}

/* Made at launch, so a relaunch for a crossing finds its delegate. */
public class SageLotAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication,
                          didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    SageLot.shared.wake()
    return true
  }
}
