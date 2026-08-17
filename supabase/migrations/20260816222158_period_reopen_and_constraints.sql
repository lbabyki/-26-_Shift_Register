-- =========================================================
-- PERIOD UNIQUE WEEK
-- Không tạo 2 kỳ có cùng start/end
-- =========================================================

-- alter table public.scheduling_periods
-- add constraint scheduling_period_unique_range
-- unique (start_date, end_date);


-- =========================================================
-- REOPEN REGISTRATION
-- =========================================================

create or replace function public.reopen_scheduling_period(
  p_period_id uuid,
  p_registration_deadline timestamptz
)
returns public.scheduling_periods
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
begin

  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select *
  into v_period
  from public.scheduling_periods
  where id = p_period_id;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  if v_period.status <> 'REGISTRATION_CLOSED' then
    raise exception
      'Only REGISTRATION_CLOSED period can be reopened';
  end if;

  if p_registration_deadline <= now() then
    raise exception
      'Registration deadline must be in the future';
  end if;

  update public.scheduling_periods
  set
    status = 'OPEN',
    registration_deadline = p_registration_deadline
  where id = p_period_id
  returning *
  into v_period;

  return v_period;

end;
$$;


revoke execute
on function public.reopen_scheduling_period(uuid, timestamptz)
from public;

revoke execute
on function public.reopen_scheduling_period(uuid, timestamptz)
from anon;

grant execute
on function public.reopen_scheduling_period(uuid, timestamptz)
to authenticated;


-- =========================================================
-- UPDATE AUDIT TRIGGER
-- =========================================================

create or replace function private.audit_scheduling_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_actor_email text;
  v_action text;
begin

  v_actor_id := auth.uid();

  if v_actor_id is not null then
    select p.email
    into v_actor_email
    from public.profiles p
    where p.id = v_actor_id;
  end if;

  if TG_OP = 'INSERT' then

    v_action := 'CREATE_PERIOD';

    insert into public.audit_logs (
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      v_actor_id,
      v_actor_email,
      v_action,
      'SCHEDULING_PERIOD',
      NEW.id,
      null,
      to_jsonb(NEW)
    );

    return NEW;

  elsif TG_OP = 'UPDATE' then

    if
      OLD.status = 'OPEN'
      and NEW.status = 'REGISTRATION_CLOSED'
    then
      v_action := 'CLOSE_PERIOD_REGISTRATION';

    elsif
      OLD.status = 'REGISTRATION_CLOSED'
      and NEW.status = 'OPEN'
    then
      v_action := 'REOPEN_PERIOD_REGISTRATION';

    elsif OLD.status is distinct from NEW.status then
      v_action := 'CHANGE_PERIOD_STATUS';

    else
      v_action := 'UPDATE_PERIOD';
    end if;

    insert into public.audit_logs (
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      v_actor_id,
      v_actor_email,
      v_action,
      'SCHEDULING_PERIOD',
      NEW.id,
      to_jsonb(OLD),
      to_jsonb(NEW)
    );

    return NEW;

  elsif TG_OP = 'DELETE' then

    insert into public.audit_logs (
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data
    )
    values (
      v_actor_id,
      v_actor_email,
      'DELETE_PERIOD',
      'SCHEDULING_PERIOD',
      OLD.id,
      to_jsonb(OLD),
      null
    );

    return OLD;
  end if;

  return null;
end;
$$;