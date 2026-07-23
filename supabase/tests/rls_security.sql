begin;

do $$
declare
  missing_rls text;
  expected_tables text[] := array[
    'profiles','projects','project_settings','ideas','scripts','script_versions',
    'script_claims','voice_profiles','voiceovers','media_assets','asset_licenses',
    'project_assets','timelines','scenes','subtitle_tracks','subtitle_cues',
    'music_tracks','render_jobs','renders','export_packages','publishing_accounts',
    'publishing_jobs','templates','analytics_entries','analytics_events','api_usage',
    'cost_limits','audit_logs','notifications','publication_metadata'
  ];
begin
  select string_agg(expected.table_name, ', ')
  into missing_rls
  from unnest(expected_tables) as expected(table_name)
  left join pg_class relation
    on relation.relname = expected.table_name
   and relation.relnamespace = 'public'::regnamespace
  where relation.oid is null or not relation.relrowsecurity;

  if missing_rls is not null then
    raise exception 'RLS missing: %', missing_rls;
  end if;

  if exists (
    select 1
    from storage.buckets
    where id in ('user-media','voiceovers','renders','thumbnails','exports','temporary-files')
      and public
  ) then
    raise exception 'A user storage bucket is public';
  end if;

  if (
    select count(*)
    from storage.buckets
    where id in ('user-media','voiceovers','renders','thumbnails','exports','temporary-files')
  ) <> 6 then
    raise exception 'Expected six private storage buckets';
  end if;

  if has_function_privilege('anon', 'public.handle_new_user()', 'execute')
    or has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')
  then
    raise exception 'Auth trigger function is exposed as RPC';
  end if;

  if (
    select count(*)
    from pg_constraint
    where contype = 'f'
      and connamespace = 'public'::regnamespace
      and conname like '%\_owner\_fkey' escape '\'
  ) < 20 then
    raise exception 'Tenant ownership foreign keys are incomplete';
  end if;

  if (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename = 'publication_metadata'
  ) <> 4 then
    raise exception 'publication_metadata RLS policies are incomplete';
  end if;
end
$$;

select
  'rls_security_ok' as result,
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity) as rls_tables,
  (select count(*) from storage.buckets where not public) as private_buckets;

rollback;
