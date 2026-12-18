-- Phase 3: what the organiser screens need. Permission checks happen on the server
-- before any of these is called; each change is written to audit_log.

-- Wall photos replaced from the app. Kept in Postgres and served by our own server,
-- because phones never talk to Supabase directly.
create table photos (
  id uuid primary key default gen_random_uuid(),
  crag_id uuid not null references crags (id) on delete cascade,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null,
  created_at timestamptz not null default now()
);
alter table photos enable row level security;

-- Climbers with their code status, for People and codes. Never the hashes themselves.
create function admin_people(p_event uuid) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'role', c.role, 'team_id', c.team_id,
    'has_code', c.code_hash is not null, 'code_issued_at', c.code_issued_at, 'code_used_at', c.code_used_at,
    'has_climbs', exists (select 1 from climb_results r where r.climber_id = c.id)
                  or exists (select 1 from climbs l where l.logged_by = c.id)
                  or exists (select 1 from checkins k where k.climber_id = c.id)
  ) order by c.name), '[]'::jsonb)
  from climbers c where c.event_id = p_event
$$;

create function audit(p_actor uuid, p_action text, p_entity text, p_id uuid, p_before jsonb, p_after jsonb) returns void
language sql set search_path = public as $$
  insert into audit_log (climber_id, action, entity, entity_id, before, after) values (p_actor, p_action, p_entity, p_id, p_before, p_after)
$$;

create function update_event(p_event uuid, p jsonb, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b jsonb;
begin
  select to_jsonb(e) - 'scoring' into b from events e where id = p_event;
  update events set
    name = coalesce(nullif(trim(p->>'name'), ''), name),
    starts_on = case when p ? 'starts_on' then nullif(p->>'starts_on', '')::date else starts_on end,
    ends_on = case when p ? 'ends_on' then nullif(p->>'ends_on', '')::date else ends_on end,
    logging_deadline = case when p ? 'logging_deadline' then nullif(p->>'logging_deadline', '')::timestamptz else logging_deadline end
  where id = p_event;
  perform audit(p_actor, 'edit', 'event', p_event, b, (select to_jsonb(e) - 'scoring' from events e where id = p_event));
end
$$;

create function set_lock(p_event uuid, p_locked boolean, p_actor uuid) returns void
language plpgsql set search_path = public as $$
begin
  update events set locked_at = case when p_locked then coalesce(locked_at, now()) else null end where id = p_event;
  perform audit(p_actor, case when p_locked then 'lock' else 'reopen' end, 'event', p_event, null, null);
end
$$;

create function update_scoring(p_event uuid, p_scoring jsonb, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b jsonb;
begin
  select scoring into b from events where id = p_event;
  update events set scoring = p_scoring where id = p_event;
  perform audit(p_actor, 'edit', 'scoring', p_event, b, p_scoring);
end
$$;

create function update_crag(p_crag uuid, p jsonb, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b jsonb;
begin
  select to_jsonb(c) into b from crags c where id = p_crag;
  if b is null then raise exception 'crag not found'; end if;
  update crags set
    name = coalesce(nullif(trim(p->>'name'), ''), name),
    multiplier = coalesce((p->>'multiplier')::numeric, multiplier)
  where id = p_crag;
  perform audit(p_actor, 'edit', 'crag', p_crag, b, (select to_jsonb(c) from crags c where id = p_crag));
end
$$;

create function save_photo(p_crag uuid, p_content_type text, p_base64 text, p_actor uuid) returns uuid
language plpgsql set search_path = public as $$
declare
  pid uuid;
  b text;
begin
  select photo_path into b from crags where id = p_crag;
  insert into photos (crag_id, content_type, data) values (p_crag, p_content_type, decode(p_base64, 'base64')) returning id into pid;
  update crags set photo_path = '/photos/' || pid where id = p_crag;
  perform audit(p_actor, 'replace_photo', 'crag', p_crag, jsonb_build_object('photo_path', b), jsonb_build_object('photo_path', '/photos/' || pid));
  return pid;
end
$$;

create function get_photo(p_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('content_type', content_type, 'data', encode(data, 'base64')) from photos where id = p_id
$$;

create function route_snapshot(p_route uuid) returns jsonb
language sql stable set search_path = public as $$
  select to_jsonb(r) || jsonb_build_object('pitches', (select jsonb_agg(p.grade order by p.number) from pitches p where p.route_id = r.id))
  from routes r where r.id = p_route
$$;

-- Create a route (p has no id) or change one. Pitches are given as grades, pitch 1 first.
-- A pitch with climbs logged on it can be regraded but not taken away.
create function save_route(p jsonb, p_actor uuid) returns uuid
language plpgsql set search_path = public as $$
declare
  rid uuid := nullif(p->>'id', '')::uuid;
  b jsonb;
  grades jsonb := p->'pitches';
  n int;
  i int;
begin
  if rid is null then
    insert into routes (crag_id, number, name, length_m, bolts, stars, note, warning, is_open)
    values ((p->>'crag_id')::uuid, (p->>'number')::int, p->>'name', nullif(p->>'length_m', '')::int, nullif(p->>'bolts', '')::int,
            coalesce((p->>'stars')::int, 0), coalesce(p->>'note', ''), coalesce(p->>'warning', ''), coalesce((p->>'is_open')::boolean, true))
    returning id into rid;
  else
    b := route_snapshot(rid);
    if b is null then raise exception 'route not found'; end if;
    update routes set
      number = case when p ? 'number' then (p->>'number')::int else number end,
      name = case when p ? 'name' then p->>'name' else name end,
      length_m = case when p ? 'length_m' then nullif(p->>'length_m', '')::int else length_m end,
      bolts = case when p ? 'bolts' then nullif(p->>'bolts', '')::int else bolts end,
      stars = case when p ? 'stars' then (p->>'stars')::int else stars end,
      note = case when p ? 'note' then p->>'note' else note end,
      warning = case when p ? 'warning' then p->>'warning' else warning end,
      is_open = case when p ? 'is_open' then (p->>'is_open')::boolean else is_open end,
      line = case when p ? 'line' then nullif(p->'line', 'null'::jsonb) else line end,
      bolt_points = case when p ? 'bolt_points' then nullif(p->'bolt_points', 'null'::jsonb) else bolt_points end,
      tag = case when p ? 'tag' then nullif(p->'tag', 'null'::jsonb) else tag end
    where id = rid;
  end if;

  if grades is not null then
    n := jsonb_array_length(grades);
    if exists (select 1 from pitches pt join pitch_results pr on pr.pitch_id = pt.id where pt.route_id = rid and pt.number > n) then
      raise exception 'A pitch you took away has climbs logged on it';
    end if;
    delete from pitches where route_id = rid and number > n;
    for i in 1 .. n loop
      insert into pitches (route_id, number, grade) values (rid, i, grades->>(i - 1))
      on conflict (route_id, number) do update set grade = excluded.grade;
    end loop;
  end if;

  perform audit(p_actor, case when b is null then 'create' else 'edit' end, 'route', rid, b, route_snapshot(rid));
  return rid;
end
$$;

create function rename_team(p_team uuid, p_name text, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b text;
begin
  select name into b from teams where id = p_team;
  update teams set name = p_name where id = p_team;
  perform audit(p_actor, 'edit', 'team', p_team, jsonb_build_object('name', b), jsonb_build_object('name', p_name));
end
$$;

-- Only an empty team with nothing logged can go.
create function delete_team(p_team uuid, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b text;
begin
  if exists (select 1 from climbers where team_id = p_team) then raise exception 'Move or delete its climbers first'; end if;
  if exists (select 1 from climbs where team_id = p_team) or exists (select 1 from checkins where team_id = p_team) then
    raise exception 'This team has climbs or check-ins, so it stays';
  end if;
  select name into b from teams where id = p_team;
  delete from teams where id = p_team;
  perform audit(p_actor, 'delete', 'team', p_team, jsonb_build_object('name', b), null);
end
$$;

-- Rename or move a climber. Moving takes their points with them, because a team's
-- score is the sum of its current climbers.
create function update_climber(p_climber uuid, p jsonb, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b jsonb;
begin
  select jsonb_build_object('name', name, 'team_id', team_id) into b from climbers where id = p_climber;
  if b is null then raise exception 'climber not found'; end if;
  update climbers set
    name = coalesce(nullif(trim(p->>'name'), ''), name),
    team_id = case when p ? 'team_id' then nullif(p->>'team_id', '')::uuid else team_id end
  where id = p_climber;
  perform audit(p_actor, 'edit', 'climber', p_climber, b,
    (select jsonb_build_object('name', name, 'team_id', team_id) from climbers where id = p_climber));
end
$$;

-- A climber with climbs can't be deleted, only renamed or moved.
create function delete_climber(p_climber uuid, p_actor uuid) returns void
language plpgsql set search_path = public as $$
declare
  b jsonb;
begin
  if exists (select 1 from climb_results where climber_id = p_climber)
     or exists (select 1 from climbs where logged_by = p_climber or removed_by = p_climber)
     or exists (select 1 from checkins where climber_id = p_climber) then
    raise exception 'This climber has climbs, so they can only be renamed or moved';
  end if;
  select jsonb_build_object('name', name, 'team_id', team_id, 'role', role) into b from climbers where id = p_climber;
  update audit_log set climber_id = null where climber_id = p_climber;
  delete from climbers where id = p_climber;
  perform audit(p_actor, 'delete', 'climber', p_climber, b, null);
end
$$;

do $$
declare
  fns text := 'admin_people(uuid), audit(uuid, text, text, uuid, jsonb, jsonb), update_event(uuid, jsonb, uuid),
    set_lock(uuid, boolean, uuid), update_scoring(uuid, jsonb, uuid), update_crag(uuid, jsonb, uuid),
    save_photo(uuid, text, text, uuid), get_photo(uuid), route_snapshot(uuid), save_route(jsonb, uuid),
    rename_team(uuid, text, uuid), delete_team(uuid, uuid), update_climber(uuid, jsonb, uuid), delete_climber(uuid, uuid)';
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function ' || fns || ' from public, anon, authenticated';
    execute 'grant execute on function ' || fns || ' to service_role';
  end if;
end
$$;
