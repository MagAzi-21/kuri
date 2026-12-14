begin;

alter table public.events
  add column if not exists event_date timestamptz,
  add column if not exists campaign_type text not null default 'event',
  add column if not exists application_deadline timestamptz,
  add column if not exists pass_mode text not null default 'qr_entry',
  add column if not exists cta_label text not null default 'Apply Now';

alter table public.events
  drop constraint if exists events_campaign_type_check,
  drop constraint if exists events_pass_mode_check,
  add constraint events_campaign_type_check
    check (campaign_type in ('event', 'recruitment', 'hackathon', 'workshop', 'custom')),
  add constraint events_pass_mode_check
    check (pass_mode in ('qr_entry', 'digital_badge', 'status_only'));

alter table public.applications
  alter column pass_code drop not null;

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

revoke all on function public.require_qr_entry_for_checkin()
  from public, anon, authenticated;

drop trigger if exists applications_require_qr_entry_for_checkin on public.applications;
create trigger applications_require_qr_entry_for_checkin
  before update of status on public.applications
  for each row execute procedure public.require_qr_entry_for_checkin();

commit;
