-- =========================================================
-- AUDIT LOGS
-- =========================================================

create table public.audit_logs (
  id uuid primary key
    default gen_random_uuid(),

  actor_id uuid
    references public.profiles(id)
    on delete set null,

  actor_email text,

  action text not null,

  entity_type text not null,

  entity_id uuid,

  old_data jsonb,

  new_data jsonb,

  metadata jsonb
    not null
    default '{}'::jsonb,

  created_at timestamptz
    not null
    default now()
);

create index audit_logs_actor_id_idx
on public.audit_logs(actor_id);

create index audit_logs_entity_idx
on public.audit_logs(entity_type, entity_id);

create index audit_logs_created_at_idx
on public.audit_logs(created_at desc);


-- =========================================================
-- RLS
-- =========================================================

alter table public.audit_logs
enable row level security;


-- Chỉ Admin được xem log.
create policy "audit_logs_admin_select"
on public.audit_logs
for select
to authenticated
using (
  (select public.is_admin())
);


grant select
on public.audit_logs
to authenticated;


-- Không grant INSERT/UPDATE/DELETE cho authenticated.
-- Audit log chỉ được tạo bởi database trigger.


-- =========================================================
-- PRIVATE SCHEMA FOR TRIGGER FUNCTIONS
-- =========================================================

create schema if not exists private;

revoke all
on schema private
from public;

revoke all
on schema private
from anon;

revoke all
on schema private
from authenticated;


-- =========================================================
-- PERIOD AUDIT TRIGGER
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
  v_entity_id uuid;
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
    v_entity_id := NEW.id;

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
      OLD.status is distinct from NEW.status
    then
      v_action := 'CHANGE_PERIOD_STATUS';
    else
      v_action := 'UPDATE_PERIOD';
    end if;

    v_entity_id := NEW.id;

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

    v_action := 'DELETE_PERIOD';
    v_entity_id := OLD.id;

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
      OLD.id,
      to_jsonb(OLD),
      null
    );

    return OLD;
  end if;

  return null;
end;
$$;


create trigger scheduling_period_audit_trigger
after insert or update or delete
on public.scheduling_periods
for each row
execute function private.audit_scheduling_period();


-- =========================================================
-- SAFE DELETE PERIOD
-- =========================================================

create or replace function public.delete_scheduling_period_safe(
  p_period_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.scheduling_period_status;
begin

  -- Must be authenticated.
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  -- Must be ADMIN.
  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select p.status
  into v_status
  from public.scheduling_periods p
  where p.id = p_period_id;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  -- Chỉ kỳ OPEN mới được xóa.
  if v_status <> 'OPEN' then
    raise exception
      'Only OPEN scheduling periods can be deleted';
  end if;

  -- Không xóa nếu kỳ đã có ca.
  if exists (
    select 1
    from public.shifts s
    where s.period_id = p_period_id
  ) then
    raise exception
      'Cannot delete period because shifts already exist';
  end if;

  -- Không xóa nếu user đã đăng ký.
  if exists (
    select 1
    from public.availabilities a
    where a.period_id = p_period_id
  ) then
    raise exception
      'Cannot delete period because availability data already exists';
  end if;

  -- Không xóa nếu đã có schedule.
  if exists (
    select 1
    from public.schedules s
    where s.period_id = p_period_id
  ) then
    raise exception
      'Cannot delete period because schedule data already exists';
  end if;

  delete
  from public.scheduling_periods
  where id = p_period_id;

end;
$$;


revoke execute
on function public.delete_scheduling_period_safe(uuid)
from public;

revoke execute
on function public.delete_scheduling_period_safe(uuid)
from anon;

grant execute
on function public.delete_scheduling_period_safe(uuid)
to authenticated;