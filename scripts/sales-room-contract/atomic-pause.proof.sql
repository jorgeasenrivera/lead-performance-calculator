-- Disposable schema only. This is the transaction body proposal, not a migration.
create table proof_floor (id text primary key, data jsonb not null, updated_at timestamptz not null);
create table proof_phone (like proof_floor including all);
create table proof_receipt (
  scope text, actor text, op text, arguments jsonb not null, lanes boolean[] not null,
  primary key(scope, actor, op)
);

create function proof_presence(
  scope text, actor text, origin text, op text, action text, prior_pause text,
  floor_revision timestamptz, phone_revision timestamptz
) returns text language plpgsql as $$
declare
  f proof_floor;
  p proof_phone;
  saved jsonb;
  paused_lanes boolean[];
  args jsonb := jsonb_build_array(origin, action, prior_pause, floor_revision, phone_revision);
  at_time timestamptz := clock_timestamp();
  lane jsonb;
  rows jsonb[];
  idx integer;
  member jsonb;
  held jsonb;
  status text;
  next_status text;
  path text[];
  marker jsonb;
  changed boolean[] := array[false, false];
begin
  if origin is null or origin not in ('floor','line') or action is null
      or action not in ('lunch','away','return') or actor is null or actor = ''
      or op is null or op = '' or (action = 'return' and prior_pause is null)
      or (action <> 'return' and prior_pause is not null) then
    return 'invalid';
  end if;
  -- Caller authorization and store/day/config fences belong ahead of these locks.
  -- Fixed order serializes overlapping operations and their receipt lookup.
  select * into f from proof_floor where id = scope for update;
  select * into p from proof_phone where id = scope for update;
  if f.id is null or p.id is null then return 'unavailable'; end if;
  select r.arguments into saved from proof_receipt r
    where r.scope = proof_presence.scope and r.actor = proof_presence.actor and r.op = proof_presence.op;
  if found then
    if saved = args then return 'replay'; end if;
    return 'operation-reused';
  end if;
  if f.updated_at is distinct from floor_revision or p.updated_at is distinct from phone_revision then
    return 'stale';
  end if;

  if action = 'return' then
    select r.lanes into paused_lanes from proof_receipt r
      where r.scope = proof_presence.scope and r.actor = proof_presence.actor and r.op = prior_pause
        and r.arguments->>1 in ('lunch','away');
    if not found then return 'not-our-pause'; end if;
  end if;
  rows := array[f.data, p.data];
  next_status := case when action = 'return' then 'waiting' else action end;
  for i in 1..2 loop
    lane := rows[i];
    if jsonb_typeof(lane->'line') is distinct from 'array' then return 'unavailable'; end if;
    if (select count(*) from jsonb_array_elements(lane->'line') e where e->>'id' = actor) > 1 then
      return 'unavailable';
    end if;
    select (n - 1)::integer, e into idx, member
      from jsonb_array_elements(lane->'line') with ordinality l(e,n) where e->>'id' = actor;
    if not found then
      if (i = 1 and origin = 'floor') or (i = 2 and origin = 'line') then return 'not-in-origin'; end if;
      if action = 'return' and paused_lanes[i] then return 'not-our-pause'; end if;
      continue;
    end if;
    if action = 'return' and not paused_lanes[i] then return 'not-our-pause'; end if;
    status := coalesce(member->>'status', 'waiting');
    marker := member->'linkedPause';
    held := null;
    if i = 2 then
      select jsonb_object_agg(k, jsonb_build_array(v->>'id',v->>'at')) into held
        from jsonb_each(coalesce(lane->'stations','{}'::jsonb)) s(k,v) where v->>'id' = actor;
    end if;
    if action = 'return' then
      if status not in ('lunch','away') or marker->>'op' is distinct from prior_pause
        or member->>'statusAt' is distinct from marker->>'at'
        or marker->'held' is distinct from coalesce(held,'null'::jsonb) then return 'not-our-pause'; end if;
      member := member - 'linkedPause';
    else
      if status <> 'waiting' then return 'not-waiting'; end if;
      member := member || jsonb_build_object('linkedPause',jsonb_build_object('op',op,'at',at_time,'held',held));
    end if;
    path := array['line',idx::text];
    member := member || jsonb_build_object('status',next_status,'statusAt',at_time,
      'awayReason',case when action = 'return' then null else action end);
    lane := jsonb_set(lane, path, member);
    lane := jsonb_set(lane, '{history}', coalesce(lane->'history','[]'::jsonb) ||
      jsonb_build_array(jsonb_build_object('t',at_time,'action',case when action = 'return' then 'back' else action end,
        'id',actor,'who',coalesce(member->>'label',''),'by','self','from',case when action = 'return' then status end)));
    if i = 2 and action <> 'return' and jsonb_typeof(lane->'offers') = 'object' then
      -- End this recipient's offer without adding a pass or restoring it on Return.
      lane := jsonb_set(lane,'{offers}',coalesce((select jsonb_object_agg(k,
        case when v->>'id' = actor then jsonb_build_object('id',null,'at',v->'at','passed',coalesce(v->'passed','[]'::jsonb))
          else v end) from jsonb_each(lane->'offers') o(k,v)), '{}'::jsonb));
    end if;
    rows[i] := lane;
    changed[i] := true;
  end loop;

  if changed[1] then
    update proof_floor set data = rows[1], updated_at = greatest(at_time, f.updated_at + interval '1 millisecond') where id = scope;
  end if;
  if changed[2] then
    update proof_phone set data = rows[2], updated_at = greatest(at_time, p.updated_at + interval '1 millisecond') where id = scope;
  end if;
  insert into proof_receipt values (scope, actor, op, args, changed);
  return 'committed';
end;
$$;
