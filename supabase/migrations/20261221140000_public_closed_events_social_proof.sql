begin;

drop policy if exists events_public_read_social_proof on public.events;
create policy events_public_read_social_proof
  on public.events
  for select
  to anon, authenticated
  using (status in ('OPEN', 'CLOSED'));

commit;
