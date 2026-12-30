-- Loaded only after atomic-pause.proof.sql into a disposable cluster.
do $$
begin
  if not exists (select from pg_roles where rolname = 'proof_gateway') then
    create role proof_gateway nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'proof_staff') then
    create role proof_staff nologin;
  end if;
end;
$$;
create table proof_permission (
  scope text, person text, account text, active boolean not null,
  both_rooms boolean not null, phone_open boolean not null, gate_ok boolean not null,
  primary key (scope, account)
);
create table proof_exact_receipt (
  scope text not null, key text not null, account text not null, receipt jsonb not null,
  deadline timestamptz not null, primary key(scope,key)
);

-- Hold the authorization row through the write and commit, including on a
-- replay. A revocation already in flight wins if it locked the row first.
create function proof_authorize(p_scope text,p_account text,p_actor text,p_dual boolean)
returns boolean language plpgsql as $$
declare allowed proof_permission;
begin
  select * into allowed from proof_permission
    where scope = p_scope and account = p_account for share;
  return found and allowed.active and allowed.person = p_actor
    and allowed.phone_open and (not p_dual or allowed.both_rooms)
    and split_part(p_scope,':',2) = (clock_timestamp() at time zone 'America/New_York')::date::text;
end;
$$;

create function proof_guarded_presence(
  p_scope text,p_account text,p_actor text,p_origin text,p_op text,p_action text,
  p_prior text,p_floor timestamptz,p_phone timestamptz
) returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not coalesce(proof_authorize(p_scope,p_account,p_actor,true),false) then return 'unauthorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_scope,0));
  -- Bind the in-memory prototype receipt to the authorized account.
  return proof_presence(p_scope,p_actor,p_origin,p_account || '/' || p_op,p_action,
    case when p_prior is null then null else p_account || '/' || p_prior end,p_floor,p_phone);
end;
$$;

create function proof_offer_deadline() returns trigger language plpgsql as $$
begin
  if clock_timestamp() >= new.deadline then
    raise exception using errcode = 'P7001', message = 'fictional offer deadline exceeded';
  end if;
  return null;
end;
$$;
create constraint trigger proof_deadline after insert on proof_exact_receipt
  deferrable initially deferred for each row execute function proof_offer_deadline();

-- Only the trusted gateway can call this CAS port. It receives the row
-- produced by the dormant helper, never JSON supplied by a browser.
create function proof_guarded_offer(
  p_scope text,p_account text,p_actor text,p_revision timestamptz,
  p_row jsonb,p_receipt jsonb
) returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  current_row proof_phone;
  offer jsonb;
  desk text := p_receipt->>'desk';
  deadline timestamptz := (p_receipt->>'until')::timestamptz;
begin
  if not coalesce(proof_authorize(p_scope,p_account,p_actor,false),false) then return 'conflict'; end if;
  if not (select gate_ok from proof_permission where scope = p_scope and account = p_account) then
    return 'conflict';
  end if;
  select * into current_row from proof_phone where id = p_scope for update;
  if not found or current_row.updated_at is distinct from p_revision then return 'conflict'; end if;
  offer := current_row.data->'offers'->desk;
  if offer->>'id' is distinct from p_actor or p_receipt->>'personId' is distinct from p_actor
      or offer->>'at' is distinct from p_receipt->>'offeredAt'
      or offer->>'until' is distinct from p_receipt->>'until'
      or deadline is null or clock_timestamp() >= deadline then return 'conflict'; end if;
  update proof_phone set data = p_row,
    updated_at = greatest(clock_timestamp(), p_revision + interval '1 millisecond') where id = p_scope;
  insert into proof_exact_receipt values (p_scope,p_receipt->>'key',p_account,p_receipt,deadline);
  return 'committed';
end;
$$;

revoke execute on all functions in schema public from public;
grant execute on function proof_guarded_presence(text,text,text,text,text,text,text,timestamptz,timestamptz) to proof_gateway;
grant execute on function proof_guarded_offer(text,text,text,timestamptz,jsonb,jsonb) to proof_gateway;
