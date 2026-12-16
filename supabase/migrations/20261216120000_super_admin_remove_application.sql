begin;

grant delete on public.applications to authenticated;

drop policy if exists applications_delete_super_admin on public.applications;
create policy applications_delete_super_admin
  on public.applications for delete to authenticated
  using (public.is_super_admin());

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

revoke all on function public.release_application_submission_key()
  from public, anon, authenticated;

drop trigger if exists applications_release_submission_key on public.applications;
create trigger applications_release_submission_key
  after delete on public.applications
  for each row execute procedure public.release_application_submission_key();

commit;
