import {createSchedulerDraftController} from './scheduler-draft-state.mjs';
import {copyDraftJson, draftError, revision} from './scheduler-draft-transport.mjs';

// Source-only adapter for the editor handle at b6cd4798d6daa0ab950f6e8e142f6df6479521f4.
// The host forwards onDraftChange and supplies getEditor: () => guardRef.current.
// A binding belongs to one mounted handle, store and principal lifetime. Tokens
// stay in this closure; only exported projections enter the controller/transport.
export function createSchedulerDraftBinding({auth, transport, getEditor, storeId, index = 0, lifetime} = {}) {
  if (!['getSnapshot', 'subscribe'].every(k => typeof auth?.[k] === 'function')
      || !['prepareRead', 'prepareSave', 'send'].every(k => typeof transport?.[k] === 'function')
      || typeof getEditor !== 'function' || typeof storeId !== 'string' || !storeId
      || !Number.isSafeInteger(index) || index < 0 || typeof lifetime !== 'string' || !lifetime) throw draftError('configuration');
  const editor = getEditor(), identity = auth.getSnapshot(), epoch = identity.principalEpoch;
  if (identity.disposed || !revision(epoch) || !['exportMonth', 'acknowledgeMonth', 'hydrateMonth', 'draftStatus', 'hasDraft']
    .every(k => typeof editor?.[k] === 'function')) throw draftError('configuration');
  const entries = new Map(), listeners = new Set();
  let closed = false, reason = null, unsubscribe = () => {};
  const emit = () => { for (const fn of [...listeners]) { try { fn(); } catch {} } };
  const invalidate = why => {
    if (closed) return;
    closed = true; reason = why;
    for (const e of entries.values()) { e.controller.dispose(); e.submission = null; }
    entries.clear(); unsubscribe(); emit(); listeners.clear();
  };
  const current = () => {
    if (!closed && (auth.getSnapshot().disposed || auth.getSnapshot().principalEpoch !== epoch)) invalidate('principal-changed');
    if (!closed && getEditor() !== editor) invalidate('editor-changed');
    return !closed;
  };
  const guard = () => { if (!current()) throw draftError('inactive'); };
  const status = () => {
    const out = editor.draftStatus(index);
    if (out?.ok !== true || !Array.isArray(out.dirtyMonths) || !Array.isArray(out.unresolved)
        || typeof out.pending !== 'boolean' || out.atomic !== false) throw draftError(out?.reason || 'invalid-editor-status');
    return copyDraftJson(out);
  };
  const exportMonth = month => {
    const out = editor.exportMonth(month, index);
    if (out?.ok !== true) throw draftError(out?.reason || 'export-refused');
    const projection = copyDraftJson(out.projection);
    if (projection?.storeId !== storeId || projection?.month !== month || !out.token || typeof out.token !== 'object') throw draftError('scope');
    return {projection, token: out.token};
  };
  const canonical = value => JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
  const equal = (a, b) => canonical(a) === canonical(b);
  const get = month => {
    guard();
    if (entries.has(month)) return entries.get(month);
    const e = {month, accepted: false, error: null, submission: null, operation: null, controller: null};
    // Capture actual successful transport completion, rather than inferring a
    // receipt from a mutable status label (successful saves may remain dirty).
    e.controller = createSchedulerDraftController({auth, transport: {
      prepareRead: scope => transport.prepareRead(scope),
      prepareSave: (scope, baseRev, model) => transport.prepareSave(scope, baseRev, model),
      async send(command, options) {
        const operation = e.operation;
        const result = await transport.send(command, options);
        if (current() && e.operation === operation) operation.response = result;
        return result;
      },
    }});
    try { e.controller.setContext({storeId, month, lifetime}); }
    catch (error) { e.controller.dispose(); throw error; }
    entries.set(month, e);
    return e;
  };
  const reconcile = e => {
    if (!e.accepted || e.operation?.kind === 'load' || e.submission?.imported) return;
    const {projection} = exportMonth(e.month);
    if (!equal(projection, e.controller.getSnapshot().draft)) e.controller.edit(projection);
  };
  const snapshot = () => {
    if (!current()) return Object.freeze({active: false, reason, storeId, lifetime, months: Object.freeze([])});
    return Object.freeze({active: true, reason: null, storeId, lifetime,
      // Do not synthesize a global "saved" flag from one month's receipt.
      editor: status(), hasDraft: editor.hasDraft(), months: Object.freeze([...entries.values()].map(e => Object.freeze({
        month: e.month, loadAccepted: e.accepted, error: e.error,
        operation: e.operation?.kind ?? null, recoverable: Boolean(e.recovery), recoveryNeedsSave: Boolean(e.recoveryNeedsSave), awaitingAcknowledgement: e.submission !== null,
        controller: e.controller.getSnapshot(),
      })))});
  };
  const start = (e, kind, invoke, complete) => {
    const operation = {kind, response: null, changed: false, promise: null};
    e.operation = operation; e.error = null;
    // Prepare the controller command synchronously, before notifying listeners.
    // Otherwise a same-turn edit could change the bytes while retaining an old token.
    let action;
    try { guard(); action = invoke(); } catch (error) { action = Promise.reject(error); }
    operation.promise = Promise.resolve().then(async () => {
      try {
        await action;
        if (!current()) return snapshot();
        await complete(operation);
      } catch (error) {
        if (current()) e.error = error?.code || 'binding-failed';
      } finally {
        if (e.operation === operation) e.operation = null;
        if (current()) emit();
      }
      return snapshot();
    });
    emit();
    return operation.promise;
  };
  const busy = (e, kind) => {
    if (!e.operation) return null;
    if (e.operation.kind !== kind) throw draftError('operation-in-progress');
    return e.operation.promise;
  };
  const finishSave = (e, operation) => {
    const s = e.controller.getSnapshot();
    if (!operation.response) {
      e.error = s.error || 'save-failed';
      if (s.status !== 'uncertain') {
        if (e.submission?.imported) { e.accepted=false; e.error='import-refused-reopen'; }
        e.submission = null;
      }
      return;
    }
    if (e.submission?.imported) {
      const submission = e.submission;
      e.submission = null;
      const latest = status();
      if (latest.pending || latest.dirtyMonths.includes(e.month)
          || !equal(exportMonth(e.month).projection,submission.baseline)
          || operation.response.head.draftRev !== submission.revision+1
          || !equal(s.draft,submission.projection)) {
        e.accepted = false;
        e.error = 'import-saved-reload-required';
        return;
      }
      const applied = editor.hydrateMonth(s.draft,index,{storeId,month:e.month});
      if (applied?.ok !== true) {
        e.accepted = false;
        e.error = 'import-saved-reload-required';
      }
      return;
    }
    // Capture edits even if the host has not delivered a draft-change event yet.
    reconcile(e);
    const ack = editor.acknowledgeMonth(e.month, e.submission.token, index);
    if (ack?.ok !== true) {
      e.accepted = false; e.error = ack?.reason || 'acknowledgement-refused';
      return;
    }
    e.submission = null;
    e.recoveryNeedsSave = false;
    e.error = null;
  };
  unsubscribe = auth.subscribe(() => { current(); });
  if (typeof unsubscribe !== 'function') throw draftError('configuration');
  return Object.freeze({
    getSnapshot: snapshot,
    subscribe(fn) { guard(); listeners.add(fn); return () => listeners.delete(fn); },
    load(month) {
      const e = get(month), running = busy(e, 'load');
      if (running) return running;
      if (e.accepted || e.submission) throw draftError('already-loaded');
      const expectedScope = Object.freeze({storeId, month});
      // A pristine legacy source is not exportable until explicitly reviewed
      // and included. Its read-only review can fence a load without applying
      // those facts, issuing a save token or acknowledging them as saved.
      const baseline = () => {
        try { return {kind: 'projection', value: exportMonth(month).projection}; }
        catch (error) {
          if (error?.code !== 'source-not-materialized') throw error;
          const reviewed = editor.reviewMaterialization?.(month, index);
          if (reviewed?.ok !== true) throw draftError(reviewed?.reason || 'source-review-unavailable');
          const review = copyDraftJson(reviewed.review);
          if (review?.storeId !== storeId || review.month !== month || review.index !== index) throw draftError('scope');
          return {kind: 'source-review', value: review};
        }
      };
      e.recovery = null;
      const before = baseline(), initial = status();
      if (initial.pending || initial.dirtyMonths.includes(month)) throw draftError('unsaved-editor-changes');
      return start(e, 'load', () => e.controller.load(), operation => {
        const s = e.controller.getSnapshot();
        if (!operation.response || !['ready', 'absent'].includes(s.status)) { e.error = s.error || 'load-failed'; return; }
        const after = baseline(), latest = status();
        if (operation.changed || latest.pending || latest.dirtyMonths.includes(month)
            || !equal(before, after)) { e.error = 'editor-changed-during-load'; return; }
        if (s.status === 'ready') {
          if (s.draft?.storeId !== expectedScope.storeId || s.draft?.month !== expectedScope.month) { e.error = 'scope'; return; }
          const hydrated = editor.hydrateMonth(s.draft, index, expectedScope);
          if (hydrated?.ok !== true) {
            e.error = hydrated?.reason || 'hydration-refused';
            if (e.error === 'source-not-materialized' && s.draftRev > 0
                && editor.reviewRecovery?.(s.draft,index,expectedScope)?.ok === true)
              e.recovery = {draft:s.draft, revision:s.draftRev, scope:expectedScope, review:null};
            return;
          }
          // A verifier which transforms the projection must not silently leave
          // the editor and server baseline representing different models.
          if (!equal(exportMonth(month).projection, s.draft)) { e.error = 'hydration-changed-projection'; return; }
        }
        e.accepted = true;
      });
    },
    reviewRecovery(month) {
      const e = get(month), r = e.recovery;
      if (!r || e.operation || status().pending || status().dirtyMonths.includes(month))
        throw draftError('source-review-changed');
      const checked = editor.reviewRecovery(r.draft,index,r.scope);
      if (checked.ok) r.review = checked.review;
      return checked;
    },
    confirmRecovery(month, review, checkPublication) {
      const e = get(month), r = e.recovery;
      if (!r || r.review !== review || e.operation || status().pending || status().dirtyMonths.includes(month))
        throw draftError('source-review-changed');
      e.recovery = null;
      let head;
      return start(e,'load',async () => {
        await e.controller.load();
        if (current()) head = await checkPublication(r.revision);
      }, operation => {
        const read = e.controller.getSnapshot(), local = status();
        if (!operation.response || operation.changed || local.pending || local.dirtyMonths.includes(month)
            || read.status !== 'ready' || read.draftRev !== r.revision || !equal(read.draft,r.draft)) {
          e.error = 'source-review-stale';
          return;
        }
        if (head !== true) {
          e.error = ['source-status-forbidden','source-status-unavailable'].includes(head) ? head : 'source-review-stale';
          return;
        }
        const applied = editor.confirmRecovery(review);
        if (!applied.ok) { e.error = applied.reason; return; }
        e.controller.edit(exportMonth(month).projection);
        e.recoveryNeedsSave = true;
        e.accepted = true;
      });
    },
    reviewImport(month,text,file,incomplete=false) {
      const e = get(month), state = e.controller.getSnapshot(), latest = status();
      if (!e.accepted || [...entries.values()].some(x=>x.submission || (x.operation && x.operation.kind!=='load')) || e.operation || e.recoveryNeedsSave
          || !['ready','absent','saved'].includes(state.status) || latest.pending || latest.dirtyMonths.includes(month))
        throw Error('Load a clean draft before reviewing an import.');
      const {projection:baseline} = exportMonth(month);
      const review = editor.reviewStrictImport({month,revision:state.draftRev,text,file,incomplete},index);
      if (review.storeId !== storeId || review.month !== month || review.revision !== state.draftRev)
        throw draftError('scope');
      const projection = structuredClone(baseline);
      for (const change of review.diffs) projection.overrides[change.date] = copyDraftJson(change.after);
      const token = {};
      e.importReview = {token, baseline, projection, text, file, incomplete, review, revision:state.draftRev, allowed:!review.blocked && review.diffs.length>0};
      return {...structuredClone(review),token};
    },
    cancelImport(month,token) {
      const e = get(month);
      if (e.importReview?.token===token) e.importReview=null;
    },
    saveImport(month,token) {
      const e = get(month), review = e.importReview, state = e.controller.getSnapshot(), latest = status();
      if (!review?.allowed || review.token !== token || !e.accepted || e.operation || e.submission
          || [...entries.values()].some(x=>x!==e&&(x.submission || (x.operation && x.operation.kind!=='load')))
          || state.draftRev !== review.revision || latest.pending || latest.dirtyMonths.includes(month)
          || !equal(exportMonth(month).projection,review.baseline))
        throw Error('The draft changed. Review the file again.');
      const fresh = editor.reviewStrictImport({month,revision:review.revision,text:review.text,file:review.file,incomplete:review.incomplete},index);
      if (!equal(fresh,review.review)) throw Error('The schedule or its source changed. Review the file again.');
      e.importReview = null;
      e.controller.edit(review.projection);
      e.submission = {...review,imported:true};
      return start(e,'save',()=> {
        try { return e.controller.save(); }
        catch(error) { e.submission=null; throw error; }
      },operation=>finishSave(e,operation));
    },
    save(month) {
      const e = get(month), running = busy(e, 'save');
      if (running) return running;
      if (!e.accepted) throw draftError('load-not-accepted');
      if (e.submission) throw draftError('retry-required');
      if (status().pending) throw draftError('pending-editor-controls');
      if (e.controller.getSnapshot().status === 'conflict') throw draftError('conflict-unresolved');
      const exported = exportMonth(month);
      e.controller.edit(exported.projection);
      e.submission = exported;
      return start(e, 'save', () => {
        try { return e.controller.save(); }
        catch (error) { e.submission = null; throw error; }
      }, operation => finishSave(e, operation));
    },
    retry(month) {
      const e = get(month), running = busy(e, 'retry');
      if (running) return running;
      if (!e.accepted || !e.submission || e.controller.getSnapshot().status !== 'uncertain') throw draftError('nothing-to-retry');
      reconcile(e);
      return start(e, 'retry', () => e.controller.retry(), operation => finishSave(e, operation));
    },
    // A confirmed publish moved the server draft on by one revision. Follow it
    // only for a loaded month with no write in flight. The caller may retain
    // local edits because the server copies the same saved draft forward.
    published(month, receipt, {followLocalEdits = false} = {}) {
      const e = get(month);
      if (!e.accepted || e.submission || e.operation || e.recoveryNeedsSave) return false;
      const s = status();
      if (!followLocalEdits && (s.pending || s.dirtyMonths.includes(month))) return false;
      const ok = e.controller.acceptPublished(receipt,{followLocalEdits});
      emit();
      return ok;
    },
    // The React wrapper forwards onDraftChange here. Pending form changes have
    // no guaranteed event; every operation rechecks draftStatus independently.
    onDraftChange(event) {
      if (!current()) return;
      for (const e of entries.values()) {
        if (e.recovery) e.recovery.review = null;
        if (event?.months && !event.months.some(m => m.index === index && m.month === e.month)) continue;
        if (e.operation?.kind === 'load') { e.operation.changed = true; continue; }
        try { reconcile(e); } catch (error) { e.accepted = false; e.error = error?.code || 'editor-sync-failed'; }
      }
      emit();
    },
    dispose() { invalidate('disposed'); },
  });
}
