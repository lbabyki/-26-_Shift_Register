-- =========================================================
-- BULK MANUAL SHIFT CREATION
-- Admin creates one shift definition across multiple dates
-- of the same scheduling period in one atomic transaction.
-- =========================================================

create or replace function public.create_shifts_bulk_safe(
  p_period_id uuid,
  p_shift_dates date[],
  p_name text,
  p_start_time time,
  p_end_time time,
  p_required_workers integer,
  p_min_male integer,
  p_min_female integer
)
returns setof public.shifts
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
  v_dates date[];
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
  where p.id = p_period_id;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  if v_period.status <> 'OPEN' then
    raise exception 'Only OPEN scheduling periods can receive new shifts';
  end if;

  select array_agg(distinct d order by d)
  into v_dates
  from unnest(coalesce(p_shift_dates, '{}'::date[])) as d;

  if coalesce(cardinality(v_dates), 0) = 0 then
    raise exception 'At least one shift date is required';
  end if;

  if trim(coalesce(p_name, '')) = '' then
    raise exception 'Shift name is required';
  end if;

  if p_start_time >= p_end_time then
    raise exception 'Shift start time must be before end time';
  end if;

  if p_required_workers < 2 then
    raise exception 'Shift requires at least two workers';
  end if;

  if p_min_male < 1 or p_min_female < 1 then
    raise exception 'Shift requires at least one male and one female';
  end if;

  if p_min_male + p_min_female > p_required_workers then
    raise exception 'Gender requirements exceed required workers';
  end if;

  if exists (
    select 1
    from unnest(v_dates) as d
    where d < v_period.start_date
       or d > v_period.end_date
  ) then
    raise exception 'One or more shift dates are outside the scheduling period';
  end if;

  -- Do not silently skip duplicates. The whole request must either
  -- succeed or fail so Admin knows exactly what happened.
  if exists (
    select 1
    from public.shifts s
    join unnest(v_dates) as d
      on d = s.shift_date
    where s.period_id = p_period_id
      and s.start_time = p_start_time
      and s.end_time = p_end_time
  ) then
    raise exception 'One or more shifts already exist for selected dates and time';
  end if;

  return query
  insert into public.shifts (
    period_id,
    shift_date,
    name,
    start_time,
    end_time,
    required_workers,
    min_male,
    min_female,
    creation_source,
    automation_config_id
  )
  select
    p_period_id,
    d,
    trim(p_name),
    p_start_time,
    p_end_time,
    p_required_workers,
    p_min_male,
    p_min_female,
    'MANUAL',
    null
  from unnest(v_dates) as d
  order by d
  returning *;
end;
$$;

revoke execute
on function public.create_shifts_bulk_safe(
  uuid,
  date[],
  text,
  time,
  time,
  integer,
  integer,
  integer
)
from public;

revoke execute
on function public.create_shifts_bulk_safe(
  uuid,
  date[],
  text,
  time,
  time,
  integer,
  integer,
  integer
)
from anon;

grant execute
on function public.create_shifts_bulk_safe(
  uuid,
  date[],
  text,
  time,
  time,
  integer,
  integer,
  integer
)
to authenticated;
