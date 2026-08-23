-- =========================================================
-- ADMIN SCHEDULE REGISTRATION DETAIL + MONTHLY WORKLOAD
--
-- New read-only RPCs only. Existing schedule generation and
-- assignment migrations are intentionally left untouched.
--
-- Monthly workload rule used by the Admin UI:
--   weekday = 1
--   Saturday = 1.5
--   Sunday = 2
-- A work day is counted once per employee even if the employee
-- has more than one assignment on the same calendar date.
-- =========================================================

create or replace function public.get_schedule_registration_overview(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if not exists (
    select 1
    from public.scheduling_periods sp
    where sp.id = p_period_id
  ) then
    raise exception 'Scheduling period not found';
  end if;

  select s.id
  into v_schedule_id
  from public.schedules s
  where s.period_id = p_period_id
  limit 1;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'gender', p.gender,
        'submitted_at', a.submitted_at,
        'registered_shifts', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'shift_id', sh.id,
                'shift_date', sh.shift_date,
                'name', sh.name,
                'start_time', sh.start_time,
                'end_time', sh.end_time,
                'assigned', exists (
                  select 1
                  from public.schedule_assignments sa
                  where v_schedule_id is not null
                    and sa.schedule_id = v_schedule_id
                    and sa.shift_id = sh.id
                    and sa.user_id = p.id
                )
              )
              order by sh.shift_date, sh.start_time, lower(sh.name), sh.id
            )
            from public.availability_shifts avs
            join public.shifts sh
              on sh.id = avs.shift_id
            where avs.availability_id = a.id
          ),
          '[]'::jsonb
        )
      )
      order by lower(coalesce(nullif(trim(p.full_name), ''), p.email)), p.id
    ),
    '[]'::jsonb
  )
  into v_result
  from public.availabilities a
  join public.profiles p
    on p.id = a.user_id
  where a.period_id = p_period_id
    and p.role = 'USER'::public.app_role;

  return v_result;
end;
$$;

revoke execute
on function public.get_schedule_registration_overview(uuid)
from public, anon;

grant execute
on function public.get_schedule_registration_overview(uuid)
to authenticated;


create or replace function public.get_monthly_workload_summary(
  p_reference_date date,
  p_period_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month_start date;
  v_month_end date;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if p_reference_date is null then
    raise exception 'Reference date is required';
  end if;

  if p_period_id is not null and not exists (
    select 1
    from public.scheduling_periods sp
    where sp.id = p_period_id
  ) then
    raise exception 'Scheduling period not found';
  end if;

  v_month_start := date_trunc('month', p_reference_date)::date;
  v_month_end := (v_month_start + interval '1 month')::date;

  with work_days as (
    select distinct
      sa.user_id,
      sh.shift_date,
      s.status
    from public.schedule_assignments sa
    join public.schedules s
      on s.id = sa.schedule_id
    join public.shifts sh
      on sh.id = sa.shift_id
    where sh.shift_date >= v_month_start
      and sh.shift_date < v_month_end
      and (
        s.status = 'PUBLISHED'::public.schedule_status
        or (p_period_id is not null and s.period_id = p_period_id)
      )
  ),
  aggregated as (
    select
      p.id,
      p.full_name,
      p.email,
      p.gender,
      count(distinct wd.shift_date) filter (
        where extract(dow from wd.shift_date) = 0
      )::integer as sunday_days,
      count(distinct wd.shift_date) filter (
        where extract(dow from wd.shift_date) = 6
      )::integer as saturday_days,
      count(distinct wd.shift_date) filter (
        where extract(dow from wd.shift_date) between 1 and 5
      )::integer as weekday_days,
      count(distinct wd.shift_date) filter (
        where extract(dow from wd.shift_date) = 0
          and wd.status = 'PUBLISHED'::public.schedule_status
          and wd.shift_date < current_date
      )::integer as completed_sunday_days,
      count(distinct wd.shift_date) filter (
        where extract(dow from wd.shift_date) = 6
          and wd.status = 'PUBLISHED'::public.schedule_status
          and wd.shift_date < current_date
      )::integer as completed_saturday_days
    from public.profiles p
    left join work_days wd
      on wd.user_id = p.id
    where p.role = 'USER'::public.app_role
      and p.status = 'ACTIVE'::public.user_status
    group by p.id, p.full_name, p.email, p.gender
  ),
  registrations as (
    select
      a.user_id,
      count(*) filter (
        where extract(dow from sh.shift_date) = 0
      )::integer as registered_sunday_shifts,
      count(*) filter (
        where extract(dow from sh.shift_date) = 6
      )::integer as registered_saturday_shifts
    from public.availabilities a
    join public.availability_shifts avs
      on avs.availability_id = a.id
    join public.shifts sh
      on sh.id = avs.shift_id
    where p_period_id is not null
      and a.period_id = p_period_id
    group by a.user_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ag.id,
        'full_name', ag.full_name,
        'email', ag.email,
        'gender', ag.gender,
        'sunday_days', ag.sunday_days,
        'saturday_days', ag.saturday_days,
        'weekday_days', ag.weekday_days,
        'completed_sunday_days', ag.completed_sunday_days,
        'completed_saturday_days', ag.completed_saturday_days,
        'weighted_score', round(
          (
            ag.sunday_days * 2.0
            + ag.saturday_days * 1.5
            + ag.weekday_days * 1.0
          )::numeric,
          1
        ),
        'sunday_target_met', ag.sunday_days >= 1,
        'registered_sunday_shifts', coalesce(r.registered_sunday_shifts, 0),
        'registered_saturday_shifts', coalesce(r.registered_saturday_shifts, 0)
      )
      order by
        case when ag.sunday_days >= 1 then 1 else 0 end,
        (
          ag.sunday_days * 2.0
          + ag.saturday_days * 1.5
          + ag.weekday_days * 1.0
        ),
        lower(coalesce(nullif(trim(ag.full_name), ''), ag.email)),
        ag.id
    ),
    '[]'::jsonb
  )
  into v_result
  from aggregated ag
  left join registrations r
    on r.user_id = ag.id;

  return v_result;
end;
$$;

revoke execute
on function public.get_monthly_workload_summary(date, uuid)
from public, anon;

grant execute
on function public.get_monthly_workload_summary(date, uuid)
to authenticated;

notify pgrst, 'reload schema';
