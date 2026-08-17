-- =========================================================
-- FLEXIBLE STAFFING + SAME-TIME BRANCH SHIFTS + PUBLISHED EDIT
-- + SMARTER SCHEDULER + AUTOMATION HEALTH
-- =========================================================
-- This migration intentionally does not edit previously applied migrations.
-- It overrides old constraints/functions with the current business rules.
-- =========================================================

-- =========================================================
-- 1. SHIFT TARGETS ARE FLEXIBLE
-- =========================================================

alter table public.shifts
  drop constraint if exists shifts_minimum_gender_requirement;

alter table public.shifts
  drop constraint if exists shifts_valid_gender_requirement;

alter table public.shifts
  add constraint shifts_valid_gender_requirement
  check (
    required_workers >= 1
    and min_male >= 0
    and min_female >= 0
    and min_male + min_female <= required_workers
  );

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_configs_required_workers_check;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_configs_min_male_check;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_configs_min_female_check;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_gender_requirement;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_required_workers_positive;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_min_male_nonnegative;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_min_female_nonnegative;

alter table public.shift_automation_configs
  drop constraint if exists shift_automation_gender_target_valid;

alter table public.shift_automation_configs
  add constraint shift_automation_required_workers_positive
  check (required_workers >= 1);

alter table public.shift_automation_configs
  add constraint shift_automation_min_male_nonnegative
  check (min_male >= 0);

alter table public.shift_automation_configs
  add constraint shift_automation_min_female_nonnegative
  check (min_female >= 0);

alter table public.shift_automation_configs
  add constraint shift_automation_gender_target_valid
  check (min_male + min_female <= required_workers);

-- =========================================================
-- 2. ALLOW MULTIPLE BRANCH/SHIFT NAMES AT THE SAME DATE/TIME
-- Example: "Chiều CN1" and "Chiều CN2" can coexist.
-- =========================================================

drop index if exists public.shifts_unique_period_date_time_idx;

drop index if exists public.shifts_unique_period_date_time_name_idx;

create unique index shifts_unique_period_date_time_name_idx
on public.shifts (
  period_id,
  shift_date,
  start_time,
  end_time,
  lower(btrim(name))
);

-- =========================================================
-- 3. FLEXIBLE SAFE UPDATE
-- =========================================================

create or replace function public.update_shift_safe(
  p_shift_id uuid,
  p_shift_date date,
  p_name text,
  p_start_time time,
  p_end_time time,
  p_required_workers integer,
  p_min_male integer,
  p_min_female integer
)
returns public.shifts
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_period public.scheduling_periods;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select *
  into v_shift
  from public.shifts
  where id = p_shift_id;

  if not found then
    raise exception 'Shift not found';
  end if;

  select *
  into v_period
  from public.scheduling_periods
  where id = v_shift.period_id;

  if v_period.status not in (
    'OPEN'::public.scheduling_period_status,
    'REGISTRATION_CLOSED'::public.scheduling_period_status
  ) then
    raise exception 'Shift cannot be updated after scheduling has started';
  end if;

  if p_shift_date < v_period.start_date
     or p_shift_date > v_period.end_date then
    raise exception 'Shift date must be inside scheduling period';
  end if;

  if trim(coalesce(p_name, '')) = '' then
    raise exception 'Shift name is required';
  end if;

  if p_start_time >= p_end_time then
    raise exception 'Shift start time must be before end time';
  end if;

  if p_required_workers < 1 then
    raise exception 'Shift requires at least one target worker';
  end if;

  if p_min_male < 0 or p_min_female < 0 then
    raise exception 'Gender targets cannot be negative';
  end if;

  if p_min_male + p_min_female > p_required_workers then
    raise exception 'Gender targets exceed target workers';
  end if;

  if exists (
    select 1
    from public.availability_shifts a
    where a.shift_id = p_shift_id
  ) then
    raise exception 'Shift cannot be edited because users already registered for it';
  end if;

  update public.shifts
  set
    shift_date = p_shift_date,
    name = trim(p_name),
    start_time = p_start_time,
    end_time = p_end_time,
    required_workers = p_required_workers,
    min_male = p_min_male,
    min_female = p_min_female
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

revoke execute
on function public.update_shift_safe(uuid, date, text, time, time, integer, integer, integer)
from public, anon;

grant execute
on function public.update_shift_safe(uuid, date, text, time, time, integer, integer, integer)
to authenticated;

-- =========================================================
-- 4. FLEXIBLE BULK CREATE
-- Duplicate means same normalized NAME + date + time, not merely same time.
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
  v_name text;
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

  if v_period.status <> 'OPEN'::public.scheduling_period_status then
    raise exception 'Only OPEN scheduling periods can receive new shifts';
  end if;

  select array_agg(distinct d order by d)
  into v_dates
  from unnest(coalesce(p_shift_dates, '{}'::date[])) as d;

  if coalesce(cardinality(v_dates), 0) = 0 then
    raise exception 'At least one shift date is required';
  end if;

  v_name := trim(coalesce(p_name, ''));

  if v_name = '' then
    raise exception 'Shift name is required';
  end if;

  if p_start_time >= p_end_time then
    raise exception 'Shift start time must be before end time';
  end if;

  if p_required_workers < 1 then
    raise exception 'Shift requires at least one target worker';
  end if;

  if p_min_male < 0 or p_min_female < 0 then
    raise exception 'Gender targets cannot be negative';
  end if;

  if p_min_male + p_min_female > p_required_workers then
    raise exception 'Gender targets exceed target workers';
  end if;

  if exists (
    select 1
    from unnest(v_dates) as d
    where d < v_period.start_date
       or d > v_period.end_date
  ) then
    raise exception 'One or more shift dates are outside the scheduling period';
  end if;

  if exists (
    select 1
    from public.shifts s
    join unnest(v_dates) as d
      on d = s.shift_date
    where s.period_id = p_period_id
      and s.start_time = p_start_time
      and s.end_time = p_end_time
      and lower(btrim(s.name)) = lower(btrim(v_name))
  ) then
    raise exception 'One or more identical named shifts already exist for selected dates and time';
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
    v_name,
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
on function public.create_shifts_bulk_safe(uuid, date[], text, time, time, integer, integer, integer)
from public, anon;

grant execute
on function public.create_shifts_bulk_safe(uuid, date[], text, time, time, integer, integer, integer)
to authenticated;

-- =========================================================
-- 5. SMARTER AUTO SCHEDULER
-- Soft targets: required_workers, min_male, min_female.
-- Hard constraints: ACTIVE USER, availability, weekly/day limits, no overlap.
-- Strategy:
--   - scarcer shifts first
--   - fill up to target headcount
--   - prefer a gender only while that target is currently short
--   - balance weekly/day utilization ratios
--   - favor users with fewer available shifts (fewer alternatives)
-- =========================================================

create or replace function private.generate_schedule_core(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
  v_schedule_id uuid;
  v_shift public.shifts;
  v_candidate_id uuid;
  v_assigned integer;
  v_assigned_male integer;
  v_assigned_female integer;
  v_total_assignments integer;
  v_covered_shifts integer;
  v_uncovered_shifts integer;
begin
  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = p_period_id
  for update;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  if v_period.status not in (
    'REGISTRATION_CLOSED'::public.scheduling_period_status,
    'DRAFT'::public.scheduling_period_status
  ) then
    raise exception 'Period must be REGISTRATION_CLOSED or DRAFT to generate schedule';
  end if;

  if not exists (
    select 1
    from public.shifts sh
    where sh.period_id = p_period_id
  ) then
    raise exception 'Scheduling period has no shifts';
  end if;

  if exists (
    select 1
    from public.schedules s
    where s.period_id = p_period_id
      and s.status in (
        'APPROVED'::public.schedule_status,
        'PUBLISHED'::public.schedule_status
      )
  ) then
    raise exception 'Approved or published schedule cannot be regenerated';
  end if;

  update public.scheduling_periods
  set status = 'GENERATING'::public.scheduling_period_status
  where id = p_period_id;

  insert into public.schedules (
    period_id,
    status,
    generated_at,
    approved_by,
    approved_at,
    published_by,
    published_at
  )
  values (
    p_period_id,
    'DRAFT'::public.schedule_status,
    now(),
    null,
    null,
    null,
    null
  )
  on conflict (period_id)
  do update set
    status = 'DRAFT'::public.schedule_status,
    generated_at = excluded.generated_at,
    approved_by = null,
    approved_at = null,
    published_by = null,
    published_at = null
  returning id into v_schedule_id;

  delete from public.schedule_assignments
  where schedule_id = v_schedule_id;

  for v_shift in
    select sh.*
    from public.shifts sh
    where sh.period_id = p_period_id
    order by
      (
        select count(*)
        from public.availability_shifts avs
        join public.availabilities a on a.id = avs.availability_id
        join public.profiles p on p.id = a.user_id
        where avs.shift_id = sh.id
          and a.period_id = p_period_id
          and p.role = 'USER'::public.app_role
          and p.status = 'ACTIVE'::public.user_status
      ) asc,
      sh.required_workers desc,
      sh.shift_date,
      sh.start_time,
      lower(sh.name),
      sh.id
  loop
    loop
      select count(*)::integer
      into v_assigned
      from public.schedule_assignments sa
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = v_shift.id;

      exit when v_assigned >= v_shift.required_workers;

      select count(*)::integer
      into v_assigned_male
      from public.schedule_assignments sa
      join public.profiles p on p.id = sa.user_id
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = v_shift.id
        and p.gender = 'MALE'::public.app_gender;

      select count(*)::integer
      into v_assigned_female
      from public.schedule_assignments sa
      join public.profiles p on p.id = sa.user_id
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = v_shift.id
        and p.gender = 'FEMALE'::public.app_gender;

      v_candidate_id := null;

      select p.id
      into v_candidate_id
      from public.availability_shifts avs
      join public.availabilities a
        on a.id = avs.availability_id
      join public.profiles p
        on p.id = a.user_id
      where avs.shift_id = v_shift.id
        and a.period_id = p_period_id
        and p.role = 'USER'::public.app_role
        and p.status = 'ACTIVE'::public.user_status
        and not exists (
          select 1
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.shift_id = v_shift.id
            and sa.user_id = p.id
        )
        and (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ) < p.max_shifts_per_week
        and (
          select count(*)
          from public.schedule_assignments sa
          join public.shifts ash on ash.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and ash.shift_date = v_shift.shift_date
        ) < p.max_shifts_per_day
        and not exists (
          select 1
          from public.schedule_assignments sa
          join public.shifts ash on ash.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and ash.shift_date = v_shift.shift_date
            and ash.start_time < v_shift.end_time
            and ash.end_time > v_shift.start_time
        )
      order by
        case
          when v_assigned_male < v_shift.min_male
               and p.gender = 'MALE'::public.app_gender then 0
          when v_assigned_female < v_shift.min_female
               and p.gender = 'FEMALE'::public.app_gender then 0
          else 1
        end asc,
        (
          select count(*)::numeric
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ) / greatest(p.max_shifts_per_week, 1) asc,
        (
          select count(*)::numeric
          from public.schedule_assignments sa
          join public.shifts ash on ash.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and ash.shift_date = v_shift.shift_date
        ) / greatest(p.max_shifts_per_day, 1) asc,
        (
          select count(*)
          from public.availability_shifts user_avs
          join public.availabilities user_a
            on user_a.id = user_avs.availability_id
          where user_a.period_id = p_period_id
            and user_a.user_id = p.id
        ) asc,
        coalesce(lower(nullif(trim(p.full_name), '')), lower(p.email)),
        p.id
      limit 1;

      exit when v_candidate_id is null;

      insert into public.schedule_assignments (
        schedule_id,
        shift_id,
        user_id,
        source
      )
      values (
        v_schedule_id,
        v_shift.id,
        v_candidate_id,
        'AUTO'::public.assignment_source
      );
    end loop;
  end loop;

  update public.scheduling_periods
  set status = 'DRAFT'::public.scheduling_period_status
  where id = p_period_id;

  select count(*)::integer
  into v_total_assignments
  from public.schedule_assignments sa
  where sa.schedule_id = v_schedule_id;

  select count(*)::integer
  into v_covered_shifts
  from public.shifts sh
  where sh.period_id = p_period_id
    and (
      select count(*)
      from public.schedule_assignments sa
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = sh.id
    ) >= sh.required_workers
    and (
      select count(*)
      from public.schedule_assignments sa
      join public.profiles p on p.id = sa.user_id
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = sh.id
        and p.gender = 'MALE'::public.app_gender
    ) >= sh.min_male
    and (
      select count(*)
      from public.schedule_assignments sa
      join public.profiles p on p.id = sa.user_id
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = sh.id
        and p.gender = 'FEMALE'::public.app_gender
    ) >= sh.min_female;

  select count(*)::integer
  into v_uncovered_shifts
  from public.shifts sh
  where sh.period_id = p_period_id
    and not (
      (
        select count(*)
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule_id
          and sa.shift_id = sh.id
      ) >= sh.required_workers
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p on p.id = sa.user_id
        where sa.schedule_id = v_schedule_id
          and sa.shift_id = sh.id
          and p.gender = 'MALE'::public.app_gender
      ) >= sh.min_male
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p on p.id = sa.user_id
        where sa.schedule_id = v_schedule_id
          and sa.shift_id = sh.id
          and p.gender = 'FEMALE'::public.app_gender
      ) >= sh.min_female
    );

  return jsonb_build_object(
    'schedule_id', v_schedule_id,
    'period_id', p_period_id,
    'status', 'DRAFT',
    'total_assignments', v_total_assignments,
    'covered_shifts', v_covered_shifts,
    'uncovered_shifts', v_uncovered_shifts
  );
end;
$$;

revoke execute
on function private.generate_schedule_core(uuid)
from public, anon, authenticated;

-- =========================================================
-- 6. MANUAL CLOSE MUST STAY CLOSED EVEN IF GENERATION FAILS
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
      jsonb_build_object('trigger', 'ADMIN_MANUAL_CLOSE')
    from public.profiles actor
    where actor.id = auth.uid();
  exception when others then
    v_generation_error := sqlerrm;

    update public.scheduling_periods
    set status = 'REGISTRATION_CLOSED'::public.scheduling_period_status
    where id = p_period_id;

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
        'trigger', 'ADMIN_MANUAL_CLOSE',
        'error', v_generation_error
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

-- =========================================================
-- 7. CANDIDATE PICKER: DRAFT + PUBLISHED, GENDER IS PREFERENCE
-- =========================================================

create or replace function public.get_schedule_assignment_candidates(
  p_schedule_id uuid,
  p_shift_id uuid,
  p_required_gender public.app_gender default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules;
  v_shift public.shifts;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.id = p_schedule_id;

  if not found then
    raise exception 'Schedule not found';
  end if;

  if v_schedule.status not in (
    'DRAFT'::public.schedule_status,
    'PUBLISHED'::public.schedule_status
  ) then
    raise exception 'Only DRAFT or PUBLISHED schedule can be edited';
  end if;

  select sh.*
  into v_shift
  from public.shifts sh
  where sh.id = p_shift_id
    and sh.period_id = v_schedule.period_id;

  if not found then
    raise exception 'Shift does not belong to schedule period';
  end if;

  with candidate_stats as (
    select
      p.id,
      p.full_name,
      p.email,
      p.gender,
      coalesce(nullif(trim(p.full_name), ''), p.email) as display_name,
      exists (
        select 1
        from public.availability_shifts avs
        join public.availabilities a on a.id = avs.availability_id
        where avs.shift_id = v_shift.id
          and a.period_id = v_schedule.period_id
          and a.user_id = p.id
      ) as registered_for_shift,
      (
        p_required_gender is null
        or p.gender = p_required_gender
      ) as gender_preference_match,
      (
        select count(*)::integer
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
      ) as week_assigned_count,
      p.max_shifts_per_week,
      (
        select count(*)::integer
        from public.schedule_assignments sa
        join public.shifts ash on ash.id = sa.shift_id
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
          and ash.shift_date = v_shift.shift_date
      ) as day_assigned_count,
      p.max_shifts_per_day,
      (
        select count(*)::integer
        from public.availability_shifts avs
        join public.availabilities a on a.id = avs.availability_id
        where a.period_id = v_schedule.period_id
          and a.user_id = p.id
      ) as available_shift_count
    from public.profiles p
    where p.role = 'USER'::public.app_role
      and p.status = 'ACTIVE'::public.user_status
      and not exists (
        select 1
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = v_shift.id
          and sa.user_id = p.id
      )
      and (
        select count(*)
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
      ) < p.max_shifts_per_week
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.shifts ash on ash.id = sa.shift_id
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
          and ash.shift_date = v_shift.shift_date
      ) < p.max_shifts_per_day
      and not exists (
        select 1
        from public.schedule_assignments sa
        join public.shifts ash on ash.id = sa.shift_id
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
          and ash.shift_date = v_shift.shift_date
          and ash.start_time < v_shift.end_time
          and ash.end_time > v_shift.start_time
      )
  ), ranked as (
    select
      cs.*,
      (
        case when cs.registered_for_shift then 1000 else 0 end
        + case when cs.gender_preference_match then 100 else 0 end
        + greatest(0, 100 - round(
            (cs.week_assigned_count::numeric / greatest(cs.max_shifts_per_week, 1)) * 100
          ))::integer
        + greatest(0, 50 - round(
            (cs.day_assigned_count::numeric / greatest(cs.max_shifts_per_day, 1)) * 50
          ))::integer
        + greatest(0, 30 - least(cs.available_shift_count, 30))
      )::integer as priority_score
    from candidate_stats cs
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'full_name', r.full_name,
        'email', r.email,
        'display_name', r.display_name,
        'gender', r.gender,
        'registered_for_shift', r.registered_for_shift,
        'gender_preference_match', r.gender_preference_match,
        'week_assigned_count', r.week_assigned_count,
        'max_shifts_per_week', r.max_shifts_per_week,
        'day_assigned_count', r.day_assigned_count,
        'max_shifts_per_day', r.max_shifts_per_day,
        'available_shift_count', r.available_shift_count,
        'priority_score', r.priority_score
      )
      order by
        r.registered_for_shift desc,
        r.gender_preference_match desc,
        (r.week_assigned_count::numeric / greatest(r.max_shifts_per_week, 1)) asc,
        (r.day_assigned_count::numeric / greatest(r.max_shifts_per_day, 1)) asc,
        r.available_shift_count asc,
        lower(r.display_name),
        r.id
    ),
    '[]'::jsonb
  )
  into v_result
  from ranked r;

  return v_result;
end;
$$;

revoke execute
on function public.get_schedule_assignment_candidates(uuid, uuid, public.app_gender)
from public, anon;

grant execute
on function public.get_schedule_assignment_candidates(uuid, uuid, public.app_gender)
to authenticated;

-- =========================================================
-- 8. ASSIGN USER: DRAFT + PUBLISHED, GENDER IS SOFT TARGET
-- =========================================================

create or replace function public.assign_user_to_shift_safe(
  p_schedule_id uuid,
  p_shift_id uuid,
  p_user_id uuid,
  p_required_gender public.app_gender default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules;
  v_shift public.shifts;
  v_profile public.profiles;
  v_assignment_id uuid;
  v_assigned_total integer;
  v_action text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.id = p_schedule_id
  for update;

  if not found then
    raise exception 'Schedule not found';
  end if;

  if v_schedule.status not in (
    'DRAFT'::public.schedule_status,
    'PUBLISHED'::public.schedule_status
  ) then
    raise exception 'Only DRAFT or PUBLISHED schedule can be edited';
  end if;

  select sh.*
  into v_shift
  from public.shifts sh
  where sh.id = p_shift_id
    and sh.period_id = v_schedule.period_id;

  if not found then
    raise exception 'Shift does not belong to schedule period';
  end if;

  select p.*
  into v_profile
  from public.profiles p
  where p.id = p_user_id
    and p.role = 'USER'::public.app_role
    and p.status = 'ACTIVE'::public.user_status;

  if not found then
    raise exception 'User is not an active employee';
  end if;

  select count(*)::integer
  into v_assigned_total
  from public.schedule_assignments sa
  where sa.schedule_id = v_schedule.id
    and sa.shift_id = v_shift.id;

  if v_assigned_total >= v_shift.required_workers then
    raise exception 'Shift has no empty slot';
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    where sa.schedule_id = v_schedule.id
      and sa.shift_id = v_shift.id
      and sa.user_id = p_user_id
  ) then
    raise exception 'User is already assigned to this shift';
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    where sa.schedule_id = v_schedule.id
      and sa.user_id = p_user_id
  ) >= v_profile.max_shifts_per_week then
    raise exception 'User reached weekly shift limit';
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    join public.shifts ash on ash.id = sa.shift_id
    where sa.schedule_id = v_schedule.id
      and sa.user_id = p_user_id
      and ash.shift_date = v_shift.shift_date
  ) >= v_profile.max_shifts_per_day then
    raise exception 'User reached daily shift limit';
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    join public.shifts ash on ash.id = sa.shift_id
    where sa.schedule_id = v_schedule.id
      and sa.user_id = p_user_id
      and ash.shift_date = v_shift.shift_date
      and ash.start_time < v_shift.end_time
      and ash.end_time > v_shift.start_time
  ) then
    raise exception 'User has an overlapping shift';
  end if;

  insert into public.schedule_assignments (
    schedule_id,
    shift_id,
    user_id,
    source
  )
  values (
    v_schedule.id,
    v_shift.id,
    p_user_id,
    'MANUAL'::public.assignment_source
  )
  returning id into v_assignment_id;

  v_action := case
    when v_schedule.status = 'PUBLISHED'::public.schedule_status
      then 'EDIT_PUBLISHED_SCHEDULE_ASSIGN'
    else 'MANUAL_ASSIGN_SHIFT'
  end;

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
    v_action,
    'SCHEDULE_ASSIGNMENT',
    v_assignment_id,
    jsonb_build_object(
      'schedule_id', v_schedule.id,
      'shift_id', v_shift.id,
      'user_id', p_user_id,
      'preferred_gender', p_required_gender,
      'gender_preference_match', (
        p_required_gender is null
        or v_profile.gender = p_required_gender
      ),
      'registered_for_shift', exists (
        select 1
        from public.availability_shifts avs
        join public.availabilities a on a.id = avs.availability_id
        where avs.shift_id = v_shift.id
          and a.period_id = v_schedule.period_id
          and a.user_id = p_user_id
      )
    )
  from public.profiles actor
  where actor.id = auth.uid();

  return v_assignment_id;
end;
$$;

revoke execute
on function public.assign_user_to_shift_safe(uuid, uuid, uuid, public.app_gender)
from public, anon;

grant execute
on function public.assign_user_to_shift_safe(uuid, uuid, uuid, public.app_gender)
to authenticated;

-- =========================================================
-- 9. REMOVE ASSIGNMENT: DRAFT + PUBLISHED
-- =========================================================

create or replace function public.remove_schedule_assignment_safe(
  p_assignment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignment public.schedule_assignments;
  v_schedule public.schedules;
  v_action text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select sa.*
  into v_assignment
  from public.schedule_assignments sa
  where sa.id = p_assignment_id;

  if not found then
    raise exception 'Assignment not found';
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.id = v_assignment.schedule_id
  for update;

  if v_schedule.status not in (
    'DRAFT'::public.schedule_status,
    'PUBLISHED'::public.schedule_status
  ) then
    raise exception 'Only DRAFT or PUBLISHED schedule can be edited';
  end if;

  delete from public.schedule_assignments
  where id = p_assignment_id;

  v_action := case
    when v_schedule.status = 'PUBLISHED'::public.schedule_status
      then 'EDIT_PUBLISHED_SCHEDULE_REMOVE'
    else 'REMOVE_SCHEDULE_ASSIGNMENT'
  end;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    old_data,
    metadata
  )
  select
    auth.uid(),
    actor.email,
    v_action,
    'SCHEDULE_ASSIGNMENT',
    p_assignment_id,
    to_jsonb(v_assignment),
    jsonb_build_object('schedule_id', v_schedule.id)
  from public.profiles actor
  where actor.id = auth.uid();
end;
$$;

revoke execute
on function public.remove_schedule_assignment_safe(uuid)
from public, anon;

grant execute
on function public.remove_schedule_assignment_safe(uuid)
to authenticated;

-- =========================================================
-- 10. APPROVAL: TARGET SHORTAGE IS WARNING, NOT BLOCKER
-- =========================================================

create or replace function public.approve_schedule_safe(
  p_schedule_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules;
  v_period public.scheduling_periods;
  v_warning_shifts integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.id = p_schedule_id
  for update;

  if not found then
    raise exception 'Schedule not found';
  end if;

  if v_schedule.status <> 'DRAFT'::public.schedule_status then
    raise exception 'Only DRAFT schedule can be approved';
  end if;

  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = v_schedule.period_id
  for update;

  if v_period.status <> 'DRAFT'::public.scheduling_period_status then
    raise exception 'Scheduling period is not in DRAFT status';
  end if;

  select count(*)::integer
  into v_warning_shifts
  from public.shifts sh
  where sh.period_id = v_schedule.period_id
    and not (
      (
        select count(*)
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = sh.id
      ) >= sh.required_workers
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p on p.id = sa.user_id
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = sh.id
          and p.gender = 'MALE'::public.app_gender
      ) >= sh.min_male
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p on p.id = sa.user_id
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = sh.id
          and p.gender = 'FEMALE'::public.app_gender
      ) >= sh.min_female
    );

  update public.schedules
  set
    status = 'APPROVED'::public.schedule_status,
    approved_by = auth.uid(),
    approved_at = now()
  where id = v_schedule.id;

  update public.scheduling_periods
  set status = 'APPROVED'::public.scheduling_period_status
  where id = v_schedule.period_id;

  return jsonb_build_object(
    'schedule_id', v_schedule.id,
    'period_id', v_schedule.period_id,
    'status', 'APPROVED',
    'warning_shifts', v_warning_shifts
  );
end;
$$;

revoke execute
on function public.approve_schedule_safe(uuid)
from public, anon;

grant execute
on function public.approve_schedule_safe(uuid)
to authenticated;

-- =========================================================
-- 11. AUTOMATION HEALTH RPC
-- =========================================================

create or replace function public.get_automation_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_period_config_enabled boolean := false;

  v_period_job_id bigint;
  v_period_job_active boolean := false;
  v_period_job_schedule text;
  v_period_run_status text;
  v_period_run_message text;
  v_period_run_started_at timestamptz;
  v_period_run_ended_at timestamptz;

  v_schedule_job_id bigint;
  v_schedule_job_active boolean := false;
  v_schedule_job_schedule text;
  v_schedule_run_status text;
  v_schedule_run_message text;
  v_schedule_run_started_at timestamptz;
  v_schedule_run_ended_at timestamptz;

  v_shift_trigger_enabled boolean := false;
  v_enabled_shift_configs integer := 0;
  v_total_shift_configs integer := 0;

  v_last_auto_period_at timestamptz;
  v_last_auto_shift_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select coalesce(c.auto_create_enabled, false)
  into v_period_config_enabled
  from public.scheduling_period_config c
  where c.id = 1;

  v_period_config_enabled := coalesce(v_period_config_enabled, false);

  select j.jobid, j.active, j.schedule
  into v_period_job_id, v_period_job_active, v_period_job_schedule
  from cron.job j
  where j.jobname = 'auto-create-scheduling-periods'
  order by j.jobid desc
  limit 1;

  if v_period_job_id is not null then
    select d.status, d.return_message, d.start_time, d.end_time
    into
      v_period_run_status,
      v_period_run_message,
      v_period_run_started_at,
      v_period_run_ended_at
    from cron.job_run_details d
    where d.jobid = v_period_job_id
    order by d.runid desc
    limit 1;
  end if;

  select j.jobid, j.active, j.schedule
  into v_schedule_job_id, v_schedule_job_active, v_schedule_job_schedule
  from cron.job j
  where j.jobname = 'auto-close-and-generate-schedules'
  order by j.jobid desc
  limit 1;

  if v_schedule_job_id is not null then
    select d.status, d.return_message, d.start_time, d.end_time
    into
      v_schedule_run_status,
      v_schedule_run_message,
      v_schedule_run_started_at,
      v_schedule_run_ended_at
    from cron.job_run_details d
    where d.jobid = v_schedule_job_id
    order by d.runid desc
    limit 1;
  end if;

  select exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'scheduling_periods'
      and t.tgname = 'scheduling_period_auto_create_shifts'
      and not t.tgisinternal
      and t.tgenabled <> 'D'
  )
  into v_shift_trigger_enabled;

  select
    count(*)::integer,
    count(*) filter (where enabled)::integer
  into v_total_shift_configs, v_enabled_shift_configs
  from public.shift_automation_configs;

  select max(p.created_at)
  into v_last_auto_period_at
  from public.scheduling_periods p
  where p.creation_source = 'AUTO';

  select max(sh.created_at)
  into v_last_auto_shift_at
  from public.shifts sh
  where sh.creation_source = 'AUTO';

  return jsonb_build_object(
    'period_creation', jsonb_build_object(
      'config_enabled', v_period_config_enabled,
      'cron_exists', v_period_job_id is not null,
      'cron_active', coalesce(v_period_job_active, false),
      'cron_schedule', v_period_job_schedule,
      'operational',
        v_period_config_enabled
        and v_period_job_id is not null
        and coalesce(v_period_job_active, false),
      'last_run_status', v_period_run_status,
      'last_run_message', v_period_run_message,
      'last_run_started_at', v_period_run_started_at,
      'last_run_ended_at', v_period_run_ended_at,
      'last_auto_period_at', v_last_auto_period_at
    ),
    'shift_creation', jsonb_build_object(
      'trigger_enabled', v_shift_trigger_enabled,
      'enabled_config_count', v_enabled_shift_configs,
      'total_config_count', v_total_shift_configs,
      'operational', v_shift_trigger_enabled and v_enabled_shift_configs > 0,
      'last_auto_shift_at', v_last_auto_shift_at
    ),
    'schedule_generation', jsonb_build_object(
      'cron_exists', v_schedule_job_id is not null,
      'cron_active', coalesce(v_schedule_job_active, false),
      'cron_schedule', v_schedule_job_schedule,
      'operational',
        v_schedule_job_id is not null
        and coalesce(v_schedule_job_active, false),
      'last_run_status', v_schedule_run_status,
      'last_run_message', v_schedule_run_message,
      'last_run_started_at', v_schedule_run_started_at,
      'last_run_ended_at', v_schedule_run_ended_at
    )
  );
end;
$$;

revoke execute
on function public.get_automation_health()
from public, anon;

grant execute
on function public.get_automation_health()
to authenticated;

notify pgrst, 'reload schema';
