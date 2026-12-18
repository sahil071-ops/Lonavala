-- Climbing weekend: schema. See docs/SPEC.md §5.
-- Only our Next.js server talks to the database, with the secret key.
-- Every table has row level security on and no policies, so the public key reads nothing.

create table events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date,
  ends_on date,
  logging_deadline timestamptz,
  locked_at timestamptz,
  scoring jsonb not null,
  created_at timestamptz not null default now()
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (event_id, name)
);

create table climbers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  team_id uuid references teams (id) on delete restrict,
  name text not null,
  role text not null default 'climber' check (role in ('climber', 'organiser')),
  code_hash text unique,
  code_issued_at timestamptz,
  code_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index climbers_team_idx on climbers (team_id);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  climber_id uuid not null references climbers (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_climber_idx on sessions (climber_id);

create table sign_in_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index sign_in_attempts_ip_at_idx on sign_in_attempts (ip_hash, at);

create table crags (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  multiplier numeric not null default 1 check (multiplier > 0),
  photo_path text,
  unique (event_id, slug)
);

create table routes (
  id uuid primary key default gen_random_uuid(),
  crag_id uuid not null references crags (id) on delete restrict,
  number int not null,
  name text not null,
  length_m int,
  bolts int,
  stars int not null default 0,
  note text not null default '',
  warning text not null default '',
  is_open boolean not null default true,
  line jsonb,         -- [[x, y], ...] as fractions 0..1 of the photo, bottom first
  bolt_points jsonb,  -- [[x, y], ...], for drawing only
  tag jsonb,          -- [x, y], where the number label sits
  unique (crag_id, number)
);

create table pitches (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references routes (id) on delete cascade,
  number int not null check (number >= 1),
  grade text not null,
  unique (route_id, number)
);

create table climbs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete restrict,
  team_id uuid references teams (id) on delete restrict,
  route_id uuid not null references routes (id) on delete restrict,
  logged_by uuid not null references climbers (id) on delete restrict,
  climbed_at timestamptz not null,
  note text not null default '',
  client_id uuid not null unique,
  removed_at timestamptz,
  removed_by uuid references climbers (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index climbs_event_idx on climbs (event_id, climbed_at);

create table climb_results (
  id uuid primary key default gen_random_uuid(),
  climb_id uuid not null references climbs (id) on delete restrict,
  climber_id uuid not null references climbers (id) on delete restrict,
  laps int not null default 1 check (laps between 1 and 3),
  style text check (style in ('lead', 'toprope')), -- empty for multi-pitch
  onsight boolean not null default false,
  rested boolean not null default false,
  unique (climb_id, climber_id)
);
create index climb_results_climber_idx on climb_results (climber_id);

create table pitch_results (
  id uuid primary key default gen_random_uuid(),
  climb_result_id uuid not null references climb_results (id) on delete cascade,
  pitch_id uuid not null references pitches (id) on delete restrict,
  kind text not null check (kind in ('led', 'onsight', 'followed', 'rest', 'gear')),
  unique (climb_result_id, pitch_id)
);

create table checkins (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete restrict,
  climber_id uuid not null references climbers (id) on delete restrict,
  place text not null,
  direction text not null check (direction in ('arrived', 'left')),
  note text not null default '',
  at timestamptz not null default now(),
  client_id uuid not null unique
);
create index checkins_team_idx on checkins (team_id, at desc);

create table audit_log (
  id bigint generated always as identity primary key,
  climber_id uuid references climbers (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

alter table events enable row level security;
alter table teams enable row level security;
alter table climbers enable row level security;
alter table sessions enable row level security;
alter table sign_in_attempts enable row level security;
alter table crags enable row level security;
alter table routes enable row level security;
alter table pitches enable row level security;
alter table climbs enable row level security;
alter table climb_results enable row level security;
alter table pitch_results enable row level security;
alter table checkins enable row level security;
alter table audit_log enable row level security;

-- A climb and its results, as JSON, for the audit log.
create function climb_snapshot(p_climb uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'route_id', c.route_id, 'team_id', c.team_id, 'climbed_at', c.climbed_at,
    'note', c.note, 'removed_at', c.removed_at,
    'results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'climber_id', r.climber_id, 'laps', r.laps, 'style', r.style, 'onsight', r.onsight, 'rested', r.rested,
        'pitches', coalesce((select jsonb_agg(jsonb_build_object('pitch_id', p.pitch_id, 'kind', p.kind))
                             from pitch_results p where p.climb_result_id = r.id), '[]'::jsonb)
      ) order by r.climber_id) from climb_results r where r.climb_id = c.id), '[]'::jsonb)
  ) from climbs c where c.id = p_climb
$$;

create function insert_climb_results(p_climb uuid, p_results jsonb) returns void
language plpgsql set search_path = public as $$
declare
  res jsonb;
  pr jsonb;
  rid uuid;
begin
  for res in select * from jsonb_array_elements(p_results) loop
    insert into climb_results (climb_id, climber_id, laps, style, onsight, rested)
    values (p_climb, (res->>'climber_id')::uuid, coalesce((res->>'laps')::int, 1), nullif(res->>'style', ''),
            coalesce((res->>'onsight')::boolean, false), coalesce((res->>'rested')::boolean, false))
    returning id into rid;
    for pr in select * from jsonb_array_elements(coalesce(res->'pitches', '[]'::jsonb)) loop
      insert into pitch_results (climb_result_id, pitch_id, kind)
      values (rid, (pr->>'pitch_id')::uuid, pr->>'kind');
    end loop;
  end loop;
end
$$;

-- Write a climb and its results in one transaction. Safe to retry: a second call
-- with the same client_id returns the first climb's id and changes nothing.
create function log_climb(p jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  cid uuid;
begin
  insert into climbs (event_id, team_id, route_id, logged_by, climbed_at, note, client_id)
  values ((p->>'event_id')::uuid, nullif(p->>'team_id', '')::uuid, (p->>'route_id')::uuid, (p->>'logged_by')::uuid,
          (p->>'climbed_at')::timestamptz, coalesce(p->>'note', ''), (p->>'client_id')::uuid)
  on conflict (client_id) do nothing
  returning id into cid;

  if cid is null then
    select id into cid from climbs where client_id = (p->>'client_id')::uuid;
    return cid;
  end if;

  perform insert_climb_results(cid, p->'results');
  insert into audit_log (climber_id, action, entity, entity_id, after)
  values ((p->>'logged_by')::uuid, 'log', 'climb', cid, climb_snapshot(cid));
  return cid;
end
$$;

-- Replace a climb's results (and note) in one transaction.
create function edit_climb(p_climb uuid, p_actor uuid, p jsonb) returns void
language plpgsql set search_path = public as $$
declare
  before_snap jsonb := climb_snapshot(p_climb);
begin
  if before_snap is null then raise exception 'climb not found'; end if;
  delete from pitch_results where climb_result_id in (select id from climb_results where climb_id = p_climb);
  delete from climb_results where climb_id = p_climb;
  perform insert_climb_results(p_climb, p->'results');
  update climbs set note = coalesce(p->>'note', note),
                    climbed_at = coalesce((p->>'climbed_at')::timestamptz, climbed_at),
                    updated_at = now()
  where id = p_climb;
  insert into audit_log (climber_id, action, entity, entity_id, before, after)
  values (p_actor, 'edit', 'climb', p_climb, before_snap, climb_snapshot(p_climb));
end
$$;

-- Remove or put back a climb. Climbs are never deleted.
create function set_climb_removed(p_climb uuid, p_actor uuid, p_removed boolean) returns void
language plpgsql set search_path = public as $$
declare
  before_snap jsonb := climb_snapshot(p_climb);
begin
  if before_snap is null then raise exception 'climb not found'; end if;
  if p_removed then
    update climbs set removed_at = coalesce(removed_at, now()), removed_by = coalesce(removed_by, p_actor), updated_at = now()
    where id = p_climb;
  else
    update climbs set removed_at = null, removed_by = null, updated_at = now() where id = p_climb;
  end if;
  insert into audit_log (climber_id, action, entity, entity_id, before, after)
  values (p_actor, case when p_removed then 'remove' else 'restore' end, 'climb', p_climb, before_snap, climb_snapshot(p_climb));
end
$$;

-- Supabase grants new functions to anon and authenticated. Only the server may call them.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function climb_snapshot(uuid), insert_climb_results(uuid, jsonb), log_climb(jsonb),
      edit_climb(uuid, uuid, jsonb), set_climb_removed(uuid, uuid, boolean) from public, anon, authenticated;
    grant execute on function climb_snapshot(uuid), insert_climb_results(uuid, jsonb), log_climb(jsonb),
      edit_climb(uuid, uuid, jsonb), set_climb_removed(uuid, uuid, boolean) to service_role;
  end if;
end
$$;
