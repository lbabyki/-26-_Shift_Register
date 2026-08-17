-- =========================================================
-- SCHEDULE GENERATION / APPROVAL / PUBLISH WORKFLOW
-- =========================================================

-- ---------------------------------------------------------
-- schedule_assignments RLS
-- ---------------------------------------------------------

drop policy if exists "schedule_assignment_admin_select"
on public.schedule_assignments;

create policy "schedule_assignment_admin_select"
on public.schedule_assignments
for select
to authenticated
using (
  (select public.is_admin())
);


drop policy if exists "schedule_assignment_user_published_select"
on public.schedule_assignments;

create policy "schedule_assignment_user_published_select"
on public.schedule_assignments
for select
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.schedules s
    where s.id = schedule_id
      and s.status = 'PUBLISHED'::public.schedule_status
  )
);


drop policy if exists "schedule_assignment_admin_insert"
on public.schedule_assignments;

create policy "schedule_assignment_admin_insert"
on public.schedule_assignments
for insert
to authenticated
with check (
  (select public.is_admin())
);


drop policy if exists "schedule_assignment_admin_delete"
on public.schedule_assignments;

create policy "schedule_assignment_admin_delete"
on public.schedule_assignments
for delete
to authenticated
using (
  (select public.is_admin())
);

-- ---------------------------------------------------------
-- Helper: Admin schedule overview
-- ---------------------------------------------------------

create or replace function public.get_schedule_overview(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
  v_schedule public.schedules;
  v_shift_count integer;
  v_registered_users integer;
  v_result jsonb;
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

  select s.*
  into v_schedule
  from public.schedules s
  where s.period_id = p_period_id;

  select count(*)::integer
  into v_shift_count
  from public.shifts sh
  where sh.period_id = p_period_id;

  select count(*)::integer
  into v_registered_users
  from public.availabilities a
  where a.period_id = p_period_id;

  select jsonb_build_object(
    'period', jsonb_build_object(
      'id', v_period.id,
      'name', v_period.name,
      'start_date', v_period.start_date,
      'end_date', v_period.end_date,
      'registration_deadline', v_period.registration_deadline,
      'status', v_period.status,
      'published_at', v_period.published_at
    ),
    'schedule', case
      when v_schedule.id is null then null
      else jsonb_build_object(
        'id', v_schedule.id,
        'period_id', v_schedule.period_id,
        'status', v_schedule.status,
        'generated_at', v_schedule.generated_at,
        'approved_by', v_schedule.approved_by,
        'approved_at', v_schedule.approved_at,
        'published_by', v_schedule.published_by,
        'published_at', v_schedule.published_at,
        'created_at', v_schedule.created_at,
        'updated_at', v_schedule.updated_at
      )
    end,
    'shift_count', v_shift_count,
    'registered_users', v_registered_users,
    'shifts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sh.id,
          'period_id', sh.period_id,
          'shift_date', sh.shift_date,
          'name', sh.name,
          'start_time', sh.start_time,
          'end_time', sh.end_time,
          'required_workers', sh.required_workers,
          'min_male', sh.min_male,
          'min_female', sh.min_female,
          'registered_total', (
            select count(*)::integer
            from public.availability_shifts avs
            join public.availabilities a
              on a.id = avs.availability_id
            join public.profiles p
              on p.id = a.user_id
            where avs.shift_id = sh.id
              and a.period_id = p_period_id
              and p.role = 'USER'::public.app_role
              and p.status = 'ACTIVE'::public.user_status
          ),
          'registered_male', (
            select count(*)::integer
            from public.availability_shifts avs
            join public.availabilities a
              on a.id = avs.availability_id
            join public.profiles p
              on p.id = a.user_id
            where avs.shift_id = sh.id
              and a.period_id = p_period_id
              and p.role = 'USER'::public.app_role
              and p.status = 'ACTIVE'::public.user_status
              and p.gender = 'MALE'::public.app_gender
          ),
          'registered_female', (
            select count(*)::integer
            from public.availability_shifts avs
            join public.availabilities a
              on a.id = avs.availability_id
            join public.profiles p
              on p.id = a.user_id
            where avs.shift_id = sh.id
              and a.period_id = p_period_id
              and p.role = 'USER'::public.app_role
              and p.status = 'ACTIVE'::public.user_status
              and p.gender = 'FEMALE'::public.app_gender
          ),
          'assigned_total', case
            when v_schedule.id is null then 0
            else (
              select count(*)::integer
              from public.schedule_assignments sa
              where sa.schedule_id = v_schedule.id
                and sa.shift_id = sh.id
            )
          end,
          'assigned_male', case
            when v_schedule.id is null then 0
            else (
              select count(*)::integer
              from public.schedule_assignments sa
              join public.profiles p
                on p.id = sa.user_id
              where sa.schedule_id = v_schedule.id
                and sa.shift_id = sh.id
                and p.gender = 'MALE'::public.app_gender
            )
          end,
          'assigned_female', case
            when v_schedule.id is null then 0
            else (
              select count(*)::integer
              from public.schedule_assignments sa
              join public.profiles p
                on p.id = sa.user_id
              where sa.schedule_id = v_schedule.id
                and sa.shift_id = sh.id
                and p.gender = 'FEMALE'::public.app_gender
            )
          end,
          'assignments', case
            when v_schedule.id is null then '[]'::jsonb
            else coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'id', sa.id,
                  'user_id', sa.user_id,
                  'full_name', p.full_name,
                  'email', p.email,
                  'gender', p.gender,
                  'source', sa.source
                )
                order by
                  case p.gender
                    when 'MALE'::public.app_gender then 1
                    when 'FEMALE'::public.app_gender then 2
                    else 3
                  end,
                  coalesce(p.full_name, p.email)
              )
              from public.schedule_assignments sa
              join public.profiles p
                on p.id = sa.user_id
              where sa.schedule_id = v_schedule.id
                and sa.shift_id = sh.id
            ), '[]'::jsonb)
          end
        )
        order by sh.shift_date, sh.start_time, sh.name
      )
      from public.shifts sh
      where sh.period_id = p_period_id
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke execute
on function public.get_schedule_overview(uuid)
from public, anon;

grant execute
on function public.get_schedule_overview(uuid)
to authenticated;

-- ---------------------------------------------------------
-- Generate a fair draft schedule from submitted availability.
-- Priority:
--   1. Satisfy required male count.
--   2. Satisfy required female count.
--   3. Fill remaining capacity with least-assigned candidates.
-- Hard constraints:
--   - user selected the shift as available
--   - ACTIVE USER profile
--   - max_shifts_per_week
--   - max_shifts_per_day
--   - no overlapping assigned shifts
-- ---------------------------------------------------------

create or replace function public.generate_schedule_safe(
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
on function public.generate_schedule_safe(uuid)
from public, anon;

grant execute
on function public.generate_schedule_safe(uuid)
to authenticated;

-- ---------------------------------------------------------
-- Approve only when every shift is fully covered.
-- ---------------------------------------------------------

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
  v_problem_shifts integer;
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
  into v_problem_shifts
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
        join public.profiles p
          on p.id = sa.user_id
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = sh.id
          and p.gender = 'MALE'::public.app_gender
      ) >= sh.min_male
      and (
        select count(*)
        from public.schedule_assignments sa
        join public.profiles p
          on p.id = sa.user_id
        where sa.schedule_id = v_schedule.id
          and sa.shift_id = sh.id
          and p.gender = 'FEMALE'::public.app_gender
      ) >= sh.min_female
    );

  if v_problem_shifts > 0 then
    raise exception 'Schedule still has uncovered shifts: %', v_problem_shifts;
  end if;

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
    'status', 'APPROVED'
  );
end;
$$;

revoke execute
on function public.approve_schedule_safe(uuid)
from public, anon;

grant execute
on function public.approve_schedule_safe(uuid)
to authenticated;

-- ---------------------------------------------------------
-- Publish an approved schedule.
-- ---------------------------------------------------------

create or replace function public.publish_schedule_safe(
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

  if v_schedule.status <> 'APPROVED'::public.schedule_status then
    raise exception 'Only APPROVED schedule can be published';
  end if;

  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = v_schedule.period_id
  for update;

  if v_period.status <> 'APPROVED'::public.scheduling_period_status then
    raise exception 'Scheduling period is not APPROVED';
  end if;

  update public.schedules
  set
    status = 'PUBLISHED'::public.schedule_status,
    published_by = auth.uid(),
    published_at = now()
  where id = v_schedule.id;

  update public.scheduling_periods
  set
    status = 'PUBLISHED'::public.scheduling_period_status,
    published_at = now()
  where id = v_schedule.period_id;

  return jsonb_build_object(
    'schedule_id', v_schedule.id,
    'period_id', v_schedule.period_id,
    'status', 'PUBLISHED'
  );
end;
$$;

revoke execute
on function public.publish_schedule_safe(uuid)
from public, anon;

grant execute
on function public.publish_schedule_safe(uuid)
to authenticated;

-- ---------------------------------------------------------
-- Discard an incomplete draft and return to registration closed.
-- Admin can then reopen registration with the existing workflow.
-- ---------------------------------------------------------

create or replace function public.discard_draft_schedule_safe(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;
  v_schedule public.schedules;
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

  if v_period.status <> 'DRAFT'::public.scheduling_period_status then
    raise exception 'Only DRAFT scheduling period can discard schedule';
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.period_id = p_period_id
  for update;

  if not found then
    raise exception 'Schedule not found';
  end if;

  if v_schedule.status <> 'DRAFT'::public.schedule_status then
    raise exception 'Only DRAFT schedule can be discarded';
  end if;

  delete from public.schedules
  where id = v_schedule.id;

  update public.scheduling_periods
  set status = 'REGISTRATION_CLOSED'::public.scheduling_period_status
  where id = p_period_id;

  return jsonb_build_object(
    'period_id', p_period_id,
    'status', 'REGISTRATION_CLOSED'
  );
end;
$$;

revoke execute
on function public.discard_draft_schedule_safe(uuid)
from public, anon;

grant execute
on function public.discard_draft_schedule_safe(uuid)
to authenticated;

-- ---------------------------------------------------------
-- User-facing published schedule. If period is omitted, return
-- the latest published period that has not ended before today.
-- ---------------------------------------------------------

create or replace function public.get_my_published_schedule(
  p_period_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_period public.scheduling_periods;
  v_schedule public.schedules;
  v_result jsonb;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_period_id is null then
    select p.*
    into v_period
    from public.scheduling_periods p
    join public.schedules s
      on s.period_id = p.id
    where p.status = 'PUBLISHED'::public.scheduling_period_status
      and s.status = 'PUBLISHED'::public.schedule_status
    order by
      case when p.end_date >= current_date then 0 else 1 end,
      p.start_date desc
    limit 1;
  else
    select p.*
    into v_period
    from public.scheduling_periods p
    where p.id = p_period_id
      and p.status = 'PUBLISHED'::public.scheduling_period_status;
  end if;

  if v_period.id is null then
    return null;
  end if;

  select s.*
  into v_schedule
  from public.schedules s
  where s.period_id = v_period.id
    and s.status = 'PUBLISHED'::public.schedule_status;

  if v_schedule.id is null then
    return null;
  end if;

  select jsonb_build_object(
    'period', jsonb_build_object(
      'id', v_period.id,
      'name', v_period.name,
      'start_date', v_period.start_date,
      'end_date', v_period.end_date,
      'published_at', v_period.published_at
    ),
    'schedule', jsonb_build_object(
      'id', v_schedule.id,
      'status', v_schedule.status,
      'published_at', v_schedule.published_at
    ),
    'assignments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'assignment_id', sa.id,
          'source', sa.source,
          'shift', jsonb_build_object(
            'id', sh.id,
            'shift_date', sh.shift_date,
            'name', sh.name,
            'start_time', sh.start_time,
            'end_time', sh.end_time
          )
        )
        order by sh.shift_date, sh.start_time, sh.name
      )
      from public.schedule_assignments sa
      join public.shifts sh
        on sh.id = sa.shift_id
      where sa.schedule_id = v_schedule.id
        and sa.user_id = v_user_id
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke execute
on function public.get_my_published_schedule(uuid)
from public, anon;

grant execute
on function public.get_my_published_schedule(uuid)
to authenticated;
