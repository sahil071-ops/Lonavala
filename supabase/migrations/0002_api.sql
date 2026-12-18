-- Functions the server calls with supabase.rpc(). All database access goes through
-- these, so each request is one round trip and multi-row writes are one transaction.

-- Liveness check for the daily cron job, so a free project doesn't pause.
create function ping() returns int language sql stable as $$ select 1 $$;

-- The current event: the newest one.
create function current_event_id() returns uuid
language sql stable set search_path = public as $$
  select id from events order by created_at desc limit 1
$$;

-- Record a code attempt and return how many this IP made in the last 10 minutes.
create function record_sign_in_attempt(p_ip_hash text) returns int
language plpgsql set search_path = public as $$
declare
  n int;
begin
  delete from sign_in_attempts where at < now() - interval '1 day';
  insert into sign_in_attempts (ip_hash) values (p_ip_hash);
  select count(*) into n from sign_in_attempts where ip_hash = p_ip_hash and at > now() - interval '10 minutes';
  return n;
end
$$;

create function find_climber_by_code(p_code_hash text) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', id, 'name', name, 'role', role, 'team_id', team_id, 'event_id', event_id)
  from climbers where code_hash = p_code_hash
$$;

create function create_session(p_climber uuid, p_token_hash text, p_expires_at timestamptz) returns void
language plpgsql set search_path = public as $$
begin
  delete from sessions where expires_at < now();
  insert into sessions (climber_id, token_hash, expires_at) values (p_climber, p_token_hash, p_expires_at);
  update climbers set code_used_at = now() where id = p_climber;
end
$$;

create function session_climber(p_token_hash text) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'role', c.role, 'team_id', c.team_id, 'event_id', c.event_id)
  from sessions s join climbers c on c.id = s.climber_id
  where s.token_hash = p_token_hash and s.expires_at > now()
$$;

create function delete_session(p_token_hash text) returns void
language sql set search_path = public as $$
  delete from sessions where token_hash = p_token_hash
$$;

-- Give a climber a fresh code. The old code and all their sessions stop working.
create function issue_code(p_climber uuid, p_code_hash text, p_actor uuid) returns void
language plpgsql set search_path = public as $$
begin
  update climbers set code_hash = p_code_hash, code_issued_at = now(), code_used_at = null where id = p_climber;
  if not found then raise exception 'climber not found'; end if;
  delete from sessions where climber_id = p_climber;
  insert into audit_log (climber_id, action, entity, entity_id) values (p_actor, 'issue_code', 'climber', p_climber);
end
$$;

create function create_climber(p_event uuid, p_team uuid, p_name text, p_role text, p_code_hash text) returns uuid
language plpgsql set search_path = public as $$
declare
  cid uuid;
begin
  insert into climbers (event_id, team_id, name, role, code_hash, code_issued_at)
  values (p_event, p_team, p_name, p_role, p_code_hash, case when p_code_hash is null then null else now() end)
  returning id into cid;
  insert into audit_log (climber_id, action, entity, entity_id, after)
  values (cid, 'create', 'climber', cid, jsonb_build_object('name', p_name, 'role', p_role, 'team_id', p_team));
  return cid;
end
$$;

create function create_team(p_event uuid, p_name text) returns uuid
language sql set search_path = public as $$
  insert into teams (event_id, name) values (p_event, p_name) returning id
$$;

-- Everything the app needs to draw and score an event, as one JSON document.
-- Code hashes and sessions are never included.
create function event_state(p_event uuid default null) returns jsonb
language sql stable set search_path = public as $$
  with e as (select * from events where id = coalesce(p_event, current_event_id()))
  select jsonb_build_object(
    'now', now(),
    'event', (select jsonb_build_object('id', id, 'name', name, 'starts_on', starts_on, 'ends_on', ends_on,
                'logging_deadline', logging_deadline, 'locked_at', locked_at, 'scoring', scoring) from e),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
                       from teams t where t.event_id = (select id from e)), '[]'::jsonb),
    'climbers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', c.role, 'team_id', c.team_id) order by c.name)
                          from climbers c where c.event_id = (select id from e)), '[]'::jsonb),
    'crags', coalesce((select jsonb_agg(jsonb_build_object(
                'id', g.id, 'slug', g.slug, 'name', g.name, 'sort_order', g.sort_order,
                'multiplier', g.multiplier, 'photo_path', g.photo_path,
                'routes', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', r.id, 'number', r.number, 'name', r.name, 'length_m', r.length_m, 'bolts', r.bolts,
                    'stars', r.stars, 'note', r.note, 'warning', r.warning, 'is_open', r.is_open,
                    'line', r.line, 'bolt_points', r.bolt_points, 'tag', r.tag,
                    'pitches', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'grade', p.grade) order by p.number)
                                         from pitches p where p.route_id = r.id), '[]'::jsonb)
                  ) order by r.number) from routes r where r.crag_id = g.id), '[]'::jsonb)
              ) order by g.sort_order, g.name) from crags g where g.event_id = (select id from e)), '[]'::jsonb),
    'climbs', coalesce((select jsonb_agg(jsonb_build_object(
                'id', c.id, 'team_id', c.team_id, 'route_id', c.route_id, 'logged_by', c.logged_by,
                'climbed_at', c.climbed_at, 'note', c.note, 'client_id', c.client_id,
                'removed_at', c.removed_at, 'removed_by', c.removed_by, 'created_at', c.created_at,
                'results', coalesce((select jsonb_agg(jsonb_build_object(
                    'climber_id', r.climber_id, 'laps', r.laps, 'style', r.style, 'onsight', r.onsight, 'rested', r.rested,
                    'pitches', coalesce((select jsonb_agg(jsonb_build_object('pitch_id', pr.pitch_id, 'kind', pr.kind))
                                         from pitch_results pr where pr.climb_result_id = r.id), '[]'::jsonb)
                  )) from climb_results r where r.climb_id = c.id), '[]'::jsonb)
              ) order by c.climbed_at, c.created_at) from climbs c where c.event_id = (select id from e)), '[]'::jsonb)
  )
$$;

-- Load an event and its crags, routes and pitches from seed/routes.json and seed/scoring.json.
create function seed_event(p jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  eid uuid;
  crag jsonb;
  route jsonb;
  gid uuid;
  rid uuid;
  i int;
begin
  insert into events (name, scoring) values (p->>'name', p->'scoring') returning id into eid;
  for crag in select * from jsonb_array_elements(p->'crags') loop
    insert into crags (event_id, slug, name, sort_order, multiplier, photo_path)
    values (eid, crag->>'slug', crag->>'name', (crag->>'sortOrder')::int, (crag->>'multiplier')::numeric, crag->>'photo')
    returning id into gid;
    for route in select * from jsonb_array_elements(crag->'routes') loop
      insert into routes (crag_id, number, name, length_m, bolts, stars, note, warning, is_open, line, bolt_points, tag)
      values (gid, (route->>'number')::int, route->>'name', (route->>'lengthM')::int, (route->>'bolts')::int,
              coalesce((route->>'stars')::int, 0), coalesce(route->>'note', ''), coalesce(route->>'warning', ''),
              coalesce((route->>'isOpen')::boolean, true),
              nullif(route->'line', 'null'::jsonb), nullif(route->'boltPoints', 'null'::jsonb), nullif(route->'tag', 'null'::jsonb))
      returning id into rid;
      for i in 0 .. jsonb_array_length(route->'pitches') - 1 loop
        insert into pitches (route_id, number, grade) values (rid, i + 1, route->'pitches'->>i);
      end loop;
    end loop;
  end loop;
  insert into audit_log (action, entity, entity_id) values ('seed', 'event', eid);
  return eid;
end
$$;

do $$
declare
  fns text := 'ping(), current_event_id(), record_sign_in_attempt(text), find_climber_by_code(text),
    create_session(uuid, text, timestamptz), session_climber(text), delete_session(text),
    issue_code(uuid, text, uuid), create_climber(uuid, uuid, text, text, text), create_team(uuid, text),
    event_state(uuid), seed_event(jsonb)';
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function ' || fns || ' from public, anon, authenticated';
    execute 'grant execute on function ' || fns || ' to service_role';
  end if;
end
$$;
