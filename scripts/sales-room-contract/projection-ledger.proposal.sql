-- DORMANT DESIGN. Do not install as a migration. Assumes a private schema
-- owned by a NOLOGIN role with separate, narrowly scoped gateway credentials.
-- The room transaction emits one event and increments the scope revision in
-- the same commit. A retry must reuse the same committed revision.
create table linked_room_projection_scope (
  store text not null, business_day date not null, revision bigint not null check (revision > 0),
  primary key (store, business_day)
);

create table linked_room_projection_delivery (
  store text not null, business_day date not null, destination text not null,
  acknowledged bigint not null default 0, acknowledged_state jsonb,
  reserved bigint, reserved_state jsonb,
  primary key (store, business_day, destination),
  check (reserved is null or reserved > acknowledged)
);

revoke all on linked_room_projection_scope, linked_room_projection_delivery from public;

-- Proposed coordinator protocol:
-- 1. Authenticate the dedicated hook credential before database access.
--    Acquire a cross-worker lease for exact store/day and hold it across
--    dispatch. Use the primary and one SELECT joining revision, rooms, config
--    and registrations. Writer and coordinator must share the scope fence.
-- 2. Advance/install the reservation using conditional SQL and commit before
--    handing off the payload. A lease takeover must respect every outstanding
--    reservation, including one from a crashed worker.
-- 3. Only definite no-send may remove a reservation. Record acknowledgements
--    with the exact reserved revision. Do not retry uncertain sends or emit
--    newer versions for that destination until reconciled.
-- 4. Require delivery ordering at the protected consumer or verified
--    version-aware gateway. Provider acceptance is not device acknowledgement.
