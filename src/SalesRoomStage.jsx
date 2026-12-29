import React from "react";
import "./sales-room-structures.css";

export function SalesRoomToolbar({ tone, title, icon, badge, onProfile }) {
  return (
    <header className="v108-room-toolbar" data-tone={tone}>
      <div className="v108-room-heading">
        <span aria-hidden="true">{icon}</span>
        <h2>{title}</h2>
      </div>
      {onProfile && (
        <button type="button" className="v108-room-profile" aria-label={title + " settings"} onClick={onProfile}>
          {badge}
        </button>
      )}
    </header>
  );
}

export function SalesRoomEntryArt({ tone, badge, reduced, outside = false }) {
  return (
    <div className="v108-room-entry-art" data-tone={tone} data-still={reduced} data-outside={outside} aria-hidden="true">
      <span className="v108-room-entry-lamps"><i /><i /><i /></span>
      <span className="v108-room-entry-badge">{badge}</span>
      <span className="v108-room-entry-lamps"><i /><i /><i /></span>
    </div>
  );
}

export function SalesGuestRail({ children }) {
  return <div className="v108-room-guest-rail" aria-hidden="true">{children}</div>;
}

// Projection only. The caller retains the existing station board, offer
// lifecycle, action controls, and source order.
export function SalesPhoneWaitingRail({ ahead, self, behind, selfBadge, initials }) {
  return (
    <div className="v108-room-phone-rail" role="img" aria-label={`Phone queue, position ${ahead.length + 1}`}>
      {ahead.map(person => <span key={person.id}>{initials(person.label)}</span>)}
      <span key={self.id} data-room-rail-self>{selfBadge}</span>
      {behind.map(person => <span key={person.id}>{initials(person.label)}</span>)}
    </div>
  );
}
