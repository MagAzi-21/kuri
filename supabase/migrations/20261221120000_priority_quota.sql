begin;

alter table public.events
  add column if not exists priority_config jsonb not null default '{}'::jsonb;

create table if not exists public.event_priority_members (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.events(id) on delete cascade,
  identifier_type text not null check (identifier_type in ('email', 'phone', 'handle', 'custom')),
  identifier_normalized text not null,
  display_label text,
  created_at timestamptz not null default now(),
  constraint event_priority_members_unique unique (event_id, identifier_type, identifier_normalized)
);

create index if not exists idx_event_priority_members_lookup
  on public.event_priority_members (event_id, identifier_type, identifier_normalized);

alter table public.event_priority_members enable row level security;

grant select, insert, update, delete on public.event_priority_members to authenticated;

drop policy if exists event_priority_members_organizer_all on public.event_priority_members;
create policy event_priority_members_organizer_all
  on public.event_priority_members
  for all
  to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1
      from public.events e
      where e.id = event_id
        and e.organizer_id = auth.uid()::text
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1
      from public.events e
      where e.id = event_id
        and e.organizer_id = auth.uid()::text
    )
  );

create or replace function public.normalize_priority_phone(raw_value text)
returns text
language plpgsql
immutable
as $$
declare
  digits text;
begin
  digits := regexp_replace(coalesce(raw_value, ''), '\D', '', 'g');
  if digits = '' then
    return '';
  end if;
  if length(digits) >= 12 and left(digits, 3) = '251' then
    digits := substr(digits, 4);
  elsif length(digits) = 10 and left(digits, 1) = '0' then
    digits := substr(digits, 2);
  end if;
  return digits;
end;
$$;

create or replace function public.reconcile_event_priority_matches(target_event_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  ev_record record;
  p_label text;
  p_enabled boolean;
  email_qid text;
  custom_qid text;
  app_row record;
  cand_phone text;
  cand_handle text;
  cand_email text;
  cand_custom text;
  matched_type text;
  matched_count integer := 0;
  total_count integer := 0;
begin
  select id, organizer_id, priority_config, payload
    into ev_record
    from public.events
    where id = target_event_id;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  if not (public.is_super_admin() or ev_record.organizer_id = auth.uid()::text) then
    raise exception 'Not authorized to manage priority members for this event' using errcode = '42501';
  end if;

  p_enabled := coalesce((ev_record.priority_config ->> 'enabled')::boolean, false);
  p_label := nullif(trim(coalesce(ev_record.priority_config ->> 'label', '')), '');
  if p_label is null then
    p_label := 'Priority';
  end if;
  email_qid := nullif(trim(coalesce(ev_record.priority_config ->> 'emailQuestionId', '')), '');
  custom_qid := nullif(trim(coalesce(ev_record.priority_config ->> 'customQuestionId', '')), '');

  for app_row in
    select pass_id, payload
    from public.applications
    where event_id = target_event_id
  loop
    total_count := total_count + 1;
    matched_type := null;

    if p_enabled then
      cand_phone := public.normalize_priority_phone(app_row.payload ->> 'phone');
      cand_handle := lower(regexp_replace(trim(coalesce(app_row.payload ->> 'handle', '')), '^@+', ''));

      cand_email := '';
      if email_qid is not null then
        cand_email := lower(trim(coalesce(app_row.payload -> 'answers' ->> email_qid, '')));
      end if;
      if cand_email = '' then
        select lower(trim(val))
          into cand_email
          from jsonb_each_text(coalesce(app_row.payload -> 'answers', '{}'::jsonb)) as kv(k, val)
          where val ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
          limit 1;
      end if;

      cand_custom := '';
      if custom_qid is not null then
        cand_custom := lower(trim(coalesce(app_row.payload -> 'answers' ->> custom_qid, '')));
      end if;

      if cand_email <> '' and exists (
        select 1 from public.event_priority_members m
        where m.event_id = target_event_id
          and m.identifier_type = 'email'
          and m.identifier_normalized = cand_email
      ) then
        matched_type := 'email';
      elsif cand_phone <> '' and exists (
        select 1 from public.event_priority_members m
        where m.event_id = target_event_id
          and m.identifier_type = 'phone'
          and m.identifier_normalized = cand_phone
      ) then
        matched_type := 'phone';
      elsif cand_handle <> '' and exists (
        select 1 from public.event_priority_members m
        where m.event_id = target_event_id
          and m.identifier_type = 'handle'
          and m.identifier_normalized = cand_handle
      ) then
        matched_type := 'handle';
      elsif cand_custom <> '' and exists (
        select 1 from public.event_priority_members m
        where m.event_id = target_event_id
          and m.identifier_type = 'custom'
          and m.identifier_normalized = cand_custom
      ) then
        matched_type := 'custom';
      end if;
    end if;

    if matched_type is not null then
      matched_count := matched_count + 1;
      update public.applications
      set payload = jsonb_set(
        jsonb_set(
          jsonb_set(coalesce(payload, '{}'::jsonb), '{priorityMatched}', 'true'::jsonb, true),
          '{priorityLabel}',
          to_jsonb(p_label),
          true
        ),
        '{priorityMatchedBy}',
        to_jsonb(matched_type),
        true
      )
      where pass_id = app_row.pass_id;
    else
      update public.applications
      set payload = (coalesce(payload, '{}'::jsonb) - 'priorityMatchedBy')
        || jsonb_build_object('priorityMatched', false, 'priorityLabel', null)
      where pass_id = app_row.pass_id;
    end if;
  end loop;

  return jsonb_build_object(
    'total_count', total_count,
    'matched_count', matched_count
  );
end;
$$;

revoke all on function public.reconcile_event_priority_matches(text) from public, anon, authenticated;
grant execute on function public.reconcile_event_priority_matches(text) to authenticated;

create or replace function public.replace_event_priority_members(
  target_event_id text,
  entries jsonb,
  append_mode boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  ev_record record;
  entry jsonb;
  id_type text;
  id_norm text;
  disp text;
  inserted_count integer := 0;
  total_members integer := 0;
  reconcile_result jsonb;
begin
  select id, organizer_id, priority_config
    into ev_record
    from public.events
    where id = target_event_id;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  if not (public.is_super_admin() or ev_record.organizer_id = auth.uid()::text) then
    raise exception 'Not authorized to manage priority members for this event' using errcode = '42501';
  end if;

  if not coalesce(append_mode, false) then
    delete from public.event_priority_members
    where event_id = target_event_id;
  end if;

  if jsonb_typeof(entries) = 'array' then
    for entry in select * from jsonb_array_elements(entries)
    loop
      id_type := lower(trim(coalesce(entry ->> 'identifierType', '')));
      id_norm := trim(coalesce(entry ->> 'identifier', ''));
      disp := nullif(trim(coalesce(entry ->> 'displayLabel', '')), '');

      if id_type = 'phone' then
        id_norm := public.normalize_priority_phone(id_norm);
      elsif id_type = 'handle' then
        id_norm := lower(regexp_replace(id_norm, '^@+', ''));
      else
        id_norm := lower(id_norm);
      end if;

      if id_type in ('email', 'phone', 'handle', 'custom') and id_norm <> '' then
        insert into public.event_priority_members (
          event_id, identifier_type, identifier_normalized, display_label
        )
        values (
          target_event_id, id_type, id_norm, disp
        )
        on conflict (event_id, identifier_type, identifier_normalized) do nothing;
        if found then
          inserted_count := inserted_count + 1;
        end if;
      end if;
    end loop;
  end if;

  select count(*)::integer
    into total_members
    from public.event_priority_members
    where event_id = target_event_id;

  update public.events
  set priority_config = coalesce(priority_config, '{}'::jsonb)
    || jsonb_build_object('memberCount', total_members)
  where id = target_event_id;

  reconcile_result := public.reconcile_event_priority_matches(target_event_id);

  return jsonb_build_object(
    'inserted_count', inserted_count,
    'member_count', total_members,
    'reconcile', reconcile_result
  );
end;
$$;

revoke all on function public.replace_event_priority_members(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.replace_event_priority_members(text, jsonb, boolean) to authenticated;

commit;
