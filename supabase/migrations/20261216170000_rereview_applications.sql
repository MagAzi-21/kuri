begin;

create or replace function public.enforce_application_pass_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_pass_mode text;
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
    select pass_mode
    into target_pass_mode
    from public.events
    where id = new.event_id;

    if target_pass_mode is null then
      raise exception 'Applications must reference an existing event'
        using errcode = '23503';
    end if;

    if target_pass_mode = 'status_only' then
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

commit;
