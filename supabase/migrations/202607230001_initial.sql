begin;

create extension if not exists pgcrypto;
create extension if not exists pgmq cascade;

create type public.app_role as enum ('user', 'admin');
create type public.project_status as enum (
  'draft', 'generating_ideas', 'generating_script', 'awaiting_script_review',
  'generating_voice', 'awaiting_media', 'preparing_timeline',
  'generating_subtitles', 'queued_for_render', 'rendering', 'ready',
  'publishing', 'published', 'cancelled', 'failed'
);
create type public.render_job_status as enum ('queued', 'processing', 'completed', 'failed', 'cancelled', 'retrying');
create type public.license_type as enum ('own', 'licensed', 'public_domain', 'creative_commons', 'author_permission', 'ai_generated', 'unknown');
create type public.publishing_platform as enum ('youtube', 'tiktok', 'instagram');
create type public.publishing_status as enum ('draft', 'awaiting_confirmation', 'queued', 'processing', 'published', 'failed', 'cancelled');

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = timezone('utc', now()); return new; end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  display_name text check (char_length(display_name) <= 120),
  locale text not null default 'ru',
  timezone text not null default 'UTC',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  status public.project_status not null default 'draft',
  current_step smallint not null default 1 check (current_step between 1 and 10),
  last_error_code text,
  last_error_message text,
  confirmed_ready_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.project_settings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null unique references public.projects(id) on delete cascade,
  anime_title text not null check (char_length(anime_title) between 1 and 120),
  topic text not null check (char_length(topic) between 3 and 500),
  characters text not null default '',
  format text not null,
  mood text not null,
  duration_seconds integer not null check (duration_seconds in (30, 45, 60, 90)),
  platform text not null check (platform in ('TikTok', 'YouTube Shorts', 'Instagram Reels')),
  language text not null default 'Русский',
  spoiler_level text not null,
  age_rating text not null,
  instructions text not null default '' check (char_length(instructions) <= 1500),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null,
  hook text not null,
  format text not null,
  spoiler_level text not null,
  duration_seconds integer not null check (duration_seconds between 10 and 180),
  fact_risk text not null check (fact_risk in ('низкий', 'средний', 'высокий')),
  copyright_risk text not null check (copyright_risk in ('низкий', 'средний', 'высокий')),
  selected boolean not null default false,
  provider text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null unique references public.projects(id) on delete cascade,
  current_version integer not null default 1 check (current_version > 0),
  text text not null default '',
  estimated_seconds numeric(7,2),
  spoiler_warning text,
  provider text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.script_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  script_id uuid not null references public.scripts(id) on delete cascade,
  version integer not null check (version > 0),
  text text not null,
  change_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (script_id, version)
);

create table public.script_claims (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  script_id uuid not null references public.scripts(id) on delete cascade,
  claim_text text not null,
  source_url text,
  verification_status text not null default 'needs_review' check (verification_status in ('needs_review', 'verified', 'rejected')),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.voice_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  provider text not null,
  provider_voice_id text not null,
  category text not null,
  style text not null,
  settings jsonb not null default '{}'::jsonb,
  permission_confirmed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, provider, provider_voice_id)
);

create table public.voiceovers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  voice_profile_id uuid references public.voice_profiles(id) on delete set null,
  storage_path text,
  mime_type text,
  duration_seconds numeric(9,3),
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  provider text not null,
  idempotency_key text not null,
  estimated_cost_usd numeric(12,6),
  actual_cost_usd numeric(12,6),
  error_code text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  original_name text not null,
  storage_bucket text not null default 'user-media',
  storage_path text not null,
  media_type text not null check (media_type in ('image', 'video', 'audio')),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 262144000),
  duration_seconds numeric(10,3),
  width integer,
  height integer,
  sha256 text,
  validation_status text not null default 'pending' check (validation_status in ('pending', 'valid', 'rejected')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (storage_bucket, storage_path)
);

create table public.asset_licenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  asset_id uuid not null unique references public.media_assets(id) on delete cascade,
  license_type public.license_type not null,
  source text not null,
  author text,
  source_url text,
  rights_confirmed boolean not null check (rights_confirmed),
  confirmed_at timestamptz not null default timezone('utc', now()),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.project_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  asset_id uuid not null references public.media_assets(id) on delete cascade,
  purpose text not null default 'visual',
  position integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  unique (project_id, asset_id)
);

create table public.timelines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null unique references public.projects(id) on delete cascade,
  version integer not null default 1,
  duration_seconds numeric(10,3) not null default 0,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.scenes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  timeline_id uuid not null references public.timelines(id) on delete cascade,
  asset_id uuid references public.media_assets(id) on delete set null,
  position integer not null check (position >= 0),
  narration text not null,
  start_ms integer not null check (start_ms >= 0),
  duration_ms integer not null check (duration_ms > 0),
  effect text not null default 'none',
  transition text not null default 'cut',
  text_position text not null default 'lower_center',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (timeline_id, position)
);

create table public.subtitle_tracks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  mode text not null default 'lines' check (mode in ('lines', 'words', 'karaoke')),
  language text not null default 'ru',
  style jsonb not null default '{}'::jsonb,
  validation_warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.subtitle_cues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.subtitle_tracks(id) on delete cascade,
  position integer not null check (position >= 0),
  start_ms integer not null check (start_ms >= 0),
  end_ms integer not null check (end_ms > start_ms),
  text text not null,
  words jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (track_id, position)
);

create table public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  asset_id uuid references public.media_assets(id) on delete set null,
  volume numeric(4,3) not null default 0.18 check (volume between 0 and 1),
  fade_in_ms integer not null default 600 check (fade_in_ms >= 0),
  fade_out_ms integer not null default 900 check (fade_out_ms >= 0),
  ducking boolean not null default true,
  loop boolean not null default false,
  trim_start_ms integer not null default 0 check (trim_start_ms >= 0),
  rights_confirmed boolean not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status public.render_job_status not null default 'queued',
  idempotency_key text not null,
  attempt integer not null default 0 check (attempt >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  progress smallint not null default 0 check (progress between 0 and 100),
  stage text not null default 'queued',
  cancel_requested_at timestamptz,
  locked_at timestamptz,
  locked_by text,
  started_at timestamptz,
  completed_at timestamptz,
  timeout_seconds integer not null default 1800 check (timeout_seconds between 60 and 7200),
  error_code text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);

create table public.renders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  render_job_id uuid not null unique references public.render_jobs(id) on delete cascade,
  storage_path text not null,
  thumbnail_path text,
  width integer not null default 1080 check (width = 1080),
  height integer not null default 1920 check (height = 1920),
  fps numeric(5,2) not null default 30 check (fps = 30),
  video_codec text not null default 'h264',
  audio_codec text not null default 'aac',
  duration_seconds numeric(10,3) not null,
  size_bytes bigint not null check (size_bytes > 0),
  technical_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.export_packages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  render_id uuid not null references public.renders(id) on delete cascade,
  storage_path text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed', 'expired')),
  size_bytes bigint,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.publishing_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  platform public.publishing_platform not null,
  external_account_id text not null,
  display_name text not null,
  encrypted_access_token text,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, platform, external_account_id)
);

create table public.publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  render_id uuid not null references public.renders(id) on delete cascade,
  account_id uuid references public.publishing_accounts(id) on delete set null,
  platform public.publishing_platform not null,
  status public.publishing_status not null default 'draft',
  privacy text not null default 'private',
  title text not null,
  description text not null default '',
  idempotency_key text not null,
  confirmation_hash text,
  confirmed_at timestamptz,
  external_video_id text,
  external_url text,
  error_code text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, platform, idempotency_key)
);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null,
  description text not null default '',
  settings jsonb not null default '{}'::jsonb,
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique nulls not distinct (owner_id, slug)
);

create table public.analytics_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  platform public.publishing_platform not null,
  publication_url text not null,
  published_at timestamptz not null,
  views bigint not null default 0 check (views >= 0),
  likes bigint not null default 0 check (likes >= 0),
  comments bigint not null default 0 check (comments >= 0),
  saves bigint not null default 0 check (saves >= 0),
  shares bigint not null default 0 check (shares >= 0),
  new_followers bigint not null default 0 check (new_followers >= 0),
  average_watch_seconds numeric(12,3),
  retention_percent numeric(6,3) check (retention_percent between 0 and 100),
  completion_percent numeric(6,3) check (completion_percent between 0 and 100),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  event_type text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.api_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  operation text not null,
  provider text not null,
  model text,
  input_units bigint check (input_units >= 0),
  output_units bigint check (output_units >= 0),
  estimated_cost_usd numeric(12,6),
  actual_cost_usd numeric(12,6),
  provider_request_id text,
  idempotency_key text not null,
  status text not null check (status in ('estimated', 'succeeded', 'failed')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, provider, idempotency_key)
);

create table public.cost_limits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  daily_limit_usd numeric(12,2) check (daily_limit_usd >= 0),
  monthly_limit_usd numeric(12,2) check (monthly_limit_usd >= 0),
  project_limit_usd numeric(12,2) check (project_limit_usd >= 0),
  warning_percent smallint not null default 80 check (warning_percent between 1 and 99),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  request_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index projects_owner_updated_idx on public.projects(owner_id, updated_at desc);
create index ideas_project_idx on public.ideas(project_id, created_at);
create index script_versions_script_idx on public.script_versions(script_id, version desc);
create index script_claims_script_status_idx on public.script_claims(script_id, verification_status);
create index voiceovers_project_idx on public.voiceovers(project_id, created_at desc);
create index media_assets_owner_created_idx on public.media_assets(owner_id, created_at desc);
create index project_assets_project_position_idx on public.project_assets(project_id, position);
create index scenes_timeline_position_idx on public.scenes(timeline_id, position);
create index subtitle_cues_track_position_idx on public.subtitle_cues(track_id, position);
create index render_jobs_status_created_idx on public.render_jobs(status, created_at);
create index render_jobs_owner_project_idx on public.render_jobs(owner_id, project_id, created_at desc);
create index renders_project_created_idx on public.renders(project_id, created_at desc);
create index exports_expires_idx on public.export_packages(expires_at) where status = 'ready';
create index publishing_jobs_status_idx on public.publishing_jobs(status, created_at);
create index analytics_owner_published_idx on public.analytics_entries(owner_id, published_at desc);
create index api_usage_owner_created_idx on public.api_usage(owner_id, created_at desc);
create index audit_owner_created_idx on public.audit_logs(owner_id, created_at desc);
create index notifications_owner_unread_idx on public.notifications(owner_id, created_at desc) where read_at is null;

create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger projects_updated before update on public.projects for each row execute function public.set_updated_at();
create trigger project_settings_updated before update on public.project_settings for each row execute function public.set_updated_at();
create trigger ideas_updated before update on public.ideas for each row execute function public.set_updated_at();
create trigger scripts_updated before update on public.scripts for each row execute function public.set_updated_at();
create trigger script_claims_updated before update on public.script_claims for each row execute function public.set_updated_at();
create trigger voice_profiles_updated before update on public.voice_profiles for each row execute function public.set_updated_at();
create trigger voiceovers_updated before update on public.voiceovers for each row execute function public.set_updated_at();
create trigger media_assets_updated before update on public.media_assets for each row execute function public.set_updated_at();
create trigger asset_licenses_updated before update on public.asset_licenses for each row execute function public.set_updated_at();
create trigger timelines_updated before update on public.timelines for each row execute function public.set_updated_at();
create trigger scenes_updated before update on public.scenes for each row execute function public.set_updated_at();
create trigger subtitle_tracks_updated before update on public.subtitle_tracks for each row execute function public.set_updated_at();
create trigger subtitle_cues_updated before update on public.subtitle_cues for each row execute function public.set_updated_at();
create trigger music_tracks_updated before update on public.music_tracks for each row execute function public.set_updated_at();
create trigger render_jobs_updated before update on public.render_jobs for each row execute function public.set_updated_at();
create trigger renders_updated before update on public.renders for each row execute function public.set_updated_at();
create trigger export_packages_updated before update on public.export_packages for each row execute function public.set_updated_at();
create trigger publishing_accounts_updated before update on public.publishing_accounts for each row execute function public.set_updated_at();
create trigger publishing_jobs_updated before update on public.publishing_jobs for each row execute function public.set_updated_at();
create trigger templates_updated before update on public.templates for each row execute function public.set_updated_at();
create trigger analytics_entries_updated before update on public.analytics_entries for each row execute function public.set_updated_at();
create trigger cost_limits_updated before update on public.cost_limits for each row execute function public.set_updated_at();
create trigger notifications_updated before update on public.notifications for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  insert into public.cost_limits (owner_id, daily_limit_usd, monthly_limit_usd, project_limit_usd) values (new.id, 5, 40, 10);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

do $$ begin perform pgmq.create('render_jobs'); exception when duplicate_object then null; end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('user-media', 'user-media', false, 262144000, array['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav']),
  ('voiceovers', 'voiceovers', false, 52428800, array['audio/mpeg','audio/wav']),
  ('renders', 'renders', false, 1073741824, array['video/mp4']),
  ('thumbnails', 'thumbnails', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('exports', 'exports', false, 1073741824, array['application/zip']),
  ('temporary-files', 'temporary-files', false, 1073741824, null)
on conflict (id) do update set public = false;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'profiles','projects','project_settings','ideas','scripts','script_versions','script_claims',
    'voice_profiles','voiceovers','media_assets','asset_licenses','project_assets','scenes',
    'timelines','subtitle_tracks','subtitle_cues','music_tracks','render_jobs','renders',
    'export_packages','publishing_accounts','publishing_jobs','templates','analytics_entries',
    'analytics_events','api_usage','cost_limits','audit_logs','notifications'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end $$;

create policy profiles_owner_select on public.profiles for select using (id = auth.uid());
create policy profiles_owner_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update (role) on public.profiles from authenticated;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'projects','project_settings','ideas','scripts','script_versions','script_claims',
    'voice_profiles','voiceovers','media_assets','asset_licenses','project_assets','scenes',
    'timelines','subtitle_tracks','subtitle_cues','music_tracks','render_jobs','renders',
    'export_packages','publishing_accounts','publishing_jobs','analytics_entries',
    'analytics_events','api_usage','cost_limits','notifications'
  ] loop
    execute format('create policy %I on public.%I for select using (owner_id = auth.uid())', table_name || '_owner_select', table_name);
    execute format('create policy %I on public.%I for insert with check (owner_id = auth.uid())', table_name || '_owner_insert', table_name);
    execute format('create policy %I on public.%I for update using (owner_id = auth.uid()) with check (owner_id = auth.uid())', table_name || '_owner_update', table_name);
    execute format('create policy %I on public.%I for delete using (owner_id = auth.uid())', table_name || '_owner_delete', table_name);
  end loop;
end $$;

create policy templates_read on public.templates for select using (is_system or owner_id = auth.uid());
create policy templates_owner_insert on public.templates for insert with check (owner_id = auth.uid() and not is_system);
create policy templates_owner_update on public.templates for update using (owner_id = auth.uid() and not is_system) with check (owner_id = auth.uid() and not is_system);
create policy templates_owner_delete on public.templates for delete using (owner_id = auth.uid() and not is_system);
create policy audit_owner_select on public.audit_logs for select using (owner_id = auth.uid());

create policy storage_owner_select on storage.objects for select to authenticated using (bucket_id in ('user-media','voiceovers','renders','thumbnails','exports','temporary-files') and (storage.foldername(name))[1] = auth.uid()::text);
create policy storage_owner_insert on storage.objects for insert to authenticated with check (bucket_id in ('user-media','voiceovers','renders','thumbnails','exports','temporary-files') and (storage.foldername(name))[1] = auth.uid()::text);
create policy storage_owner_update on storage.objects for update to authenticated using ((storage.foldername(name))[1] = auth.uid()::text) with check ((storage.foldername(name))[1] = auth.uid()::text);
create policy storage_owner_delete on storage.objects for delete to authenticated using ((storage.foldername(name))[1] = auth.uid()::text);

insert into public.templates (name, slug, description, is_system, settings) values
  ('Пять неизвестных фактов','five-facts','Пять коротких проверяемых фактов',true,'{"format":"интересные факты","duration":60}'),
  ('Кто сильнее?','who-is-stronger','Сравнение без категоричных неподтверждённых выводов',true,'{"format":"кто сильнее","duration":60}'),
  ('История персонажа за 60 секунд','character-story','Краткая дуга персонажа',true,'{"format":"история персонажа","duration":60}'),
  ('Почему этот момент важен?','why-moment-matters','Разбор значения эпизода',true,'{"format":"объяснение","duration":45}'),
  ('Топ-5 персонажей','top-five','Редактируемый рейтинг',true,'{"format":"топ","duration":60}'),
  ('Теория фанатов','fan-theory','Теория с явной маркировкой предположений',true,'{"format":"теория","duration":60}'),
  ('Аниме, которое стоит посмотреть','worth-watching','Честная рекомендация',true,'{"format":"рекомендация","duration":45}'),
  ('Объяснение концовки без спойлеров','ending-no-spoilers','Тематическое объяснение без развязки',true,'{"format":"объяснение концовки","spoilers":"без спойлеров"}'),
  ('Объяснение концовки со спойлерами','ending-spoilers','Полный разбор с предупреждением',true,'{"format":"объяснение концовки","spoilers":"полные спойлеры"}'),
  ('Новость аниме-индустрии','industry-news','Новость только с проверяемыми источниками',true,'{"format":"новость","duration":45}'),
  ('Самый недооценённый персонаж','underrated-character','Аргументированный разбор',true,'{"format":"разбор персонажа","duration":60}'),
  ('Ошибка, которую все пропустили','missed-detail','Проверяемая деталь без ложного кликбейта',true,'{"format":"объяснение","duration":45}'),
  ('Скрытая деталь','hidden-detail','Короткий разбор детали',true,'{"format":"интересные факты","duration":30}'),
  ('Три причины посмотреть это аниме','three-reasons','Рекомендация из трёх пунктов',true,'{"format":"рекомендация","duration":45}'),
  ('Краткий обзор сезона','season-review','Оригинальный обзор сезона',true,'{"format":"краткий обзор","duration":60}');

commit;
