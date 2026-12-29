import { randomUUID } from "node:crypto";
import { originalC113 as c113 } from "../../api/_scheduler-c113.mjs";
import { createStrictGeneration } from "../scheduler-performance/strict-generation.mjs";

const refuse = (code) => { throw new Error(code); };

// Disposable trusted server adapter. The untrusted caller can name only
// a store and a month. Captured bytes and plans never come from the caller.
export function createRegistration({ auth, authorize, capture, register, now }) {
  return async function propose(token, command) {
    if (!command || Object.keys(command).sort().join(",") !== "month,storeId") refuse("registration:invalid");
    const { storeId, month } = command;
    const identity = await auth.getUser(token);
    const id = identity?.data?.user?.id;
    if (identity?.error || !id) refuse("registration:unauthenticated");
    const authority = { actorId: id, storeId, month, action: "save", readKind: null };
    if (await authorize(authority) !== true) refuse("registration:forbidden");
    const raw = await capture(authority);
    if (raw?.version !== "scheduler-source-snapshot/1" || raw.scope.storeId !== storeId ||
        raw.scope.month !== month || raw.supplement?.version !== "fictional-generation-input/1") {
      refuse("registration:invalid-capture");
    }
    const months = Object.fromEntries(Object.entries(raw.heads).map(([key, head]) => {
      const version = raw.versions.find((row) => row.month === key && row.kind === "draft" && Number(row.rev) === Number(head.draft_rev));
      if (!version) refuse("registration:invalid-draft");
      const decoded = c113.deserializeVersion(version.version_text, { storeId, month: key, kind: "draft", rev: Number(head.draft_rev) });
      if (!decoded.ok) refuse("registration:invalid-draft");
      return [key, { rev: Number(head.draft_rev), draft: decoded.draft }];
    }));
    const generator = createStrictGeneration();
    const source = { enabled: true, storeId, month, epoch: Number(raw.epoch),
      policy: raw.supplement.policy, history: raw.supplement.history,
      months: Object.fromEntries(Object.entries(months).map(([key, {rev, draft}]) =>
        [key, { rev, store: { ...draft.store, id: storeId }, overrides: draft.overrides }])) };
    const patch = generator.prepareApply(generator.generate(source), source);
    const draft = structuredClone(months[month].draft);
    Object.assign(draft.overrides, patch.changes);
    const h = raw.heads[month];
    const head = { draftRev: Number(h.draft_rev), publishedRev: Number(h.published_rev) };
    const expected = { head, prevAuditHash: h.last_audit_hash, auditRevision: Number(h.audit_revision) };
    const built = c113.planDraftSave({ storeId, month, draft, baseRev: head.draftRev, head,
      prevAuditHash: expected.prevAuditHash, actor: {id}, at: now() });
    if (!built.ok || !c113.deserializeVersion(built.plan.ops[0].text,
        {storeId, month, kind: "draft", rev: head.draftRev + 1}).ok) refuse("registration:invalid-plan");
    const proposal = randomUUID();
    await register(authority, proposal, raw, expected, built.plan);
    return { id: proposal, draft };
  };
}
