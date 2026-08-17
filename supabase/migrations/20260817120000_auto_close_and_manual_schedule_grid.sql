-- =========================================================
-- AUTO CLOSE REGISTRATION + EXCEL-LIKE MANUAL SCHEDULING
-- =========================================================
-- Behavior:
--   1. Manual close registration => generate DRAFT immediately.
--   2. Deadline reached => cron closes OPEN period and generates DRAFT.
--   3. Admin can fill empty schedule slots manually.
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
  v_candidate record;
  v_required integer;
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
    order by sh.shift_date, sh.start_time, sh.id
  loop
    -- Required MALE slots.
    for v_candidate in
      select p.id
      from public.availability_shifts avs
      join public.availabilities a
        on a.id = avs.availability_id
      join public.profiles p
        on p.id = a.user_id
      where avs.shift_id = v_shift.id
        and a.period_id = p_period_id
        and p.role = 'USER'::public.app_role
        and p.status = 'ACTIVE'::public.user_status
        and p.gender = 'MALE'::public.app_gender
        and (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ) < p.max_shifts_per_week
        and (
          select count(*)
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
        ) < p.max_shifts_per_day
        and not exists (
          select 1
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
            and assigned_shift.start_time < v_shift.end_time
            and assigned_shift.end_time > v_shift.start_time
        )
        and not exists (
          select 1
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.shift_id = v_shift.id
            and sa.user_id = p.id
        )
      order by
        (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ),
        p.id
      limit v_shift.min_male
    loop
      insert into public.schedule_assignments (
        schedule_id,
        shift_id,
        user_id,
        source
      )
      values (
        v_schedule_id,
        v_shift.id,
        v_candidate.id,
        'AUTO'::public.assignment_source
      );
    end loop;

    -- Required FEMALE slots.
    for v_candidate in
      select p.id
      from public.availability_shifts avs
      join public.availabilities a
        on a.id = avs.availability_id
      join public.profiles p
        on p.id = a.user_id
      where avs.shift_id = v_shift.id
        and a.period_id = p_period_id
        and p.role = 'USER'::public.app_role
        and p.status = 'ACTIVE'::public.user_status
        and p.gender = 'FEMALE'::public.app_gender
        and (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ) < p.max_shifts_per_week
        and (
          select count(*)
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
        ) < p.max_shifts_per_day
        and not exists (
          select 1
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
            and assigned_shift.start_time < v_shift.end_time
            and assigned_shift.end_time > v_shift.start_time
        )
        and not exists (
          select 1
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.shift_id = v_shift.id
            and sa.user_id = p.id
        )
      order by
        (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ),
        p.id
      limit v_shift.min_female
    loop
      insert into public.schedule_assignments (
        schedule_id,
        shift_id,
        user_id,
        source
      )
      values (
        v_schedule_id,
        v_shift.id,
        v_candidate.id,
        'AUTO'::public.assignment_source
      );
    end loop;

    select count(*)::integer
    into v_assigned
    from public.schedule_assignments sa
    where sa.schedule_id = v_schedule_id
      and sa.shift_id = v_shift.id;

    v_required := greatest(v_shift.required_workers - v_assigned, 0);

    -- Fill remaining slots with the least-assigned available users.
    for v_candidate in
      select p.id
      from public.availability_shifts avs
      join public.availabilities a
        on a.id = avs.availability_id
      join public.profiles p
        on p.id = a.user_id
      where avs.shift_id = v_shift.id
        and a.period_id = p_period_id
        and p.role = 'USER'::public.app_role
        and p.status = 'ACTIVE'::public.user_status
        and p.gender is not null
        and (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ) < p.max_shifts_per_week
        and (
          select count(*)
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
        ) < p.max_shifts_per_day
        and not exists (
          select 1
          from public.schedule_assignments sa
          join public.shifts assigned_shift
            on assigned_shift.id = sa.shift_id
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
            and assigned_shift.shift_date = v_shift.shift_date
            and assigned_shift.start_time < v_shift.end_time
            and assigned_shift.end_time > v_shift.start_time
        )
        and not exists (
          select 1
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.shift_id = v_shift.id
            and sa.user_id = p.id
        )
      order by
        (
          select count(*)
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        ),
        p.id
      limit v_required
    loop
      insert into public.schedule_assignments (
        schedule_id,
        shift_id,
        user_id,
        source
      )
      values (
        v_schedule_id,
        v_shift.id,
        v_candidate.id,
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
      join public.profiles p
        on p.id = sa.user_id
      where sa.schedule_id = v_schedule_id
        and sa.shift_id = sh.id
        and p.gender = 'MALE'::public.app_gender
    ) >= sh.min_male
    and (
      select count(*)
      from public.schedule_assignments sa
      join public.profiles p
        on p.id = sa.user_id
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
        join public.profiles p
          on p.id = sa.user_id
        where sa.schedule_id = v_schedule_id
          and sa.shift_id = sh.id
          and p.gender = 'MALE'::public.app_gender
      ) >= sh.min_male
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p
          on p.id = sa.user_id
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
-- PUBLIC WRAPPER FOR MANUAL RE-GENERATION
-- =========================================================

create or replace function public.generate_schedule_safe(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  return private.generate_schedule_core(p_period_id);
end;
$$;

revoke execute
on function public.generate_schedule_safe(uuid)
from public, anon;

grant execute
on function public.generate_schedule_safe(uuid)
to authenticated;


-- =========================================================
-- MANUAL CLOSE => CLOSE + GENERATE IN ONE TRANSACTION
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

  perform private.generate_schedule_core(p_period_id);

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
-- DEADLINE AUTOMATION
-- Every minute: close due OPEN periods and generate DRAFT.
-- Each period is isolated so one invalid period does not block others.
-- =========================================================

create or replace function private.close_due_periods_and_generate_schedules()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period record;
  v_processed integer := 0;
begin
  for v_period in
    select p.id, p.name
    from public.scheduling_periods p
    where p.status = 'OPEN'::public.scheduling_period_status
      and p.registration_deadline <= now()
    order by p.registration_deadline, p.id
  loop
    begin
      update public.scheduling_periods
      set status = 'REGISTRATION_CLOSED'::public.scheduling_period_status
      where id = v_period.id
        and status = 'OPEN'::public.scheduling_period_status;

      if not found then
        continue;
      end if;

      perform private.generate_schedule_core(v_period.id);
      v_processed := v_processed + 1;

      insert into public.audit_logs (
        actor_id, actor_email, action, entity_type, entity_id, metadata
      )
      values (
        null, null, 'AUTO_CLOSE_AND_GENERATE_SCHEDULE',
        'SCHEDULING_PERIOD', v_period.id,
        jsonb_build_object('period_name', v_period.name, 'trigger', 'DEADLINE')
      );
    exception when others then
      -- Statements in the inner block are rolled back. Leave the period closed
      -- so Admin can inspect/retry manually instead of accepting late signup.
      update public.scheduling_periods
      set status = 'REGISTRATION_CLOSED'::public.scheduling_period_status
      where id = v_period.id
        and status = 'OPEN'::public.scheduling_period_status;

      insert into public.audit_logs (
        actor_id, actor_email, action, entity_type, entity_id, metadata
      )
      values (
        null, null, 'AUTO_SCHEDULE_GENERATION_FAILED',
        'SCHEDULING_PERIOD', v_period.id,
        jsonb_build_object(
          'period_name', v_period.name,
          'trigger', 'DEADLINE',
          'error', sqlerrm
        )
      );
    end;
  end loop;

  return v_processed;
end;
$$;

create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname = 'auto-close-and-generate-schedules';

select cron.schedule(
  'auto-close-and-generate-schedules',
  '* * * * *',
  $$select private.close_due_periods_and_generate_schedules();$$
);


-- =========================================================
-- MANUAL ASSIGNMENT CANDIDATES
-- Admin may override availability, but registered users are shown first.
-- Hard constraints remain: ACTIVE USER, gender, weekly/day max, no overlap.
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

  if v_schedule.status <> 'DRAFT'::public.schedule_status then
    raise exception 'Only DRAFT schedule can be edited';
  end if;

  select sh.*
  into v_shift
  from public.shifts sh
  where sh.id = p_shift_id
    and sh.period_id = v_schedule.period_id;

  if not found then
    raise exception 'Shift does not belong to schedule period';
  end if;

  select coalesce(jsonb_agg(candidate order by
    (candidate->>'registered_for_shift')::boolean desc,
    (candidate->>'week_assigned_count')::integer asc,
    lower(candidate->>'display_name') asc
  ), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'display_name', coalesce(nullif(trim(p.full_name), ''), p.email),
      'gender', p.gender,
      'registered_for_shift', exists (
        select 1
        from public.availability_shifts avs
        join public.availabilities a on a.id = avs.availability_id
        where avs.shift_id = v_shift.id
          and a.period_id = v_schedule.period_id
          and a.user_id = p.id
      ),
      'week_assigned_count', (
        select count(*)::integer
        from public.schedule_assignments sa
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
      ),
      'max_shifts_per_week', p.max_shifts_per_week,
      'day_assigned_count', (
        select count(*)::integer
        from public.schedule_assignments sa
        join public.shifts ash on ash.id = sa.shift_id
        where sa.schedule_id = v_schedule.id
          and sa.user_id = p.id
          and ash.shift_date = v_shift.shift_date
      ),
      'max_shifts_per_day', p.max_shifts_per_day
    ) as candidate
    from public.profiles p
    where p.role = 'USER'::public.app_role
      and p.status = 'ACTIVE'::public.user_status
      and p.gender is not null
      and (p_required_gender is null or p.gender = p_required_gender)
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
  ) candidates;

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
-- ASSIGN USER INTO AN EMPTY SLOT
-- Manual assignment may override user's availability selection.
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
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select s.* into v_schedule
  from public.schedules s
  where s.id = p_schedule_id
  for update;

  if not found then
    raise exception 'Schedule not found';
  end if;

  if v_schedule.status <> 'DRAFT'::public.schedule_status then
    raise exception 'Only DRAFT schedule can be edited';
  end if;

  select sh.* into v_shift
  from public.shifts sh
  where sh.id = p_shift_id
    and sh.period_id = v_schedule.period_id;

  if not found then
    raise exception 'Shift does not belong to schedule period';
  end if;

  select p.* into v_profile
  from public.profiles p
  where p.id = p_user_id
    and p.role = 'USER'::public.app_role
    and p.status = 'ACTIVE'::public.user_status;

  if not found then
    raise exception 'User is not an active employee';
  end if;

  if v_profile.gender is null then
    raise exception 'User gender is required for scheduling';
  end if;

  if p_required_gender is not null and v_profile.gender <> p_required_gender then
    raise exception 'User gender does not match required slot';
  end if;

  select count(*)::integer into v_assigned_total
  from public.schedule_assignments sa
  where sa.schedule_id = v_schedule.id
    and sa.shift_id = v_shift.id;

  if v_assigned_total >= v_shift.required_workers then
    raise exception 'Shift has no empty slot';
  end if;

  if exists (
    select 1 from public.schedule_assignments sa
    where sa.schedule_id = v_schedule.id
      and sa.shift_id = v_shift.id
      and sa.user_id = p_user_id
  ) then
    raise exception 'User is already assigned to this shift';
  end if;

  if (
    select count(*) from public.schedule_assignments sa
    where sa.schedule_id = v_schedule.id and sa.user_id = p_user_id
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
    schedule_id, shift_id, user_id, source
  ) values (
    v_schedule.id, v_shift.id, p_user_id, 'MANUAL'::public.assignment_source
  )
  returning id into v_assignment_id;

  insert into public.audit_logs (
    actor_id, actor_email, action, entity_type, entity_id, metadata
  )
  select
    auth.uid(), actor.email, 'MANUAL_ASSIGN_SHIFT',
    'SCHEDULE_ASSIGNMENT', v_assignment_id,
    jsonb_build_object(
      'schedule_id', v_schedule.id,
      'shift_id', v_shift.id,
      'user_id', p_user_id,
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
-- REMOVE AN ASSIGNMENT FROM DRAFT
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
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select sa.* into v_assignment
  from public.schedule_assignments sa
  where sa.id = p_assignment_id;

  if not found then
    raise exception 'Assignment not found';
  end if;

  select s.* into v_schedule
  from public.schedules s
  where s.id = v_assignment.schedule_id
  for update;

  if v_schedule.status <> 'DRAFT'::public.schedule_status then
    raise exception 'Only DRAFT schedule can be edited';
  end if;

  delete from public.schedule_assignments
  where id = p_assignment_id;

  insert into public.audit_logs (
    actor_id, actor_email, action, entity_type, entity_id, old_data, metadata
  )
  select
    auth.uid(), actor.email, 'REMOVE_SCHEDULE_ASSIGNMENT',
    'SCHEDULE_ASSIGNMENT', p_assignment_id, to_jsonb(v_assignment),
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

notify pgrst, 'reload schema';
