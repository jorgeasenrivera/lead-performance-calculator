-- Disposable proof only. No migration or executable RPC. A new schema has
-- no PUBLIC usage by default. The proof checks its actual ACL explicitly.
create schema offer_private;
create table offer_private.issuance (
  offer_id uuid primary key default gen_random_uuid(),
  account uuid not null,
  person text not null,
  room_id text not null,
  desk text not null,
  starts text not null,
  ends text not null,
  writer xid8 not null default pg_current_xact_id(),
  tuple_id tid not null,
  stamp timestamptz not null,
  operation_id uuid,
  accepted_at timestamptz,
  unique (account,operation_id),
  unique (room_id,desk,writer,tuple_id),
  check ((operation_id is null) = (accepted_at is null))
);

-- Match #601's deferred cutoff too. The trigger lives ONLY on private
-- receipts, never on a legacy room, and is not a SECURITY DEFINER RPC.
create function offer_private.cutoff() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare t timestamptz := clock_timestamp();
begin
  if t >= new.ends::timestamptz or t < new.starts::timestamptz
    or (t at time zone 'America/New_York')::date <> right(new.room_id,10)::date then
    raise exception using errcode='P7001', message='offer expired';
  end if;
  return new;
end;
$$;
create constraint trigger offer_cutoff after update on offer_private.issuance
deferrable initially deferred for each row when (new.operation_id is not null)
execute function offer_private.cutoff();
