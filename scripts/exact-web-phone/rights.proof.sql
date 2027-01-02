-- Isolated demo database only. Caller roles provisioned separately. No public RPC.
revoke all on schema offer_private from public,anon,authenticated;
revoke all on all functions in schema offer_private from public,anon,authenticated;
revoke all on offer_private.issuance from public,anon,authenticated;
grant usage on schema offer_private to phone_internal,phone_accept,phone_issue,phone_read;
grant usage on schema public to phone_internal;
grant select on public.queue_public,offer_private.issuance to phone_internal;
grant update(data,updated_at) on public.queue_public to phone_internal;
grant insert(account,person,room_id,desk,starts,ends,tuple_id,stamp),update(operation_id,accepted_at)
 on offer_private.issuance to phone_internal;
-- PostgreSQL requires an UPDATE column privilege for FOR SHARE.
grant select(id,active,pending,role,wants,stores),update(id) on public.profiles to phone_internal;
grant select(key,value),update(key) on public.app_data to phone_internal;
grant select(user_id,store,person_id),update(id) on public.floor_people to phone_internal;
alter table public.queue_public enable row level security;
alter table public.profiles enable row level security;
alter table public.floor_people enable row level security;
alter table public.app_data enable row level security;
create policy lab_queue on public.queue_public for all to phone_internal
 using (store='fixture' and id='fixture:'||to_char(qdate,'YYYY-MM-DD') and qdate=(clock_timestamp() at time zone 'America/New_York')::date)
 with check (store='fixture' and id='fixture:'||to_char(qdate,'YYYY-MM-DD') and qdate=(clock_timestamp() at time zone 'America/New_York')::date);
create policy lab_profiles on public.profiles for all to phone_internal using(true) with check(false);
-- Count ALL links so ambiguous cross-store identity fails closed.
create policy lab_links on public.floor_people for all to phone_internal using(true) with check(false);
create policy lab_app on public.app_data for all to phone_internal using(key in ('lpc:config:v2','lpc:store:fixture:v2')) with check(false);
-- Dedicated disposable project only. Block direct queue writes to this demo
-- even under the historical authenticated staff policy. Legacy privileged
-- writers must be disconnected. Seeded eligibility tables are read-only.
create policy lab_insert on public.queue_public as restrictive for insert to authenticated,anon with check(store<>'fixture' and id not like 'fixture:%');
create policy lab_update on public.queue_public as restrictive for update to authenticated,anon using(store<>'fixture' and id not like 'fixture:%') with check(store<>'fixture' and id not like 'fixture:%');
create policy lab_delete on public.queue_public as restrictive for delete to authenticated,anon using(store<>'fixture' and id not like 'fixture:%');
revoke insert,update,delete,truncate on public.profiles,public.app_data,public.floor_people from public,anon,authenticated;
revoke truncate on public.queue_public from public,anon,authenticated;

create function offer_private.carry(text,tid,numeric) returns void
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
insert into offer_private.issuance(account,person,room_id,desk,starts,ends,tuple_id,stamp)
    select t.account,t.person,q.id,t.desk,t.starts,t.ends,q.ctid,q.updated_at
    from offer_private.issuance t join public.queue_public q on q.id=t.room_id
    join public.floor_people f on f.store=q.store and f.user_id=t.account and f.person_id=t.person
    where t.room_id=$1 and t.tuple_id=$2::tid and t.writer::text::numeric % 4294967296=$3::numeric
      and pg_current_xact_id()::text::numeric - t.writer::text::numeric between 1 and 2147483647
      and t.operation_id is null and t.ends::timestamptz>clock_timestamp()
      and q.xmin::text::numeric=pg_current_xact_id()::text::numeric % 4294967296
      and q.data->'offers'->t.desk->>'id'=t.person and q.data->'offers'->t.desk->>'at'=t.starts
      and q.data->'offers'->t.desk->>'until'=t.ends
$fn$;
alter function offer_private.carry(text,tid,numeric) owner to phone_internal;
revoke all on function offer_private.carry(text,tid,numeric) from public,anon,authenticated;
grant execute on function offer_private.carry(text,tid,numeric) to phone_accept,phone_issue;

create function offer_private.manager(uuid,text) returns table(ok int)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select 1 from public.profiles
    where id=$1 and active and (role='admin' or
      (role='manager' and not pending and $2=any(stores) and wants is distinct from 'associate'))
    and $2='fixture' for share
$fn$;
alter function offer_private.manager(uuid,text) owner to phone_internal;
revoke all on function offer_private.manager(uuid,text) from public,anon,authenticated;
grant execute on function offer_private.manager(uuid,text) to phone_issue;

create function offer_private.precheck(uuid,text) returns table(ok int)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select 1 from public.profiles where id=$1 and active and $2='fixture' and (role='admin' or (role='manager' and not pending and $2=any(stores) and wants is distinct from 'associate'))
$fn$;
alter function offer_private.precheck(uuid,text) owner to phone_internal;
revoke all on function offer_private.precheck(uuid,text) from public,anon,authenticated;
grant execute on function offer_private.precheck(uuid,text) to phone_issue;

create function offer_private.room(text,text,date) returns table(data jsonb,pos text,writer text)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select data, ctid::text as pos, xmin::text as writer from public.queue_public
    where id=$1 and store=$2 and qdate=$3 for update
$fn$;
alter function offer_private.room(text,text,date) owner to phone_internal;
revoke all on function offer_private.room(text,text,date) from public,anon,authenticated;
grant execute on function offer_private.room(text,text,date) to phone_accept,phone_issue;

create function offer_private.config() returns table(value jsonb)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select value from public.app_data where key='lpc:config:v2' for share
$fn$;
alter function offer_private.config() owner to phone_internal;
revoke all on function offer_private.config() from public,anon,authenticated;
grant execute on function offer_private.config() to phone_issue;

create function offer_private.rotate(text,jsonb,tid,text) returns table(id text)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
update public.queue_public set data=jsonb_set(data,'{offers}',$2::jsonb),
      updated_at=greatest(clock_timestamp(),updated_at+interval '1 millisecond')
    where id=$1 and ctid=$3::tid and xmin::text=$4 and data->'offers' is distinct from $2::jsonb
      and qdate=(clock_timestamp() at time zone 'America/New_York')::date returning id
$fn$;
alter function offer_private.rotate(text,jsonb,tid,text) owner to phone_internal;
revoke all on function offer_private.rotate(text,jsonb,tid,text) from public,anon,authenticated;
grant execute on function offer_private.rotate(text,jsonb,tid,text) to phone_issue;

create function offer_private.target(text,text) returns table(user_id uuid)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select user_id from public.floor_people where store=$1 and person_id=$2 and $1='fixture' for share
$fn$;
alter function offer_private.target(text,text) owner to phone_internal;
revoke all on function offer_private.target(text,text) from public,anon,authenticated;
grant execute on function offer_private.target(text,text) to phone_issue;

create function offer_private.mint(text,text,uuid,text) returns table(offer_id uuid)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
-- Proposal for the private issuer, NOT the browser. Call only in the
-- transaction which actually wrote a NEW offer, with the trusted linked
-- account and roster ID. A later unchanged re-save cannot mint a ticket here.
insert into offer_private.issuance(account,person,room_id,desk,starts,ends,tuple_id,stamp)
select f.user_id,f.person_id,q.id,$2,q.data->'offers'->$2->>'at',
       q.data->'offers'->$2->>'until',q.ctid,q.updated_at
from public.queue_public q join public.floor_people f
  on f.store=q.store and f.person_id=q.data->'offers'->$2->>'id'
where q.id=$1 and f.user_id=$3 and f.person_id=$4
  and q.xmin::text::numeric = pg_current_xact_id()::text::numeric % 4294967296
returning offer_id

$fn$;
alter function offer_private.mint(text,text,uuid,text) owner to phone_internal;
revoke all on function offer_private.mint(text,text,uuid,text) from public,anon,authenticated;
grant execute on function offer_private.mint(text,text,uuid,text) to phone_issue;

create function offer_private.lookup(uuid) returns table(store text,person_id text)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select case when store='fixture' then store end,case when store='fixture' then person_id end from public.floor_people where user_id=$1
$fn$;
alter function offer_private.lookup(uuid) owner to phone_internal;
revoke all on function offer_private.lookup(uuid) from public,anon,authenticated;
grant execute on function offer_private.lookup(uuid) to phone_accept;

create function offer_private.linked(uuid) returns table(store text,person_id text)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select store,person_id from public.floor_people where user_id=$1 and store='fixture' and (select count(*) from public.floor_people where user_id=$1)=1 for share
$fn$;
alter function offer_private.linked(uuid) owner to phone_internal;
revoke all on function offer_private.linked(uuid) from public,anon,authenticated;
grant execute on function offer_private.linked(uuid) to phone_accept;

create function offer_private.profile(uuid) returns table(active boolean,pending boolean,role text,wants text)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select active,pending,role,wants from public.profiles where id=$1 for share
$fn$;
alter function offer_private.profile(uuid) owner to phone_internal;
revoke all on function offer_private.profile(uuid) from public,anon,authenticated;
grant execute on function offer_private.profile(uuid) to phone_accept;

create function offer_private.settings(text) returns table(value jsonb)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select value from public.app_data where key=$1 for share
$fn$;
alter function offer_private.settings(text) owner to phone_internal;
revoke all on function offer_private.settings(text) from public,anon,authenticated;
grant execute on function offer_private.settings(text) to phone_accept;

create function offer_private.review(text,uuid,text,numeric,tid) returns setof offer_private.issuance
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select * from offer_private.issuance where room_id=$1 and account=$2 and person=$3 and writer::text::numeric % 4294967296=$4 and tuple_id=$5 and operation_id is null for update
$fn$;
alter function offer_private.review(text,uuid,text,numeric,tid) owner to phone_internal;
revoke all on function offer_private.review(text,uuid,text,numeric,tid) from public,anon,authenticated;
grant execute on function offer_private.review(text,uuid,text,numeric,tid) to phone_accept;

create function offer_private.ticket(text,uuid,text,uuid) returns setof offer_private.issuance
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select * from offer_private.issuance where room_id=$1 and account=$2 and person=$3 and offer_id=$4 for update
$fn$;
alter function offer_private.ticket(text,uuid,text,uuid) owner to phone_internal;
revoke all on function offer_private.ticket(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function offer_private.ticket(text,uuid,text,uuid) to phone_accept;

create function offer_private.used(uuid,uuid) returns table(found int)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
select 1 from offer_private.issuance where account=$1 and operation_id=$2
$fn$;
alter function offer_private.used(uuid,uuid) owner to phone_internal;
revoke all on function offer_private.used(uuid,uuid) from public,anon,authenticated;
grant execute on function offer_private.used(uuid,uuid) to phone_accept;

create function offer_private.claim(text,text,date,text,jsonb,jsonb,uuid) returns table(updated_at timestamptz)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
update public.queue_public q set
      data = jsonb_set(jsonb_set(jsonb_set(q.data, '{stations}',
        coalesce(q.data->'stations','{}'::jsonb) || jsonb_build_object($4::text,$5::jsonb)),
        '{sits}',coalesce(q.data->'sits','[]'::jsonb) || jsonb_build_array($6::jsonb)),
        '{offers}', (q.data->'offers') - $4::text),
      updated_at=greatest(clock_timestamp(),q.updated_at + interval '1 millisecond')
    from offer_private.issuance t
    where q.id=$1 and q.store=$2 and q.qdate=$3 and t.offer_id=$7 and t.room_id=q.id
      and $5->>'id'=t.person and $6->>'id'=t.person and $6->>'via'='line' and t.operation_id is null and q.ctid=t.tuple_id and q.updated_at=t.stamp
      and q.xmin::text::numeric = t.writer::text::numeric % 4294967296
      and q.data->'offers'->$4->>'id'=t.person and q.data->'offers'->$4->>'at'=t.starts
      and q.data->'offers'->$4->>'until'=t.ends and t.desk=$4
      and (clock_timestamp() at time zone 'America/New_York')::date=q.qdate
      and clock_timestamp() >= t.starts::timestamptz and clock_timestamp() < t.ends::timestamptz
    returning q.updated_at
$fn$;
alter function offer_private.claim(text,text,date,text,jsonb,jsonb,uuid) owner to phone_internal;
revoke all on function offer_private.claim(text,text,date,text,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function offer_private.claim(text,text,date,text,jsonb,jsonb,uuid) to phone_accept;

create function offer_private.record(uuid,uuid,date) returns table(accepted_at timestamptz)
 language sql volatile security definer set search_path=pg_catalog,pg_temp as $fn$
update offer_private.issuance set operation_id=$2,accepted_at=clock_timestamp()
    where exists(select 1 from public.queue_public q where q.id=room_id and q.xmin::text::numeric=pg_current_xact_id()::text::numeric%4294967296 and q.data->'stations'->desk->>'id'=person and not (q.data->'offers' ? desk)) and offer_id=$1 and operation_id is null and clock_timestamp() < ends::timestamptz
      and (clock_timestamp() at time zone 'America/New_York')::date=$3
    returning accepted_at
$fn$;
alter function offer_private.record(uuid,uuid,date) owner to phone_internal;
revoke all on function offer_private.record(uuid,uuid,date) from public,anon,authenticated;
grant execute on function offer_private.record(uuid,uuid,date) to phone_accept;

create function offer_private.receipt(uuid,text,uuid,uuid,text,text,text) returns table(accepted_at timestamptz)
 language sql stable security definer set search_path=pg_catalog,pg_temp as $fn$
 select t.accepted_at from offer_private.issuance t
 join public.profiles p on p.id=t.account
 join public.floor_people f on f.user_id=t.account and f.person_id=t.person and f.store='fixture'
 where p.id=$1 and p.active and p.role in ('manager','overseer') and (p.pending or p.wants='associate')
 and (select count(*) from public.floor_people where user_id=$1)=1
 and t.room_id=$2 and $2='fixture:'||to_char(clock_timestamp() at time zone 'America/New_York','YYYY-MM-DD')
 and t.offer_id=$3 and t.operation_id=$4 and t.desk=$5 and t.starts=$6 and t.ends=$7
$fn$;
alter function offer_private.receipt(uuid,text,uuid,uuid,text,text,text) owner to phone_internal;
revoke all on function offer_private.receipt(uuid,text,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function offer_private.receipt(uuid,text,uuid,uuid,text,text,text) to phone_read;

-- Reject even a BYPASSRLS legacy HTTP writer in this isolated project. Only
-- the offline table owner may seed rows. No browser has either identity.
create function offer_private.guard_queue() returns trigger
 language plpgsql security invoker set search_path=pg_catalog,pg_temp as $fn$
begin
  if current_user <> 'phone_internal' and
     current_user <> (select pg_get_userbyid(relowner) from pg_class where oid=tg_relid)
     and ((tg_op <> 'INSERT' and (old.store='fixture' or old.id like 'fixture:%'))
       or (tg_op <> 'DELETE' and (new.store='fixture' or new.id like 'fixture:%'))) then
    raise exception using errcode='42501',message='isolated phone demo';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$fn$;
revoke all on function offer_private.guard_queue() from public,anon,authenticated;
create trigger demo_only before insert or update or delete on public.queue_public
for each row execute function offer_private.guard_queue();

-- Abort setup if inherited or platform default grants defeat the intended boundary.
do $check$
declare r text;
begin
 foreach r in array array['anon','authenticated','phone_issue','phone_accept','phone_read'] loop
   if has_table_privilege(r,'offer_private.issuance','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     or has_any_column_privilege(r,'offer_private.issuance','SELECT,INSERT,UPDATE')
     or pg_has_role(r,'phone_internal','MEMBER')
     or (r in ('authenticated','anon') and has_schema_privilege(r,'offer_private','USAGE'))
     or exists (select from pg_proc p where p.pronamespace='offer_private'::regnamespace
       and has_function_privilege(r,p.oid,'EXECUTE')
       and not (case r
         when 'phone_read' then p.proname='receipt'
         when 'phone_issue' then p.proname in ('manager','precheck','room','config','target','mint','rotate','carry')
         when 'phone_accept' then p.proname in ('room','lookup','linked','profile','settings','review','ticket','used','claim','record','carry')
         else false end)) then raise exception 'unexpected private access for %',r;
   end if;
   if r like 'phone_%' and exists (
     select from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')
     and (has_any_column_privilege(r,c.oid,'SELECT,INSERT,UPDATE') or has_table_privilege(r,c.oid,'DELETE,TRUNCATE'))
   ) then raise exception 'unexpected public access for %',r; end if;
 end loop;
end
$check$;
