-- DTT Match: Initial Schema
-- Run this in the Supabase SQL Editor to bootstrap the project.

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================================
-- CLINICS
-- ============================================================
create table public.clinics (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  code        text not null unique,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_clinics_code on public.clinics(code);

-- ============================================================
-- PROFILES
-- ============================================================
create table public.profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  clinic_id   uuid references public.clinics(id) on delete set null,
  name        text not null,
  role        text not null check (role in ('patient', 'therapist', 'parent')),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_profiles_user on public.profiles(user_id);
create index idx_profiles_clinic on public.profiles(clinic_id);

-- ============================================================
-- DATASETS
-- ============================================================
create table public.datasets (
  id          uuid primary key default uuid_generate_v4(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  clinic_id   uuid references public.clinics(id) on delete set null,
  name        text not null,
  is_builtin  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_datasets_owner on public.datasets(owner_id);

-- ============================================================
-- CARDS
-- ============================================================
create table public.cards (
  id          uuid primary key default uuid_generate_v4(),
  dataset_id  uuid not null references public.datasets(id) on delete cascade,
  label       text not null,
  image_path  text,
  emoji       text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create index idx_cards_dataset on public.cards(dataset_id);

-- ============================================================
-- GAME SESSIONS
-- ============================================================
create table public.game_sessions (
  id                  uuid primary key default uuid_generate_v4(),
  profile_id          uuid not null references public.profiles(id) on delete cascade,
  dataset_id          uuid references public.datasets(id) on delete set null,
  game_mode           text not null default 'standard' check (game_mode in ('standard', 'infinite')),
  num_pairs           int not null,
  messy               boolean not null default false,
  fade_percentage     int not null default 50,
  started_at          timestamptz not null default now(),
  ended_at            timestamptz,
  total_correct       int not null default 0,
  total_incorrect     int not null default 0,
  correct_first_try   int not null default 0,
  longest_streak      int not null default 0,
  effective_deck_size int not null default 0
);

create index idx_sessions_profile on public.game_sessions(profile_id);
create index idx_sessions_started on public.game_sessions(started_at);

-- ============================================================
-- SESSION EVENTS
-- ============================================================
create table public.session_events (
  id              uuid primary key default uuid_generate_v4(),
  session_id      uuid not null references public.game_sessions(id) on delete cascade,
  event_type      text not null check (event_type in ('correct', 'incorrect', 'fade', 'skip')),
  card_id         uuid references public.cards(id) on delete set null,
  response_time_ms int,
  streak_count    int not null default 0,
  timestamp_ms    bigint not null,
  created_at      timestamptz not null default now()
);

create index idx_events_session on public.session_events(session_id);

-- ============================================================
-- PROFILE SETTINGS
-- ============================================================
create table public.profile_settings (
  id              uuid primary key default uuid_generate_v4(),
  profile_id      uuid not null references public.profiles(id) on delete cascade,
  key             text not null,
  value           jsonb not null default '{}',
  locked_by_clinic boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (profile_id, key)
);

create index idx_settings_profile on public.profile_settings(profile_id);

-- ============================================================
-- CLINIC SETTING PRESETS
-- ============================================================
create table public.clinic_setting_presets (
  id          uuid primary key default uuid_generate_v4(),
  clinic_id   uuid not null references public.clinics(id) on delete cascade,
  name        text not null,
  settings    jsonb not null default '{}',
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_presets_clinic on public.clinic_setting_presets(clinic_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table public.clinics enable row level security;
alter table public.profiles enable row level security;
alter table public.datasets enable row level security;
alter table public.cards enable row level security;
alter table public.game_sessions enable row level security;
alter table public.session_events enable row level security;
alter table public.profile_settings enable row level security;
alter table public.clinic_setting_presets enable row level security;

-- Profiles: users see their own profiles
create policy "Users manage own profiles"
  on public.profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Profiles: therapists can view patients in their clinic
create policy "Therapists view clinic profiles"
  on public.profiles for select
  using (
    clinic_id in (
      select p.clinic_id from public.profiles p
      where p.user_id = auth.uid() and p.role = 'therapist'
    )
  );

-- Clinics: owners manage, members read
create policy "Clinic owners manage"
  on public.clinics for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Clinic members read"
  on public.clinics for select
  using (
    id in (select clinic_id from public.profiles where user_id = auth.uid())
  );

-- Datasets: owners manage, clinic members read clinic datasets
create policy "Dataset owners manage"
  on public.datasets for all
  using (
    owner_id in (select id from public.profiles where user_id = auth.uid())
  )
  with check (
    owner_id in (select id from public.profiles where user_id = auth.uid())
  );

create policy "Clinic members read datasets"
  on public.datasets for select
  using (
    clinic_id in (select clinic_id from public.profiles where user_id = auth.uid())
  );

-- Cards: accessible if parent dataset is accessible
create policy "Cards follow dataset access"
  on public.cards for all
  using (
    dataset_id in (
      select id from public.datasets
      where owner_id in (select id from public.profiles where user_id = auth.uid())
      or clinic_id in (select clinic_id from public.profiles where user_id = auth.uid())
    )
  )
  with check (
    dataset_id in (
      select id from public.datasets
      where owner_id in (select id from public.profiles where user_id = auth.uid())
    )
  );

-- Game sessions: profile owners manage, therapists in same clinic can read
create policy "Session owners manage"
  on public.game_sessions for all
  using (
    profile_id in (select id from public.profiles where user_id = auth.uid())
  )
  with check (
    profile_id in (select id from public.profiles where user_id = auth.uid())
  );

create policy "Therapists view clinic sessions"
  on public.game_sessions for select
  using (
    profile_id in (
      select id from public.profiles
      where clinic_id in (
        select p.clinic_id from public.profiles p
        where p.user_id = auth.uid() and p.role = 'therapist'
      )
    )
  );

-- Session events follow session access
create policy "Event owners manage"
  on public.session_events for all
  using (
    session_id in (
      select id from public.game_sessions
      where profile_id in (select id from public.profiles where user_id = auth.uid())
    )
  )
  with check (
    session_id in (
      select id from public.game_sessions
      where profile_id in (select id from public.profiles where user_id = auth.uid())
    )
  );

create policy "Therapists view clinic events"
  on public.session_events for select
  using (
    session_id in (
      select id from public.game_sessions
      where profile_id in (
        select id from public.profiles
        where clinic_id in (
          select p.clinic_id from public.profiles p
          where p.user_id = auth.uid() and p.role = 'therapist'
        )
      )
    )
  );

-- Profile settings: profile owners manage
create policy "Settings owners manage"
  on public.profile_settings for all
  using (
    profile_id in (select id from public.profiles where user_id = auth.uid())
  )
  with check (
    profile_id in (select id from public.profiles where user_id = auth.uid())
  );

-- Clinic presets: clinic owners manage, members read
create policy "Preset owners manage"
  on public.clinic_setting_presets for all
  using (
    clinic_id in (select id from public.clinics where owner_id = auth.uid())
  )
  with check (
    clinic_id in (select id from public.clinics where owner_id = auth.uid())
  );

create policy "Clinic members read presets"
  on public.clinic_setting_presets for select
  using (
    clinic_id in (select clinic_id from public.profiles where user_id = auth.uid())
  );

-- ============================================================
-- AUTO-UPDATE updated_at TRIGGER
-- ============================================================
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger set_updated_at before update on public.clinics
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.profiles
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.datasets
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.profile_settings
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.clinic_setting_presets
  for each row execute function public.handle_updated_at();

-- ============================================================
-- STORAGE BUCKET for card images
-- ============================================================
insert into storage.buckets (id, name, public)
values ('card-images', 'card-images', true)
on conflict (id) do nothing;

create policy "Authenticated users upload card images"
  on storage.objects for insert
  with check (bucket_id = 'card-images' and auth.role() = 'authenticated');

create policy "Anyone can view card images"
  on storage.objects for select
  using (bucket_id = 'card-images');

create policy "Users delete own card images"
  on storage.objects for delete
  using (bucket_id = 'card-images' and auth.uid()::text = (storage.foldername(name))[1]);
