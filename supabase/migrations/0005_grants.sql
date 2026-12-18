-- Table access for the server key, set explicitly.
-- Supabase projects made with "automatically expose new tables" turned off give
-- service_role no rights on new tables, and every page would fail with
-- "permission denied". The public keys (anon, authenticated) get nothing:
-- row level security is on with no policies, and this removes the grants as well.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant select, insert, update, delete on all tables in schema public to service_role;
    grant usage, select on all sequences in schema public to service_role;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon, authenticated;
    revoke all on all sequences in schema public from anon, authenticated;
  end if;
end
$$;
