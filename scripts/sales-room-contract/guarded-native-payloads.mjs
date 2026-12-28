// Dormant provider payload construction. The caller must hold the scope lease
// and obtain a durable delivery reservation before submitting these messages.
import { liveEnvelope } from "../../api/_live-standing.mjs";
import { askOf, contentState, railOf } from "../../api/_queue-notify.mjs";
import { fcmEndMessage, fcmUpMessage } from "../../api/_push-fcm.mjs";
import { liveEndPayload } from "../../api/_push-apns.mjs";

export function terminalPayload(delivery, store) {
  const { kind, channel, target } = delivery;
  if (kind !== "end") return null;
  if (channel === "merged") {
    return liveEndPayload({ state: contentState({
      ahead: 0, up: false, status: "gone", label: "",
    }, { v: 2, floor: null, phone: null }) });
  }
  return fcmEndMessage({
    token: target.token,
    tag: `${store}:${channel}:${target.personId}`,
    data: { store },
  });
}

export function androidAssistPayload({ snapshot, target, item }) {
  const { store, day, config, floor, phone, at } = snapshot;
  const personId = target.personId;
  const envelope = liveEnvelope({
    config, store, date: day, meId: personId, floorRow: floor,
    queueRow: phone, lastRoom: "floor", now: Date.parse(at),
  });
  const entry = floor.line.find(person => person.id === personId);
  const state = contentState({
    ahead: envelope.ahead ?? 0, up: envelope.status === "up",
    status: envelope.status, label: envelope.rep || entry?.label || item.label,
  }, {
    v: 2, hot: envelope.hot ?? null, floor: envelope.floor ?? null,
    phone: envelope.phone ?? null, nudge: true, line: railOf(floor, personId),
    table: entry?.table == null ? null : String(entry.table),
    since: entry?.statusAt ?? null, ...askOf(floor, personId),
  });
  return fcmUpMessage({
    token: target.token, title: item.title, body: item.body,
    tag: `${store}:floor:${personId}`,
    data: { store, ahead: String(state.ahead), nudge: "1", state: JSON.stringify(state) },
  });
}
