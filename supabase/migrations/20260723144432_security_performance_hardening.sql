-- The auth trigger is invoked by PostgreSQL and must not be exposed as an RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Ensure every tenant-scoped foreign key belongs to the same owner.
create unique index if not exists projects_id_owner_uidx on public.projects (id, owner_id);
create unique index if not exists scripts_id_owner_uidx on public.scripts (id, owner_id);
create unique index if not exists voice_profiles_id_owner_uidx on public.voice_profiles (id, owner_id);
create unique index if not exists media_assets_id_owner_uidx on public.media_assets (id, owner_id);
create unique index if not exists timelines_id_owner_uidx on public.timelines (id, owner_id);
create unique index if not exists subtitle_tracks_id_owner_uidx on public.subtitle_tracks (id, owner_id);
create unique index if not exists render_jobs_id_owner_uidx on public.render_jobs (id, owner_id);
create unique index if not exists renders_id_owner_uidx on public.renders (id, owner_id);
create unique index if not exists publishing_accounts_id_owner_uidx on public.publishing_accounts (id, owner_id);

alter table public.project_settings
  add constraint project_settings_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.ideas
  add constraint ideas_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.scripts
  add constraint scripts_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.voiceovers
  add constraint voiceovers_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.project_assets
  add constraint project_assets_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.timelines
  add constraint timelines_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.subtitle_tracks
  add constraint subtitle_tracks_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.music_tracks
  add constraint music_tracks_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.render_jobs
  add constraint render_jobs_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.renders
  add constraint renders_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.export_packages
  add constraint export_packages_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.publishing_jobs
  add constraint publishing_jobs_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.analytics_entries
  add constraint analytics_entries_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id);
alter table public.analytics_events
  add constraint analytics_events_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.api_usage
  add constraint api_usage_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id);
alter table public.notifications
  add constraint notifications_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;
alter table public.publication_metadata
  add constraint publication_metadata_project_owner_fkey
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;

alter table public.script_versions
  add constraint script_versions_script_owner_fkey
  foreign key (script_id, owner_id) references public.scripts (id, owner_id) on delete cascade;
alter table public.script_claims
  add constraint script_claims_script_owner_fkey
  foreign key (script_id, owner_id) references public.scripts (id, owner_id) on delete cascade;
alter table public.voiceovers
  add constraint voiceovers_voice_profile_owner_fkey
  foreign key (voice_profile_id, owner_id) references public.voice_profiles (id, owner_id);
alter table public.asset_licenses
  add constraint asset_licenses_asset_owner_fkey
  foreign key (asset_id, owner_id) references public.media_assets (id, owner_id) on delete cascade;
alter table public.project_assets
  add constraint project_assets_asset_owner_fkey
  foreign key (asset_id, owner_id) references public.media_assets (id, owner_id) on delete cascade;
alter table public.scenes
  add constraint scenes_timeline_owner_fkey
  foreign key (timeline_id, owner_id) references public.timelines (id, owner_id) on delete cascade;
alter table public.scenes
  add constraint scenes_asset_owner_fkey
  foreign key (asset_id, owner_id) references public.media_assets (id, owner_id);
alter table public.subtitle_cues
  add constraint subtitle_cues_track_owner_fkey
  foreign key (track_id, owner_id) references public.subtitle_tracks (id, owner_id) on delete cascade;
alter table public.music_tracks
  add constraint music_tracks_asset_owner_fkey
  foreign key (asset_id, owner_id) references public.media_assets (id, owner_id);
alter table public.renders
  add constraint renders_job_owner_fkey
  foreign key (render_job_id, owner_id) references public.render_jobs (id, owner_id) on delete cascade;
alter table public.export_packages
  add constraint export_packages_render_owner_fkey
  foreign key (render_id, owner_id) references public.renders (id, owner_id) on delete cascade;
alter table public.publishing_jobs
  add constraint publishing_jobs_render_owner_fkey
  foreign key (render_id, owner_id) references public.renders (id, owner_id) on delete cascade;
alter table public.publishing_jobs
  add constraint publishing_jobs_account_owner_fkey
  foreign key (account_id, owner_id) references public.publishing_accounts (id, owner_id);

-- Foreign keys used by worker joins and cascade deletion need a leading index.
create index if not exists analytics_entries_project_id_idx on public.analytics_entries (project_id);
create index if not exists analytics_events_owner_id_idx on public.analytics_events (owner_id);
create index if not exists analytics_events_project_id_idx on public.analytics_events (project_id);
create index if not exists api_usage_project_id_idx on public.api_usage (project_id);
create index if not exists asset_licenses_owner_id_idx on public.asset_licenses (owner_id);
create index if not exists audit_logs_actor_id_idx on public.audit_logs (actor_id);
create index if not exists export_packages_owner_id_idx on public.export_packages (owner_id);
create index if not exists export_packages_project_id_idx on public.export_packages (project_id);
create index if not exists export_packages_render_id_idx on public.export_packages (render_id);
create index if not exists ideas_owner_id_idx on public.ideas (owner_id);
create index if not exists music_tracks_asset_id_idx on public.music_tracks (asset_id);
create index if not exists music_tracks_owner_id_idx on public.music_tracks (owner_id);
create index if not exists music_tracks_project_id_idx on public.music_tracks (project_id);
create index if not exists notifications_project_id_idx on public.notifications (project_id);
create index if not exists project_assets_asset_id_idx on public.project_assets (asset_id);
create index if not exists project_assets_owner_id_idx on public.project_assets (owner_id);
create index if not exists project_settings_owner_id_idx on public.project_settings (owner_id);
create index if not exists publishing_jobs_account_id_idx on public.publishing_jobs (account_id);
create index if not exists publishing_jobs_project_id_idx on public.publishing_jobs (project_id);
create index if not exists publishing_jobs_render_id_idx on public.publishing_jobs (render_id);
create index if not exists render_jobs_project_id_idx on public.render_jobs (project_id);
create index if not exists renders_owner_id_idx on public.renders (owner_id);
create index if not exists scenes_asset_id_idx on public.scenes (asset_id);
create index if not exists scenes_owner_id_idx on public.scenes (owner_id);
create index if not exists script_claims_owner_id_idx on public.script_claims (owner_id);
create index if not exists subtitle_cues_owner_id_idx on public.subtitle_cues (owner_id);
create index if not exists subtitle_tracks_owner_id_idx on public.subtitle_tracks (owner_id);
create index if not exists subtitle_tracks_project_id_idx on public.subtitle_tracks (project_id);
create index if not exists timelines_owner_id_idx on public.timelines (owner_id);
create index if not exists voiceovers_voice_profile_id_idx on public.voiceovers (voice_profile_id);

-- Cache auth.uid() once per statement instead of recalculating it for every row.
do $$
declare
  policy_row record;
  role_list text;
  using_clause text;
  check_clause text;
begin
  for policy_row in
    select *
    from pg_policies
    where schemaname in ('public', 'storage')
      and (
        coalesce(qual, '') like '%auth.uid()%'
        or coalesce(with_check, '') like '%auth.uid()%'
      )
  loop
    select string_agg(quote_ident(role_name::text), ', ')
      into role_list
      from unnest(policy_row.roles) as role_name;
    using_clause := case
      when policy_row.qual is null then ''
      else ' using (' || replace(policy_row.qual, 'auth.uid()', '(select auth.uid())') || ')'
    end;
    check_clause := case
      when policy_row.with_check is null then ''
      else ' with check (' || replace(policy_row.with_check, 'auth.uid()', '(select auth.uid())') || ')'
    end;
    execute format(
      'drop policy %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
    execute format(
      'create policy %I on %I.%I as %s for %s to %s%s%s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      lower(policy_row.permissive),
      lower(policy_row.cmd),
      role_list,
      using_clause,
      check_clause
    );
  end loop;
end
$$;
