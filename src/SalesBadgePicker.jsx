import React, { useEffect, useRef, useState } from 'react';
import { badgeColors, badgeIcons, readBadge, saveBadge } from './sales-badge-choice.mjs';
import './sales-badge-picker.css';

// Mount only while the picker is open. Supply authorized, same-origin mask URLs.
export function SalesBadgePicker({ accountId, initials, masks = {}, onClose, onBack, onSaved }) {
  return <Picker key={accountId ?? ''} {...{ accountId, initials, masks, onClose, onBack, onSaved }} />;
}

function Picker({ accountId, initials, masks, onClose, onBack, onSaved }) {
  const [choice, setChoice] = useState(() => readBadge(accountId));
  const [section, setSection] = useState('Everyday badges');
  const [error, setError] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const mark = (icon, color) => (
    <span className="sbp-mark" style={{ backgroundColor: color }} aria-hidden="true">
      {icon === 'Initials' ? initials : masks[icon]
        ? <i style={{ maskImage: `url("${masks[icon]}")` }} />
        : icon.slice(0, 1)}
    </span>
  );
  return (
    <dialog ref={dialog} className="sbp" aria-label="Customize your badge"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header><button type="button" onClick={onBack}>‹ Settings</button>
        <button type="button" aria-label="Close" onClick={onClose}>×</button></header>
      <h2>Customize your badge</h2>
      <div className="sbp-preview">{mark(choice.icon, badgeColors[choice.color])}
        <div><strong>Your badge</strong><div aria-live="polite">{choice.color} · {choice.icon}</div></div>
      </div>
      <div className="sbp-switch" role="group" aria-label="Badge collection">
        {['Everyday badges', 'Podium badges'].map(name => <button type="button" key={name}
          aria-pressed={section === name} onClick={() => setSection(name)}>{name}</button>)}
      </div>
      {section === 'Everyday badges' ? <>
        <div className="sbp-grid" role="group" aria-label="Badge color">
          {Object.entries(badgeColors).map(([name, color]) => <button type="button" key={name}
            aria-pressed={choice.color === name} onClick={() => setChoice({ ...choice, color: name })}>
            <span className="sbp-swatch" style={{ backgroundColor: color }} />{name}</button>)}
        </div>
        <div className="sbp-grid" role="group" aria-label="Badge symbol">
          {badgeIcons.map(icon => <button type="button" key={icon}
            aria-pressed={choice.icon === icon} onClick={() => setChoice({ ...choice, icon })}>
            {mark(icon, badgeColors[choice.color])}{icon}</button>)}
        </div>
        <button type="button" className="sbp-save" disabled={!accountId} onClick={() => {
          if (!saveBadge(accountId, choice)) { setError(true); return; }
          onSaved?.(choice);
          onClose();
        }}>Save badge</button>
        {error && <p role="alert">Couldn’t save your badge on this device.</p>}
      </> : <>
        <h3>Earned in closed months</h3>
        <p>Changing rank doesn’t take a badge away. Ties count.</p>
        <ul className="sbp-podium">{['Diamond', 'Gold', 'Copper'].map(name =>
          <li key={name}><strong>{name}</strong><span>Not available</span></li>)}</ul>
      </>}
    </dialog>
  );
}
