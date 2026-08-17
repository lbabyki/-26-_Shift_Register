-- =========================================================
-- DASHBOARD SUMMARY RPCS
-- One lightweight aggregated RPC per dashboard.
-- =========================================================

create or replace function public.get_admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_timezone text := 'Asia/Ho_Chi_Minh';
  v_today date;
  v_period public.scheduling_periods;
  v_schedule public.schedules;
  v_active_members integer := 0;
  v_male_members integer := 0;
  v_female_members integer := 0;
  v_pending_cover_requests integer := 0;
  v_shift_count integer := 0;
  v_registered_users integer := 0;
  v_registered_shift_selections integer := 0;
  v_staffing_target integer := 0;
  v_assigned_slots integer := 0;
  v_unfilled_slots integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select coalesce(c.timezone, 'Asia/Ho_Chi_Minh')
  into v_timezone
  from public.scheduling_period_config c
  where c.id = 1;

  v_timezone := coalesce(v_timezone, 'Asia/Ho_Chi_Minh');
  v_today := (now() at time zone v_timezone)::date;

  select
    count(*)::integer,
    (count(*) filter (where p.gender = 'MALE'::public.app_gender))::integer,
    (count(*) filter (where p.gender = 'FEMALE'::public.app_gender))::integer
  into
    v_active_members,
    v_male_members,
    v_female_members
  from public.profiles p
  where p.role = 'USER'::public.app_role
    and p.status = 'ACTIVE'::public.user_status;

  select count(*)::integer
  into v_pending_cover_requests
  from public.shift_cover_requests r
  where r.status = 'PENDING'::public.shift_cover_status;

  select p.*
  into v_period
  from public.scheduling_periods p
  order by
    case
      when v_today between p.start_date and p.end_date then 0
      when p.start_date > v_today then 1
      else 2
    end,
    case when p.start_date > v_today then p.start_date end asc nulls last,
    p.start_date desc
  limit 1;

  if found then
    select count(*)::integer,
           coalesce(sum(sh.required_workers), 0)::integer
    into v_shift_count, v_staffing_target
    from public.shifts sh
    where sh.period_id = v_period.id;

    select count(*)::integer
    into v_registered_users
    from public.availabilities a
    where a.period_id = v_period.id;

    select count(*)::integer
    into v_registered_shift_selections
    from public.availability_shifts avs
    join public.availabilities a
      on a.id = avs.availability_id
    where a.period_id = v_period.id;

    select sc.*
    into v_schedule
    from public.schedules sc
    where sc.period_id = v_period.id
    limit 1;

    if found then
      select count(*)::integer
      into v_assigned_slots
      from public.schedule_assignments sa
      where sa.schedule_id = v_schedule.id;
    end if;
  end if;

  v_unfilled_slots := greatest(v_staffing_target - v_assigned_slots, 0);

  return jsonb_build_object(
    'active_members', v_active_members,
    'male_members', v_male_members,
    'female_members', v_female_members,
    'pending_cover_requests', v_pending_cover_requests,
    'period', case
      when v_period.id is null then null
      else jsonb_build_object(
        'id', v_period.id,
        'name', v_period.name,
        'start_date', v_period.start_date,
        'end_date', v_period.end_date,
        'registration_deadline', v_period.registration_deadline,
        'status', v_period.status
      )
    end,
    'schedule', case
      when v_schedule.id is null then null
      else jsonb_build_object(
        'id', v_schedule.id,
        'status', v_schedule.status,
        'generated_at', v_schedule.generated_at,
        'published_at', v_schedule.published_at
      )
    end,
    'shift_count', v_shift_count,
    'registered_users', v_registered_users,
    'registered_shift_selections', v_registered_shift_selections,
    'staffing_target', v_staffing_target,
    'assigned_slots', v_assigned_slots,
    'unfilled_slots', v_unfilled_slots
  );
end;
$$;

revoke execute on function public.get_admin_dashboard_summary()
from public, anon;

grant execute on function public.get_admin_dashboard_summary()
to authenticated;


create or replace function public.get_user_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_timezone text := 'Asia/Ho_Chi_Minh';
  v_today date;
  v_profile public.profiles;
  v_registration_period public.scheduling_periods;
  v_published_period public.scheduling_periods;
  v_published_schedule public.schedules;
  v_registered_shift_count integer := 0;
  v_registration_total_shifts integer := 0;
  v_published_assignment_count integer := 0;
  v_today_shift_count integer := 0;
  v_pending_cover_requests integer := 0;
  v_next_shifts jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.*
  into v_profile
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'Profile not found';
  end if;

  select coalesce(c.timezone, 'Asia/Ho_Chi_Minh')
  into v_timezone
  from public.scheduling_period_config c
  where c.id = 1;

  v_timezone := coalesce(v_timezone, 'Asia/Ho_Chi_Minh');
  v_today := (now() at time zone v_timezone)::date;

  select count(*)::integer
  into v_pending_cover_requests
  from public.shift_cover_requests r
  where r.requester_user_id = v_user_id
    and r.status = 'PENDING'::public.shift_cover_status;

  -- Registration context: nearest current/future period that is not yet published.
  -- This keeps the user's submitted availability visible after registration closes
  -- while Admin is generating/reviewing the schedule.
  select p.*
  into v_registration_period
  from public.scheduling_periods p
  where p.end_date >= v_today
    and p.status in (
      'OPEN'::public.scheduling_period_status,
      'REGISTRATION_CLOSED'::public.scheduling_period_status,
      'GENERATING'::public.scheduling_period_status,
      'DRAFT'::public.scheduling_period_status,
      'APPROVED'::public.scheduling_period_status
    )
  order by
    case when v_today between p.start_date and p.end_date then 0 else 1 end,
    p.start_date asc
  limit 1;

  if found then
    select count(*)::integer
    into v_registration_total_shifts
    from public.shifts sh
    where sh.period_id = v_registration_period.id;

    select count(*)::integer
    into v_registered_shift_count
    from public.availability_shifts avs
    join public.availabilities a
      on a.id = avs.availability_id
    where a.period_id = v_registration_period.id
      and a.user_id = v_user_id;
  end if;

  -- Published schedule context: current published period first, otherwise nearest upcoming.
  select p.*
  into v_published_period
  from public.scheduling_periods p
  join public.schedules sc
    on sc.period_id = p.id
   and sc.status = 'PUBLISHED'::public.schedule_status
  where p.end_date >= v_today
  order by
    case when v_today between p.start_date and p.end_date then 0 else 1 end,
    p.start_date asc
  limit 1;

  if found then
    select sc.*
    into v_published_schedule
    from public.schedules sc
    where sc.period_id = v_published_period.id
      and sc.status = 'PUBLISHED'::public.schedule_status
    limit 1;

    select count(*)::integer
    into v_published_assignment_count
    from public.schedule_assignments sa
    where sa.schedule_id = v_published_schedule.id
      and sa.user_id = v_user_id;

    select count(*)::integer
    into v_today_shift_count
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_published_schedule.id
      and sa.user_id = v_user_id
      and sh.shift_date = v_today;

    select coalesce(jsonb_agg(item order by sort_date, sort_time, sort_name), '[]'::jsonb)
    into v_next_shifts
    from (
      select
        jsonb_build_object(
          'assignment_id', sa.id,
          'shift_id', sh.id,
          'shift_date', sh.shift_date,
          'shift_name', sh.name,
          'start_time', sh.start_time,
          'end_time', sh.end_time
        ) as item,
        sh.shift_date as sort_date,
        sh.start_time as sort_time,
        sh.name as sort_name
      from public.schedule_assignments sa
      join public.shifts sh
        on sh.id = sa.shift_id
      where sa.schedule_id = v_published_schedule.id
        and sa.user_id = v_user_id
        and sh.shift_date >= v_today
      order by sh.shift_date, sh.start_time, sh.name
      limit 4
    ) next_items;
  end if;

  return jsonb_build_object(
    'max_shifts_per_week', v_profile.max_shifts_per_week,
    'max_shifts_per_day', v_profile.max_shifts_per_day,
    'pending_cover_requests', v_pending_cover_requests,
    'registration_period', case
      when v_registration_period.id is null then null
      else jsonb_build_object(
        'id', v_registration_period.id,
        'name', v_registration_period.name,
        'start_date', v_registration_period.start_date,
        'end_date', v_registration_period.end_date,
        'registration_deadline', v_registration_period.registration_deadline,
        'status', v_registration_period.status
      )
    end,
    'registered_shift_count', v_registered_shift_count,
    'registration_total_shifts', v_registration_total_shifts,
    'published_period', case
      when v_published_period.id is null then null
      else jsonb_build_object(
        'id', v_published_period.id,
        'name', v_published_period.name,
        'start_date', v_published_period.start_date,
        'end_date', v_published_period.end_date,
        'registration_deadline', v_published_period.registration_deadline,
        'status', v_published_period.status
      )
    end,
    'published_schedule', case
      when v_published_schedule.id is null then null
      else jsonb_build_object(
        'id', v_published_schedule.id,
        'status', v_published_schedule.status,
        'generated_at', v_published_schedule.generated_at,
        'published_at', v_published_schedule.published_at
      )
    end,
    'published_assignment_count', v_published_assignment_count,
    'today_shift_count', v_today_shift_count,
    'next_shifts', v_next_shifts
  );
end;
$$;

revoke execute on function public.get_user_dashboard_summary()
from public, anon;

grant execute on function public.get_user_dashboard_summary()
to authenticated;

notify pgrst, 'reload schema';
