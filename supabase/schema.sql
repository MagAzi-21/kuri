create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  org_name text not null default '',
  telegram_id bigint,
  role text not null default 'ORGANIZER'
    check (role in ('SUPER_ADMIN', 'ORGANIZER', 'DOOR_STAFF')),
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
  event_date timestamptz,
  campaign_type text default 'event'
    check (campaign_type in ('event', 'recruitment', 'hackathon', 'workshop', 'custom')),
  application_deadline timestamptz,
  capacity integer,
  location text,
  city text,
  category text,
  banner_url text,
  custom_sections jsonb not null default '[]'::jsonb,
  enabled_modules jsonb not null default '{}'::jsonb,
  pass_mode text not null default 'qr_entry'
    check (pass_mode in ('qr_entry', 'digital_badge', 'status_only')),
  cta_label text not null default 'Apply Now',
  applicant_count integer not null default 0 check (applicant_count >= 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events
  add column if not exists event_date timestamptz,
  add column if not exists campaign_type text default 'event',
  add column if not exists application_deadline timestamptz,
  add column if not exists capacity integer,
  add column if not exists location text,
  add column if not exists city text,
  add column if not exists category text,
  add column if not exists banner_url text,
  add column if not exists custom_sections jsonb not null default '[]'::jsonb,
  add column if not exists enabled_modules jsonb not null default '{}'::jsonb,
  add column if not exists pass_mode text not null default 'qr_entry',
  add column if not exists cta_label text not null default 'Apply Now';

alter table public.events
  alter column event_date drop not null,
  alter column campaign_type drop not null,
  alter column application_deadline drop not null,
  alter column capacity drop not null,
  alter column location drop not null,
  alter column city drop not null,
  alter column category drop not null,
  alter column banner_url drop not null;

alter table public.events
  drop constraint if exists events_campaign_type_check,
  drop constraint if exists events_pass_mode_check,
  add constraint events_campaign_type_check
    check (campaign_type in ('event', 'recruitment', 'hackathon', 'workshop', 'custom')),
  add constraint events_pass_mode_check
    check (pass_mode in ('qr_entry', 'digital_badge', 'status_only'));

update public.events
set capacity = (payload ->> 'capacity')::integer
where capacity is null
  and payload ->> 'capacity' ~ '^[0-9]+$';

update public.events
set enabled_modules = payload -> 'enabledModules'
where enabled_modules = '{}'::jsonb
  and jsonb_typeof(payload -> 'enabledModules') = 'object'
  and payload -> 'enabledModules' <> '{}'::jsonb;

create table if not exists public.applications (
  pass_id text primary key,
  pass_code text,
  tg_id bigint not null,
  event_id text not null,
  organizer_id text not null,
  status text not null
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN')),
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.application_submission_keys (
  event_id text not null,
  tg_id bigint not null,
  primary key (event_id, tg_id)
);

create table if not exists public.application_duplicate_archive (
  pass_id text primary key,
  pass_code text,
  tg_id bigint not null,
  event_id text not null,
  organizer_id text not null,
  status text not null,
  checked_in boolean not null,
  checked_in_at timestamptz,
  payload jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  archived_at timestamptz not null default now(),
  archive_reason text not null default 'duplicate_submission'
);

insert into public.application_submission_keys (event_id, tg_id)
select distinct event_id, tg_id
from public.applications
where true
on conflict (event_id, tg_id) do nothing;

alter table public.applications
  add column if not exists pass_code text,
  alter column pass_code drop not null;

alter table public.applications
  drop constraint if exists applications_status_check,
  drop constraint if exists applications_pass_state_check,
  drop constraint if exists applications_pass_code_format_check;

update public.applications
set status = case
      when status = 'REJECTED' then 'REJECTED'
      else 'PENDING'
    end,
    pass_code = null,
    checked_in = false,
    checked_in_at = null
where status not in ('PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN')
   or (status in ('PENDING', 'REJECTED') and pass_code is not null)
   or (status in ('PENDING', 'REJECTED') and checked_in)
   or (status in ('APPROVED', 'CHECKED_IN') and (
     pass_code is null or pass_code !~ '^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$'
   ))
   or (status = 'APPROVED' and checked_in)
   or (status = 'CHECKED_IN' and not checked_in);

alter table public.applications
  add constraint applications_status_check
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN')),
  add constraint applications_pass_state_check
    check (
      (status in ('PENDING', 'REJECTED') and pass_code is null and not checked_in)
      or (
        status = 'APPROVED'
        and not checked_in
        and (pass_code is null or pass_code ~ '^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$')
      )
      or (status = 'CHECKED_IN' and pass_code is not null and checked_in)
    ),
  add constraint applications_pass_code_format_check
    check (pass_code is null or pass_code ~ '^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$');

create unique index if not exists applications_pass_code_unique_idx
  on public.applications (pass_code)
  where pass_code is not null;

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

create or replace function public.is_door_staff()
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
      and p.role = 'DOOR_STAFF'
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
    and role in ('ORGANIZER', 'DOOR_STAFF');

  if not found then
    raise exception 'Staff account not found'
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
    raise exception 'Only a Super Admin may remove staff accounts'
      using errcode = '42501';
  end if;

  delete from public.profiles
  where id = target_profile_id
    and role in ('ORGANIZER', 'DOOR_STAFF');

  if not found then
    raise exception 'Staff account not found'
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

create or replace function public.require_qr_entry_for_checkin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'CHECKED_IN'
     and old.status is distinct from new.status
     and not exists (
       select 1
       from public.events
       where id = new.event_id
         and pass_mode = 'qr_entry'
     ) then
    raise exception 'Only QR entry campaigns can check in an application'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_application_pass_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_pass_mode text;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'PENDING'
       or new.pass_code is not null
       or new.checked_in
       or new.checked_in_at is not null then
      raise exception 'New applications must be pending and have no pass code'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if old.status = 'CHECKED_IN' then
    if new.status is distinct from old.status
       or new.pass_code is distinct from old.pass_code then
      raise exception 'Checked-in applications cannot be changed'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.status not in ('PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN') then
    raise exception 'Invalid application status'
      using errcode = '23514';
  end if;

  if new.status = 'CHECKED_IN' then
    if old.status <> 'APPROVED'
       or new.pass_code is distinct from old.pass_code
       or not new.checked_in then
      raise exception 'Only approved applications can be checked in'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.status = 'APPROVED' then
    select coalesce(pass_mode, 'qr_entry')
      into event_pass_mode
      from public.events
      where id = new.event_id;
    if not found then
      raise exception 'Applications must reference an existing event'
        using errcode = '23503';
    end if;
    if event_pass_mode = 'status_only' then
      if new.pass_code is not null then
        raise exception 'Status-only approvals cannot have a pass code'
          using errcode = '23514';
      end if;
    elsif new.pass_code is null
       or new.pass_code !~ '^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$' then
      raise exception 'Approving an application requires a valid pass code'
        using errcode = '23514';
    end if;
    if new.checked_in then
      raise exception 'Approved applications cannot be marked checked in directly'
        using errcode = '23514';
    end if;
  else
    if new.pass_code is not null
       or new.checked_in
       or new.checked_in_at is not null then
      raise exception 'Pending and rejected applications cannot have a pass code'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.claim_application_submission_key()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    if new.event_id is distinct from old.event_id
       or new.tg_id is distinct from old.tg_id then
      raise exception 'Application event and Telegram user cannot be changed'
        using errcode = '23514';
    end if;
    return new;
  end if;

  insert into public.application_submission_keys (event_id, tg_id)
  values (new.event_id, new.tg_id)
  on conflict (event_id, tg_id) do nothing;

  if not found then
    raise exception 'An application already exists for this event and Telegram user'
      using errcode = '23505',
        constraint = 'applications_event_tg_id_unique';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_event_capacity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_capacity integer;
  current_applicants integer;
  capacity_enabled boolean;
begin
  select
    capacity,
    applicant_count,
    case
      when enabled_modules ? 'capacity' then enabled_modules ->> 'capacity' = 'true'
      else capacity is not null
    end
  into event_capacity, current_applicants, capacity_enabled
  from public.events
  where id = new.event_id
  for update;

  if not found then
    raise exception 'Applications must reference an existing event'
      using errcode = '23503';
  end if;

  if capacity_enabled and event_capacity is not null
     and current_applicants >= event_capacity then
    raise exception 'This event has reached its application capacity'
      using errcode = '23514',
        constraint = 'applications_event_capacity_check';
  end if;

  return new;
end;
$$;
revoke all on function public.enforce_event_capacity()
  from public, anon, authenticated;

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

drop trigger if exists applications_enforce_pass_approval on public.applications;
create trigger applications_enforce_pass_approval
  before insert or update on public.applications
  for each row execute procedure public.enforce_application_pass_approval();

drop trigger if exists applications_claim_submission_key on public.applications;
create trigger applications_claim_submission_key
  before insert or update on public.applications
  for each row execute procedure public.claim_application_submission_key();

create or replace function public.release_application_submission_key()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.application_submission_keys
  where event_id = old.event_id
    and tg_id = old.tg_id;
  return old;
end;
$$;

drop trigger if exists applications_release_submission_key on public.applications;
create trigger applications_release_submission_key
  after delete on public.applications
  for each row execute procedure public.release_application_submission_key();

drop trigger if exists applications_enforce_event_capacity on public.applications;
create trigger applications_enforce_event_capacity
  before insert on public.applications
  for each row execute procedure public.enforce_event_capacity();

drop trigger if exists applications_require_qr_entry_for_checkin on public.applications;
create trigger applications_require_qr_entry_for_checkin
  before update of status on public.applications
  for each row execute procedure public.require_qr_entry_for_checkin();

drop trigger if exists applicant_profiles_set_updated_at on public.applicant_profiles;
create trigger applicant_profiles_set_updated_at
  before update on public.applicant_profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists applications_update_applicant_count on public.applications;
create trigger applications_update_applicant_count
  after insert or update or delete on public.applications
  for each row execute procedure public.update_applicant_count();

-- Archive repeated submissions before removing them from the active application list.
with ranked_applications as (
  select
    pass_id,
    pass_code,
    tg_id,
    event_id,
    organizer_id,
    status,
    checked_in,
    checked_in_at,
    payload,
    created_at,
    updated_at,
    row_number() over (
      partition by event_id, tg_id
      order by
        case status
          when 'CHECKED_IN' then 1
          when 'APPROVED' then 2
          when 'PENDING' then 3
          when 'REJECTED' then 4
          else 5
        end,
        created_at asc,
        pass_id asc
    ) as application_rank
  from public.applications
),
archived_duplicates as (
  insert into public.application_duplicate_archive (
    pass_id,
    pass_code,
    tg_id,
    event_id,
    organizer_id,
    status,
    checked_in,
    checked_in_at,
    payload,
    created_at,
    updated_at
  )
  select
    pass_id,
    pass_code,
    tg_id,
    event_id,
    organizer_id,
    status,
    checked_in,
    checked_in_at,
    payload,
    created_at,
    updated_at
  from ranked_applications
  where application_rank > 1
  on conflict (pass_id) do nothing
  returning pass_id
),
deleted_duplicates as (
  delete from public.applications as application
  using archived_duplicates as archived
  where application.pass_id = archived.pass_id
  returning application.pass_id
)
select count(*) as archived_duplicate_applications
from deleted_duplicates;

update public.events as event
set applicant_count = (
  select count(*)::integer
  from public.applications as application
  where application.event_id = event.id
    and application.status <> 'REJECTED'
);

drop trigger if exists events_guard_featured on public.events;
create trigger events_guard_featured
  before insert or update on public.events
  for each row execute procedure public.guard_event_featured();

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.applications enable row level security;
alter table public.application_submission_keys enable row level security;
alter table public.application_duplicate_archive enable row level security;
alter table public.applicant_profiles enable row level security;

revoke all on public.profiles, public.events, public.applications, public.applicant_profiles
  from public, anon, authenticated;
revoke all on public.application_submission_keys
  from public, anon, authenticated;
revoke all on public.application_duplicate_archive
  from public, anon, authenticated, service_role;
revoke all on function public.claim_application_submission_key()
  from public, anon, authenticated;
revoke all on function public.require_qr_entry_for_checkin()
  from public, anon, authenticated;
revoke all on function public.release_application_submission_key()
  from public, anon, authenticated;
grant execute on function public.claim_application_submission_key()
  to service_role;

grant select on public.profiles to authenticated;
grant update (full_name, org_name, telegram_id) on public.profiles to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, update (status, pass_code, checked_in, checked_in_at), delete on public.applications to authenticated;
grant select on public.events to anon;
grant all on public.profiles, public.events, public.applications, public.applicant_profiles
  to service_role;

revoke all on function public.is_super_admin() from public, anon, authenticated;
revoke all on function public.is_approved_staff() from public, anon, authenticated;
revoke all on function public.is_door_staff() from public, anon, authenticated;
revoke all on function public.set_organizer_status(uuid, text) from public, anon, authenticated;
revoke all on function public.remove_organizer(uuid) from public, anon, authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_approved_staff() to authenticated;
grant execute on function public.is_door_staff() to authenticated;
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

drop policy if exists applications_delete_super_admin on public.applications;
create policy applications_delete_super_admin
  on public.applications for delete to authenticated
  using (public.is_super_admin());

drop policy if exists applications_read_door_staff on public.applications;
create policy applications_read_door_staff
  on public.applications for select to authenticated
  using (
    public.is_door_staff()
    and status in ('APPROVED', 'CHECKED_IN')
  );

drop policy if exists applications_update_door_staff on public.applications;
create policy applications_update_door_staff
  on public.applications for update to authenticated
  using (
    public.is_door_staff()
    and status = 'APPROVED'
  )
  with check (
    public.is_door_staff()
    and status = 'CHECKED_IN'
    and checked_in = true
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
