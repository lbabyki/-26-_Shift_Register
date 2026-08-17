-- =========================================================
-- FIX MANUAL CLOSE: KEEP REGISTRATION CLOSED IF GENERATION FAILS
-- =========================================================
-- Business rule:
--   1. Admin closes an OPEN period.
--   2. Registration must remain closed even if schedule generation fails.
--   3. Generation failure is audited so Admin can retry from /admin/schedules.
-- =========================================================

create or replace function public.close_registration_and_generate_schedule_safe(
  p_period_id uuid
)
returns public.scheduling_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
  v_generation_error text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = p_period_id
  for update;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  if v_period.status <> 'OPEN'::public.scheduling_period_status then
    raise exception 'Only OPEN period can be closed';
  end if;

  update public.scheduling_periods
  set status = 'REGISTRATION_CLOSED'::public.scheduling_period_status
  where id = p_period_id;

  begin
    perform private.generate_schedule_core(p_period_id);

    insert into public.audit_logs (
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      metadata
    )
    select
      auth.uid(),
      actor.email,
      'MANUAL_CLOSE_AND_GENERATE_SCHEDULE',
      'SCHEDULING_PERIOD',
      p_period_id,
      jsonb_build_object(
        'trigger',
        'ADMIN_MANUAL_CLOSE'
      )
    from public.profiles actor
    where actor.id = auth.uid();

  exception when others then
    v_generation_error := sqlerrm;

    insert into public.audit_logs (
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      metadata
    )
    select
      auth.uid(),
      actor.email,
      'MANUAL_SCHEDULE_GENERATION_FAILED',
      'SCHEDULING_PERIOD',
      p_period_id,
      jsonb_build_object(
        'trigger',
        'ADMIN_MANUAL_CLOSE',
        'error',
        v_generation_error
      )
    from public.profiles actor
    where actor.id = auth.uid();
  end;

  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = p_period_id;

  return v_period;
end;
$$;

revoke execute
on function public.close_registration_and_generate_schedule_safe(uuid)
from public, anon;

grant execute
on function public.close_registration_and_generate_schedule_safe(uuid)
to authenticated;

notify pgrst, 'reload schema';