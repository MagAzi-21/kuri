create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  org_name text not null default '',
  telegram_id bigint,
  role text not null default 'ORGANIZER'
    check (role in ('SUPER_ADMIN', 'ORGANIZER')),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'SUSPENDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id text primary key,
  status text not null default 'OPEN'
    check (status in ('OPEN', 'CLOSED')),
  featured boolean not null default false,
  organizer_id text not null,
  date_iso text,
  applicant_count integer not null default 0 check (applicant_count >= 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.applications (
  pass_id text primary key,
  tg_id bigint not null,
  event_id text not null,
  organizer_id text not null,
  status text not null
    check (status in ('UNDER REVIEW', 'CONFIRMED', 'REJECTED')),
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.applicant_profiles (
  tg_id bigint primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists events_status_featured_date_idx
  on public.events (status, featured desc, date_iso);
create index if not exists events_organizer_id_idx
  on public.events (organizer_id);
create index if not exists applications_event_status_idx
  on public.applications (event_id, status);
create index if not exists applications_organizer_status_idx
  on public.applications (organizer_id, status);
create index if not exists applications_tg_created_idx
  on public.applications (tg_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  new_telegram_id bigint;
begin
  if coalesce(new.raw_user_meta_data ->> 'telegram_id', '') ~ '^[0-9]{1,18}$' then
    new_telegram_id := (new.raw_user_meta_data ->> 'telegram_id')::bigint;
  end if;

  insert into public.profiles (id, email, full_name, org_name, telegram_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'org_name', ''),
    new_telegram_id
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        org_name = excluded.org_name,
        telegram_id = excluded.telegram_id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'SUPER_ADMIN'
      and p.status = 'APPROVED'
  );
$$;

create or replace function public.is_approved_staff()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('SUPER_ADMIN', 'ORGANIZER')
      and p.status = 'APPROVED'
  );
$$;

create or replace function public.set_organizer_status(
  target_profile_id uuid,
  new_status text
)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only a Super Admin may update organizer status'
      using errcode = '42501';
  end if;

  if new_status not in ('PENDING', 'APPROVED', 'SUSPENDED') then
    raise exception 'Invalid organizer status'
      using errcode = '22023';
  end if;

  update public.profiles
  set status = new_status
  where id = target_profile_id
    and role = 'ORGANIZER';

  if not found then
    raise exception 'Organizer account not found'
      using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.remove_organizer(target_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only a Super Admin may remove organizers'
      using errcode = '42501';
  end if;

  delete from public.profiles
  where id = target_profile_id
    and role = 'ORGANIZER';

  if not found then
    raise exception 'Organizer account not found'
      using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.update_applicant_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.status <> 'REJECTED' then
    update public.events
    set applicant_count = applicant_count + 1
    where id = new.event_id;
  elsif tg_op = 'DELETE' and old.status <> 'REJECTED' then
    update public.events
    set applicant_count = greatest(0, applicant_count - 1)
    where id = old.event_id;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    update public.events
    set applicant_count = greatest(
      0,
      applicant_count
        + case
            when old.status = 'REJECTED' and new.status <> 'REJECTED' then 1
            when old.status <> 'REJECTED' and new.status = 'REJECTED' then -1
            else 0
          end
    )
    where id = new.event_id;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.guard_event_featured()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.featured and not public.is_super_admin() then
    raise exception 'Only a Super Admin may feature events'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.featured is distinct from old.featured and not public.is_super_admin() then
      raise exception 'Only a Super Admin may change featured status'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
  before update on public.events
  for each row execute procedure public.set_updated_at();

drop trigger if exists applications_set_updated_at on public.applications;
create trigger applications_set_updated_at
  before update on public.applications
  for each row execute procedure public.set_updated_at();

drop trigger if exists applicant_profiles_set_updated_at on public.applicant_profiles;
create trigger applicant_profiles_set_updated_at
  before update on public.applicant_profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists applications_update_applicant_count on public.applications;
create trigger applications_update_applicant_count
  after insert or update or delete on public.applications
  for each row execute procedure public.update_applicant_count();

drop trigger if exists events_guard_featured on public.events;
create trigger events_guard_featured
  before insert or update on public.events
  for each row execute procedure public.guard_event_featured();

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.applications enable row level security;
alter table public.applicant_profiles enable row level security;

revoke all on public.profiles, public.events, public.applications, public.applicant_profiles
  from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, org_name, telegram_id) on public.profiles to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, update (status, checked_in, checked_in_at) on public.applications to authenticated;
grant select on public.events to anon;
grant all on public.profiles, public.events, public.applications, public.applicant_profiles
  to service_role;

revoke all on function public.is_super_admin() from public, anon, authenticated;
revoke all on function public.is_approved_staff() from public, anon, authenticated;
revoke all on function public.set_organizer_status(uuid, text) from public, anon, authenticated;
revoke all on function public.remove_organizer(uuid) from public, anon, authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_approved_staff() to authenticated;
grant execute on function public.set_organizer_status(uuid, text) to authenticated;
grant execute on function public.remove_organizer(uuid) to authenticated;

drop policy if exists profiles_read_self_or_super_admin on public.profiles;
create policy profiles_read_self_or_super_admin
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists events_read_open on public.events;
create policy events_read_open
  on public.events for select to anon, authenticated
  using (status = 'OPEN');

drop policy if exists events_read_staff_scope on public.events;
create policy events_read_staff_scope
  on public.events for select to authenticated
  using (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

drop policy if exists events_insert_staff_scope on public.events;
create policy events_insert_staff_scope
  on public.events for insert to authenticated
  with check (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

drop policy if exists events_update_staff_scope on public.events;
create policy events_update_staff_scope
  on public.events for update to authenticated
  using (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  )
  with check (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

drop policy if exists events_delete_staff_scope on public.events;
create policy events_delete_staff_scope
  on public.events for delete to authenticated
  using (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

drop policy if exists applications_read_staff_scope on public.applications;
create policy applications_read_staff_scope
  on public.applications for select to authenticated
  using (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

drop policy if exists applications_insert_super_admin on public.applications;
create policy applications_insert_super_admin
  on public.applications for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists applications_update_staff_scope on public.applications;
create policy applications_update_staff_scope
  on public.applications for update to authenticated
  using (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  )
  with check (
    public.is_approved_staff()
    and (public.is_super_admin() or organizer_id = auth.uid()::text)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-posters',
  'event-posters',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists event_posters_public_read on storage.objects;
create policy event_posters_public_read
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'event-posters');

drop policy if exists event_posters_staff_insert on storage.objects;
create policy event_posters_staff_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-posters'
    and public.is_approved_staff()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists event_posters_staff_delete on storage.objects;
create policy event_posters_staff_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-posters'
    and public.is_approved_staff()
    and (
      public.is_super_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- After the first organizer registers and confirms their email, promote that account:
-- update public.profiles
-- set role = 'SUPER_ADMIN', status = 'APPROVED'
-- where email = lower('your-admin-email@example.com');
