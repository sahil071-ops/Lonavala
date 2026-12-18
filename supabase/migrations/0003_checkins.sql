-- Phase 2: check-ins. event_state() now includes them, newest first.

create or replace function event_state(p_event uuid default null) returns jsonb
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
              ) order by c.climbed_at, c.created_at) from climbs c where c.event_id = (select id from e)), '[]'::jsonb),
    'checkins', coalesce((select jsonb_agg(jsonb_build_object(
                'id', k.id, 'team_id', k.team_id, 'climber_id', k.climber_id, 'place', k.place,
                'direction', k.direction, 'note', k.note, 'at', k.at, 'client_id', k.client_id
              ) order by k.at desc) from checkins k join teams t on t.id = k.team_id where t.event_id = (select id from e)), '[]'::jsonb)
  )
$$;

-- Save a check-in. Safe to retry: a second call with the same client_id changes nothing.
create function add_checkin(p jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  kid uuid;
begin
  insert into checkins (team_id, climber_id, place, direction, note, at, client_id)
  values ((p->>'team_id')::uuid, (p->>'climber_id')::uuid, p->>'place', p->>'direction',
          coalesce(p->>'note', ''), (p->>'at')::timestamptz, (p->>'client_id')::uuid)
  on conflict (client_id) do nothing
  returning id into kid;
  if kid is null then
    select id into kid from checkins where client_id = (p->>'client_id')::uuid;
  end if;
  return kid;
end
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function add_checkin(jsonb), event_state(uuid) from public, anon, authenticated;
    grant execute on function add_checkin(jsonb), event_state(uuid) to service_role;
  end if;
end
$$;
