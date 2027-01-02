// Pure integration specimen only. Create once for the live confirmation
// sheet. The caller invalidates the account session on exit. Keep this object above the live offer card.
const fields = ["store","day","desk","offerId","offeredAt","until"];
export function makePhoneAttempt({offer, sameSession, liveOffer, postOnce, uuid = () => crypto.randomUUID()}) {
  if (offer?.state !== "offered" || fields.some(k => !offer[k] || typeof offer[k] !== "string"))
    throw Error("A reviewed server offer is required");
  const scope = Object.freeze(Object.fromEntries(fields.map(k => [k,offer[k]])));
  const operationId = uuid();
  let phase = "review", delivered = false;
  const ignore = () => ({state:"ignored"});
  async function send(action, from) {
    if (phase !== from || delivered) return ignore();
    if (!sameSession(scope) || (from === "review" && !liveOffer(scope))) {
      phase = "closed";
      return ignore();
    }
    phase = "pending";
    let result;
    try { result = await postOnce({action,...scope,operationId}); }
    catch { result = null; }
    if (!sameSession(scope) || phase !== "pending") {
      phase = "closed";
      return ignore();
    }
    if (result?.state === "accepted" && result.operationId === operationId &&
        fields.every(k => result[k] === scope[k]) &&
        Date.parse(result.acceptedAt) >= Date.parse(scope.offeredAt) &&
        Date.parse(result.acceptedAt) < Date.parse(scope.until)) {
      phase = "closed";
      delivered = true;
      return {state:"accepted",desk:scope.desk};
    }
    if (action === "accept-phone-offer" && result?.state === "refused") {
      phase = "closed";
      return {state:"refused"};
    }
    phase = "unknown";
    return {state:"unknown"};
  }
  return {
    confirm: () => send("accept-phone-offer","review"),
    checkReceipt: () => send("phone-offer-receipt","unknown"),
    cancel() {
      if (phase !== "review") return ignore();
      phase = "closed";
      return {state:"cancelled"};
    },
  };
}
