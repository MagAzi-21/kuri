begin;

alter table public.events
  add column if not exists capacity integer,
  add column if not exists location text,
  add column if not exists city text,
  add column if not exists category text,
  add column if not exists banner_url text,
  add column if not exists custom_sections jsonb not null default '[]'::jsonb,
  add column if not exists enabled_modules jsonb not null default '{}'::jsonb;

alter table public.events
  alter column event_date drop not null,
  alter column campaign_type drop not null,
  alter column application_deadline drop not null,
  alter column capacity drop not null,
  alter column location drop not null,
  alter column city drop not null,
  alter column category drop not null,
  alter column banner_url drop not null;

update public.events
set capacity = (payload ->> 'capacity')::integer
where capacity is null
  and payload ->> 'capacity' ~ '^[0-9]+$';

update public.events
set enabled_modules = payload -> 'enabledModules'
where enabled_modules = '{}'::jsonb
  and jsonb_typeof(payload -> 'enabledModules') = 'object'
  and payload -> 'enabledModules' <> '{}'::jsonb;

drop trigger if exists applications_enforce_pass_approval on public.applications;
alter table public.applications
  drop constraint if exists applications_pass_state_check,
  alter column pass_code drop not null;

update public.events event
set applicant_count = (
  select count(*)::integer
  from public.applications application
  where application.event_id = event.id
    and application.status <> 'REJECTED'
);

update public.applications application
set pass_code = null
from public.events event
where application.event_id = event.id
  and event.pass_mode = 'status_only'
  and application.status = 'APPROVED';

alter table public.applications
  add constraint applications_pass_state_check
    check (
      (status in ('PENDING', 'REJECTED') and pass_code is null and not checked_in)
      or (
        status = 'APPROVED'
        and not checked_in
        and (pass_code is null or pass_code ~ '^KURI-[A-Z0-9]{4}-[A-Z0-9]{4}$')
      )
      or (status = 'CHECKED_IN' and pass_code is not null and checked_in)
    );

create or replace function public.enforce_application_pass_approval()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  event_pass_mode text;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'PENDING' or new.pass_code is not null then
      raise exception 'New applications must be pending and have no pass code'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if old.status = 'PENDING' then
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
    elsif new.status = 'REJECTED' then
      if new.pass_code is not null then
        raise exception 'Rejected applications cannot have a pass code'
          using errcode = '23514';
      end if;
    elsif new.status <> 'PENDING' or new.pass_code is distinct from old.pass_code then
      raise exception 'Pending applications must be explicitly approved or rejected'
        using errcode = '23514';
    end if;
  elsif old.status = 'APPROVED' then
    if new.status not in ('APPROVED', 'CHECKED_IN')
       or new.pass_code is distinct from old.pass_code then
      raise exception 'Approved pass codes cannot be changed or revoked'
        using errcode = '23514';
    end if;
  elsif new.status is distinct from old.status
     or new.pass_code is distinct from old.pass_code then
    raise exception 'Rejected and checked-in applications cannot be changed'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger applications_enforce_pass_approval
  before insert or update on public.applications
  for each row execute procedure public.enforce_application_pass_approval();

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

drop trigger if exists applications_enforce_event_capacity on public.applications;
create trigger applications_enforce_event_capacity
  before insert on public.applications
  for each row execute procedure public.enforce_event_capacity();

commit;
