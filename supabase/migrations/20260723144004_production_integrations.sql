-- Provider request idempotency and structured analysis metadata.
alter table public.ideas
  add column if not exists generation_key text;

create index if not exists ideas_project_generation_idx
  on public.ideas (project_id, generation_key)
  where generation_key is not null;

alter table public.scripts
  add column if not exists idempotency_key text,
  add column if not exists repeated_phrases text[] not null default '{}'::text[],
  add column if not exists long_sentences text[] not null default '{}'::text[],
  add column if not exists words_per_minute numeric(7,2);

alter table public.scripts
  drop constraint if exists scripts_words_per_minute_check;

alter table public.scripts
  add constraint scripts_words_per_minute_check
  check (words_per_minute is null or words_per_minute between 60 and 300);

create unique index if not exists scripts_owner_idempotency_idx
  on public.scripts (owner_id, idempotency_key)
  where idempotency_key is not null;

alter table public.script_versions
  add column if not exists idempotency_key text;

create unique index if not exists script_versions_owner_idempotency_idx
  on public.script_versions (owner_id, idempotency_key)
  where idempotency_key is not null;

alter table public.script_claims
  add column if not exists project_id uuid references public.projects(id) on delete cascade,
  add column if not exists script_generation_key text;

create index if not exists script_claims_project_generation_idx
  on public.script_claims (project_id, script_generation_key)
  where project_id is not null and script_generation_key is not null;

alter table public.voiceovers
  add column if not exists provider_request_id text,
  add column if not exists character_count integer;

alter table public.voiceovers
  drop constraint if exists voiceovers_character_count_check;

alter table public.voiceovers
  add constraint voiceovers_character_count_check
  check (character_count is null or character_count >= 0);

create table if not exists public.publication_metadata (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null,
  idempotency_key text not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);

create index if not exists publication_metadata_project_created_idx
  on public.publication_metadata (project_id, created_at desc);

drop trigger if exists publication_metadata_updated on public.publication_metadata;
create trigger publication_metadata_updated
  before update on public.publication_metadata
  for each row execute function public.set_updated_at();

alter table public.publication_metadata enable row level security;

drop policy if exists publication_metadata_owner_select on public.publication_metadata;
create policy publication_metadata_owner_select
  on public.publication_metadata
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists publication_metadata_owner_insert on public.publication_metadata;
create policy publication_metadata_owner_insert
  on public.publication_metadata
  for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1
      from public.projects
      where projects.id = publication_metadata.project_id
        and projects.owner_id = (select auth.uid())
    )
  );

drop policy if exists publication_metadata_owner_update on public.publication_metadata;
create policy publication_metadata_owner_update
  on public.publication_metadata
  for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists publication_metadata_owner_delete on public.publication_metadata;
create policy publication_metadata_owner_delete
  on public.publication_metadata
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));

revoke all on table public.publication_metadata from anon;
grant select, insert, update, delete on table public.publication_metadata to authenticated;
grant all on table public.publication_metadata to service_role;
