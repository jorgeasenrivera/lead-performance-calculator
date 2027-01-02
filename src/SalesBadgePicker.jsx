import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { badgeColors, badgeIcons, readBadge, saveBadge } from './sales-badge-choice.mjs';
import './sales-badge-picker.css';

const BadgeContext = createContext(null);

export function SalesBadgeProvider({ accountId, children }) {
  const [saved, setSaved] = useState(null);
  const choice = saved?.accountId === accountId ? saved.choice : readBadge(accountId);
  return <BadgeContext.Provider value={accountId ? {
    accountId, choice, apply: next => setSaved({ accountId, choice: next }),
  } : null}>{children}</BadgeContext.Provider>;
}

export const useSalesBadge = () => useContext(BadgeContext);

export function SalesOwnBadge({ initials, standalone = false }) {
  const badge = useSalesBadge();
  if (!badge) return standalone ? null : initials;
  return <BadgeMark initials={initials} choice={badge.choice} />;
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

function BadgeMark({ choice, initials }) {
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
  const [choice, setChoice] = useState(() => readBadge(accountId));
  const [section, setSection] = useState('Everyday badges');
  const [error, setError] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const update = next => { setError(false); setChoice(next); };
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
      onCancel={event => { event.preventDefault(); onClose(); }}>
        <header>
          <button type="button" className="sbp-back" onClick={onBack} aria-label="Back to Settings">‹</button>
          <h2>Badge Studio</h2>
          <button type="button" aria-label="Close" onClick={onClose}>×</button>
        </header>
      <div className="sbp-editor">
        <div className="sbp-preview">
          <div className="sbp-medal" key={choice.color + choice.icon}>
            {mark(choice.icon, choice.color)}
          </div>
          <div className="sbp-identity">
            <strong>{name || 'Your badge'}</strong>
            <small aria-live="polite" aria-atomic="true">{choice.color} · {choice.icon}</small>
            <button className="sbp-shuffle" type="button" onClick={shuffle}>
              <i aria-hidden="true" />Shuffle
            </button>
          </div>
        </div>
        <fieldset>
          <legend>Color <span>{choice.color}</span></legend>
          <div className="sbp-colors">
            {Object.entries(badgeColors).map(([name, color]) => <button type="button" key={name}
              aria-pressed={choice.color === name} aria-label={name} onClick={() => update({ ...choice, color: name })}>
              <span className="sbp-swatch" style={{ backgroundColor: color }} /></button>)}
          </div>
        </fieldset>
        <fieldset>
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
        {error && <p role="alert">Couldn’t save your badge on this device.</p>}
        <button type="button" onClick={onClose}>Cancel</button>
        {section === 'Everyday badges' && <button type="button" className="sbp-save" disabled={!accountId} onClick={() => {
            if (!saveBadge(accountId, choice)) { setError(true); return; }
            onSaved?.(choice);
            onClose();
          }}>Save badge</button>}
      </footer>
    </dialog>
  );
}
