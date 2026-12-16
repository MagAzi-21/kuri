begin;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
    check (role in ('SUPER_ADMIN', 'ORGANIZER', 'DOOR_STAFF'));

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

revoke all on function public.is_door_staff() from public, anon, authenticated;
grant execute on function public.is_door_staff() to authenticated;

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
    raise exception 'Only a Super Admin may update staff status'
      using errcode = '42501';
  end if;

  if new_status not in ('PENDING', 'APPROVED', 'SUSPENDED') then
    raise exception 'Invalid staff status'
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

commit;
