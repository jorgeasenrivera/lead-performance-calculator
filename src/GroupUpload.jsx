import React, { useEffect, useRef, useState } from "react";
import { GROUP_LABEL, GROUP_TYPES, monthBefore, readGroupFile } from "../api/_group-upload.mjs";
import { whenText } from "./report-freshness.mjs";
import "./group-upload.css";

/**
 * Appointment and Video for every store, in one drop.
 *
 * The two files are read here first, with the reader the server uses, so a wrong
 * file says so the moment it lands and the pair goes up by itself once both are
 * right. The server reads them again and is the one that decides.
 */
const monthName = (m) => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(0, 7);
const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/* What one store's line says for one report. */
function cell(s, type) {
  const gone = (s.gone || []).includes(type);
  if (gone) return { text: "Not in the file", tone: "warn" };
  if ((s.newer || []).includes(type)) return { text: "Kept the store's newer one", tone: "calm" };
  if (type === "appointment" && s.quiet) return { text: "None yet", tone: "calm" };
  const n = s[type];
  return n == null ? { text: "Not uploaded", tone: "calm" } : { text: many(n, "person", "people"), tone: "ok" };
}
const TROUBLE = { missing: "Not in either file", problem: "Left alone", failed: "Could not be saved. Upload the files again." };

export function UploadResult({ upload, Icon }) {
  const stores = upload.stores || [];
  const bad = stores.filter((s) => TROUBLE[s.status] || s.status === "partial");
  const good = stores.filter((s) => s.status === "ready");
  const setup = stores.filter((s) => s.status === "setup");
  const held = stores.flatMap((s) => (s.held || []).map((n) => `${n} at ${s.name}`));
  return (
    <section className="gu-card" aria-label="What landed">
      <h3>{many(stores.filter((s) => s.status === "ready" || s.status === "partial").length, "store")} updated {whenText(upload.at)}</h3>
      <p className="gu-sub">{monthName(upload.month)}, through {new Date(upload.through + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}. Uploaded by {upload.by}.</p>
      <div className="gu-table" role="table" aria-label="Every store">
        <div className="gu-tr gu-th" role="row"><span role="columnheader">Store</span><span role="columnheader">Appointment</span><span role="columnheader">Video</span></div>
        {[...bad, ...good].map((s) => (
          <div className={"gu-tr" + (bad.includes(s) ? " gu-look" : "")} role="row" key={s.id}>
            <b role="cell"><Icon glyph={bad.includes(s) ? "warn" : "check"} size={12} />{s.name}</b>
            {TROUBLE[s.status]
              ? <span role="cell" className="gu-wide" data-tone="warn">{TROUBLE[s.status]}</span>
              : GROUP_TYPES.map((t) => { const c = cell(s, t); return <span role="cell" key={t} data-label={GROUP_LABEL[t]} data-tone={c.tone}>{c.text}</span>; })}
          </div>
        ))}
      </div>
      {held.length > 0 && <p className="gu-note"><b>{many(held.length, "new name")} waiting in People:</b> {list(held)}.</p>}
      {(upload.unknown || []).length > 0 && <p className="gu-note"><b>In the files but not in Sage:</b> {list(upload.unknown)}.</p>}
      {setup.length > 0 && <p className="gu-note"><b>In Sage with no people yet:</b> {list(setup.map((s) => s.name))}.</p>}
    </section>
  );
}

export default function GroupUpload({ call, loadPapa, Icon, onFiled }) {
  const [files, setFiles] = useState({});         // type -> { name, text, sub }
  const [month, setMonth] = useState(thisMonth);
  const [problems, setProblems] = useState([]);
  const [ask, setAsk] = useState(null);           // warnings waiting on a yes
  const [busy, setBusy] = useState("");
  const [uploads, setUploads] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef(null), alive = useRef(true);
  const newest = (uploads || [])[0] || null;
  const standing = (uploads || []).find((u) => !u.undone) || null;

  const load = async () => {
    const r = await call("/api/group-upload");
    if (!alive.current) return;
    if (r.error) { setUploads([]); setProblems([r.error]); } else setUploads(r.uploads || []);
  };
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, []); // eslint-disable-line

  const send = async (picked, confirm = false) => {
    setBusy("file"); setProblems([]); setAsk(null);
    const r = await call("/api/group-upload", { method: "POST", body: { action: "file", month, confirm,
      files: Object.values(picked).map(({ name, text }) => ({ name, text })) } });
    if (!alive.current) return;
    setBusy("");
    if (r.plan) {
      if (r.plan.errors.length) { setProblems(r.plan.errors); setFiles({}); } else setAsk(r.plan.warnings);
      return;
    }
    if (r.error) { setProblems([r.error]); return; }
    setFiles({});
    setUploads((u) => [r.upload, ...(u || [])]);
    onFiled?.(r.upload);
  };

  const take = async (chosen) => {
    if (busy || !chosen.length) return;
    setProblems([]); setAsk(null);
    const next = { ...files }, wrong = [];
    const Papa = await loadPapa();
    for (const f of Array.from(chosen)) {
      const text = await f.text();
      const { data } = Papa.parse(text.replace(/^\ufeff/, ""), { skipEmptyLines: true });
      const r = readGroupFile(data, f.name);
      if (r.error) wrong.push(r.error);
      else next[r.type] = { name: f.name, text, stores: r.stores.length };
    }
    if (!alive.current) return;
    setFiles(next); setProblems(wrong);
    if (!wrong.length && GROUP_TYPES.every((t) => next[t])) send(next);
  };

  const undo = async () => {
    setBusy("undo"); setProblems([]);
    const r = await call("/api/group-upload", { method: "POST", body: { action: "undo", id: standing.id } });
    if (!alive.current) return;
    setBusy(""); setUndoing(false);
    if (r.error) { setProblems([r.error]); return; }
    await load();
    onFiled?.(null);
  };

  const have = GROUP_TYPES.filter((t) => files[t]);
  const one = have.length === 1 ? have[0] : null;
  return (
    <div className="gu">
      <header className="gu-head">
        <h2>Appointment and Video</h2>
        <p>Drop the two Users files from DriveCentric. Every store updates from them.</p>
      </header>

      <div className={"gu-drop" + (over ? " over" : "")} aria-busy={!!busy}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
        <div className="gu-slots">
          {GROUP_TYPES.map((t) => (
            <div key={t} className={"gu-slot" + (files[t] ? " in" : "")}>
              <Icon glyph={files[t] ? "check" : "doc"} size={16} />
              <span><b>{GROUP_LABEL[t]}</b><i>{files[t] ? many(files[t].stores, "store") + " in this file" : `Custom-${t === "video" ? "Video" : "Appt"} Report - Users`}</i></span>
            </div>
          ))}
        </div>
        <button type="button" className="gu-main" disabled={!!busy} onClick={() => input.current?.click()}>
          <Icon glyph="upload" size={14} />{busy === "file" ? "Updating every store…" : one ? `Add the ${GROUP_LABEL[GROUP_TYPES.find((t) => t !== one)]} file` : "Choose both files"}
        </button>
        {one && !busy && !ask && <button type="button" className="gu-quiet" onClick={() => send(files)}>Upload {GROUP_LABEL[one]} by itself</button>}
        <label className="gu-month">Month
          <select value={month} disabled={!!busy} onChange={(e) => setMonth(e.target.value)}>
            {[thisMonth(), monthBefore(thisMonth())].map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
          </select>
        </label>
        <input ref={input} type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => { const f = Array.from(e.target.files); e.target.value = ""; take(f); }} />
      </div>

      <div role="status" aria-live="polite">
        {problems.length > 0 && <div className="gu-say" data-tone="warn"><b>Nothing was uploaded</b>{problems.map((p) => <p key={p}>{p}</p>)}</div>}
        {ask && <div className="gu-say" data-tone="warn"><b>Check this before it goes in</b>{ask.map((p) => <p key={p}>{p}</p>)}
          <div className="gu-acts">
            <button type="button" className="gu-main" onClick={() => send(files, true)}>Upload anyway</button>
            <button type="button" className="gu-quiet" onClick={() => { setAsk(null); setFiles({}); }}>Cancel</button>
          </div></div>}
      </div>

      {newest && !newest.undone && <UploadResult upload={newest} Icon={Icon} />}

      {standing && standing.undoable !== false && (
        <div className="gu-undo">
          {undoing
            ? <><span>Put every store back to how it was before this upload?</span>
                <button type="button" className="gu-main" disabled={!!busy} onClick={undo}>{busy === "undo" ? "Undoing…" : "Undo for every store"}</button>
                <button type="button" className="gu-quiet" disabled={!!busy} onClick={() => setUndoing(false)}>Keep it</button></>
            : <button type="button" className="gu-quiet" disabled={!!busy} onClick={() => setUndoing(true)}>Undo this upload</button>}
        </div>
      )}

      {(uploads || []).length > 1 || newest?.undone ? (
        <section className="gu-card gu-past" aria-label="Earlier uploads">
          <h3>Earlier uploads</h3>
          <ul>{uploads.filter((u) => u.undone || u !== newest).map((u) => (
            <li key={u.id}><b>{whenText(u.at)}</b><span>{Object.keys(u.types).map((t) => GROUP_LABEL[t]).join(" and ")}, {monthName(u.month)}</span>{u.undone && <i>Undone by {u.undone.by}</i>}</li>
          ))}</ul>
        </section>
      ) : null}
    </div>
  );
}
