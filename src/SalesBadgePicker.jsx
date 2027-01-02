import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { badgeColors, badgeIcons, localBadgeIsAbsent, readBadge, saveBadge } from './sales-badge-choice.mjs';
import './sales-badge-picker.css';
import { useSharedSalesBadges } from './use-shared-sales-badges.js';

const BadgeContext = createContext(null);

export function SalesBadgeProvider({ accountId, store, request, children }) {
  const [saved, setSaved] = useState(null);
  const shared = useSharedSalesBadges(accountId, store, request);
  const choice = shared.snapshot?.own ?? (saved?.accountId === accountId ? saved.choice : readBadge(accountId));
  return <BadgeContext.Provider value={accountId ? {
    accountId, choice, shared, apply: next => setSaved({ accountId, choice: next }),
  } : null}>{children}</BadgeContext.Provider>;
}

export const useSalesBadge = () => useContext(BadgeContext);

export function SalesOwnBadge({ initials, standalone = false }) {
  const badge = useSalesBadge();
  if (!badge) return standalone ? null : initials;
  return <BadgeMark initials={initials} choice={badge.choice} />;
}

export function SalesRosterBadge({ person, initials, fallback = initials }) {
  const choice = useSalesBadge()?.shared.snapshot?.roster.get(person);
  return choice ? <BadgeMark choice={choice} initials={initials} /> : fallback;
}

export function SalesProfileButton({ initials, onClick }) {
  const badge = useSalesBadge();
  const icon = badge?.choice.icon ?? 'Initials';
  return <button type="button" className="mc-me owned-badge" onClick={onClick}
    aria-label="You and help" style={{ backgroundColor: badgeColors[badge?.choice.color] }}>
    {icon === 'Initials' ? <span aria-hidden="true">{initials}</span> : <i className="sh-profile-symbol" aria-hidden="true" style={{
      '--sbp-mask': `url("/sales-badge-masks/badge-${icon === 'Bolt' ? 'bolt-mark' : icon.toLowerCase()}.png")`,
    }} />}
  </button>;
}

export function BadgeMark({ choice, initials }) {
  const { color, icon } = choice;
  return <span className="sbp-mark" style={{ backgroundColor: badgeColors[color] }} aria-hidden="true">
    {icon === 'Initials' ? initials : <i style={{
      '--sbp-mask': `url("/sales-badge-masks/badge-${icon === 'Bolt' ? 'bolt-mark' : icon.toLowerCase()}.png")`,
    }} />}
  </span>;
}

// Mount only while the picker is open.
export function SalesBadgePicker({ accountId, initials, name, onClose, onBack, onSaved }) {
  return <Picker key={accountId ?? ''} {...{ accountId, initials, name, onClose, onBack, onSaved }} />;
}

function Picker({ accountId, initials, name, onClose, onBack, onSaved }) {
  const badge = useSalesBadge();
  const shared = badge?.accountId === accountId ? badge?.shared : null;
  const [choice, setChoice] = useState(() => badge?.accountId === accountId && badge ? badge.choice : readBadge(accountId));
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const edited = useRef(false);
  useEffect(() => {
    if (!edited.current && shared?.snapshot?.own) setChoice(shared.snapshot.own);
  }, [shared?.snapshot?.own]);
  const attempt = useRef(null);
  const commit = async () => {
    if (pending.current) return;
    if (!shared?.enabled) {
      if (!saveBadge(accountId, choice)) { setError(true); return; }
      onSaved?.(choice);
      onClose();
      return;
    }
    if (!shared.snapshot) { setError(true); return; }
    const revision = shared.snapshot.own?.revision ?? 0;
    if (!attempt.current || attempt.current.color !== choice.color || attempt.current.icon !== choice.icon) {
      attempt.current = {...choice, revision, operationId: crypto.randomUUID()};
    }
    pending.current = true;
    setSaving(true);
    try {
      const result = await shared.save(attempt.current);
      if (result === 'saved') onClose();
      else {
        if (result === 'conflict') attempt.current = null;
        setError(true);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const initialize = async () => {
    if (pending.current || !shared?.snapshot?.canInitialize || shared.snapshot.own || edited.current ||
        !localBadgeIsAbsent(accountId)) return;
    pending.current = true;
    setSaving(true);
    try {
      if (await shared.save({action:"initialize"}) === "saved") onClose();
      else setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const [section, setSection] = useState('Everyday badges');
  const [error, setError] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const update = next => { edited.current = true; setError(false); setChoice(next); };
  const shuffle = () => {
    setSection('Everyday badges');
    const another = (options, current) => {
      const pool = options.filter(value => value !== current);
      return pool[Math.floor(Math.random() * pool.length)];
    };
    update({ color: another(Object.keys(badgeColors), choice.color), icon: another(badgeIcons, choice.icon) });
  };
  const mark = (icon, color) => <BadgeMark choice={{ icon, color }} initials={initials} />;
  return (
    <dialog ref={dialog} className="sbp" aria-label="Customize your badge"
      onCancel={event => { event.preventDefault(); if (!pending.current) onClose(); }}>
        <header>
          <button type="button" className="sbp-back" onClick={onBack} disabled={saving} aria-label="Back to Settings">‹</button>
          <h2>Badge Studio</h2>
          <button type="button" aria-label="Close" onClick={onClose} disabled={saving}>×</button>
        </header>
      <div className="sbp-editor">
        <div className="sbp-preview">
          <div className="sbp-medal" key={choice.color + choice.icon}>
            {mark(choice.icon, choice.color)}
          </div>
          <div className="sbp-identity">
            <strong>{name || 'Your badge'}</strong>
            <small aria-live="polite" aria-atomic="true">{choice.color} · {choice.icon}</small>
            <button className="sbp-shuffle" type="button" onClick={shuffle} disabled={saving}>
              <i aria-hidden="true" />Shuffle
            </button>
          </div>
        </div>
        <fieldset disabled={saving}>
          <legend>Color <span>{choice.color}</span></legend>
          <div className="sbp-colors">
            {Object.entries(badgeColors).map(([name, color]) => <button type="button" key={name}
              aria-pressed={choice.color === name} aria-label={name} onClick={() => update({ ...choice, color: name })}>
              <span className="sbp-swatch" style={{ backgroundColor: color }} /></button>)}
          </div>
        </fieldset>
        <fieldset disabled={saving}>
          <legend className="sbp-only">Badge</legend>
          <div className="sbp-switch" role="group" aria-label="Badge collection">
            {['Everyday badges', 'Podium badges'].map(name => <button type="button" key={name}
              aria-pressed={section === name} onClick={() => setSection(name)} aria-label={name}>{name.split(" ")[0]}</button>)}
          </div>
          {section === 'Everyday badges' ? <div className="sbp-grid">
            {badgeIcons.map(icon => <button type="button" key={icon}
              aria-pressed={choice.icon === icon} onClick={() => update({ ...choice, icon })}>
              {mark(icon, choice.color)}<span>{icon}</span></button>)}
          </div> : <div className="sbp-podium-detail">
            <h3>Earned in closed months</h3>
            <p>Changing rank doesn’t take a badge away. Ties count.</p>
            <ul className="sbp-podium">{['Diamond', 'Gold', 'Copper'].map(name =>
              <li key={name}><strong>{name}</strong><span>Not available</span></li>)}</ul>
          </div>}
        </fieldset>
      </div>
      <footer>
        {error && <p role="alert">{shared?.enabled ? 'Couldn’t confirm the shared badge. Your draft is still here.' : 'Couldn’t save your badge on this device.'}</p>}
        {shared?.snapshot?.canInitialize && !shared.snapshot.own && !edited.current && localBadgeIsAbsent(accountId) &&
          <button type="button" disabled={saving} onClick={initialize}>Use a suggested badge</button>}
        <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
        {section === 'Everyday badges' && <button type="button" className="sbp-save" disabled={!accountId || saving || (shared?.enabled && !shared.snapshot)} onClick={commit}>Save badge</button>}
      </footer>
    </dialog>
  );
}
