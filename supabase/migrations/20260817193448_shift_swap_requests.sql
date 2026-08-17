-- =========================================================
-- SHIFT SWAP REQUESTS
-- =========================================================

create type public.shift_swap_status as enum (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED'
);

create table public.shift_swap_requests (
  id uuid primary key
    default gen_random_uuid(),

  requester_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  requester_assignment_id uuid not null
    references public.schedule_assignments(id)
    on delete cascade,

  target_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  target_assignment_id uuid not null
    references public.schedule_assignments(id)
    on delete cascade,

  requester_note text,
  admin_note text,

  status public.shift_swap_status not null
    default 'PENDING',

  approved_by uuid
    references public.profiles(id),

  approved_at timestamptz,

  rejected_by uuid
    references public.profiles(id),

  rejected_at timestamptz,

  cancelled_at timestamptz,

  created_at timestamptz not null
    default now(),

  updated_at timestamptz not null
    default now(),

  constraint shift_swap_request_self_check
    check (requester_assignment_id <> target_assignment_id),

  constraint shift_swap_request_users_check
    check (requester_user_id <> target_user_id)
);

create trigger shift_swap_requests_set_updated_at
before update on public.shift_swap_requests
for each row
execute function public.set_updated_at();

create index shift_swap_requests_status_idx
on public.shift_swap_requests(status, created_at desc);

create index shift_swap_requests_requester_idx
on public.shift_swap_requests(requester_user_id, created_at desc);

create index shift_swap_requests_target_idx
on public.shift_swap_requests(target_user_id, created_at desc);

create unique index shift_swap_requests_pending_pair_idx
on public.shift_swap_requests(requester_assignment_id, target_assignment_id)
where status = 'PENDING'::public.shift_swap_status;

alter table public.shift_swap_requests
enable row level security;

create policy "shift_swap_requests_admin_select"
on public.shift_swap_requests
for select
to authenticated
using (public.is_admin());

-- =========================================================
-- VALIDATION HELPER
-- =========================================================

create or replace function public.shift_swap_pair_is_valid(
  p_requester_assignment_id uuid,
  p_target_assignment_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester record;
  v_target record;
begin
  if p_requester_assignment_id is null or p_target_assignment_id is null then
    return false;
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.user_id,
    sh.id as shift_id,
    sh.shift_date,
    sh.start_time,
    sh.end_time,
    p.status as user_status,
    p.max_shifts_per_week,
    p.max_shifts_per_day
  into v_requester
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  join public.shifts sh
    on sh.id = sa.shift_id
  join public.profiles p
    on p.id = sa.user_id
  where sa.id = p_requester_assignment_id
    and sc.status = 'PUBLISHED'::public.schedule_status;

  if not found then
    return false;
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.user_id,
    sh.id as shift_id,
    sh.shift_date,
    sh.start_time,
    sh.end_time,
    p.status as user_status,
    p.max_shifts_per_week,
    p.max_shifts_per_day
  into v_target
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  join public.shifts sh
    on sh.id = sa.shift_id
  join public.profiles p
    on p.id = sa.user_id
  where sa.id = p_target_assignment_id
    and sc.status = 'PUBLISHED'::public.schedule_status;

  if not found then
    return false;
  end if;

  if v_requester.assignment_id = v_target.assignment_id then
    return false;
  end if;

  if v_requester.schedule_id <> v_target.schedule_id then
    return false;
  end if;

  if v_requester.user_id = v_target.user_id then
    return false;
  end if;

  if v_requester.shift_id = v_target.shift_id then
    return false;
  end if;

  if v_requester.user_status <> 'ACTIVE'::public.user_status
     or v_target.user_status <> 'ACTIVE'::public.user_status then
    return false;
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    where sa.schedule_id = v_requester.schedule_id
      and sa.user_id = v_requester.user_id
      and sa.id <> v_requester.assignment_id
  ) >= v_requester.max_shifts_per_week then
    return false;
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_requester.schedule_id
      and sa.user_id = v_requester.user_id
      and sa.id <> v_requester.assignment_id
      and sh.shift_date = v_target.shift_date
  ) >= v_requester.max_shifts_per_day then
    return false;
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_requester.schedule_id
      and sa.user_id = v_requester.user_id
      and sa.id <> v_requester.assignment_id
      and sh.shift_date = v_target.shift_date
      and sh.start_time < v_target.end_time
      and sh.end_time > v_target.start_time
  ) then
    return false;
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    where sa.schedule_id = v_target.schedule_id
      and sa.user_id = v_target.user_id
      and sa.id <> v_target.assignment_id
  ) >= v_target.max_shifts_per_week then
    return false;
  end if;

  if (
    select count(*)
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_target.schedule_id
      and sa.user_id = v_target.user_id
      and sa.id <> v_target.assignment_id
      and sh.shift_date = v_requester.shift_date
  ) >= v_target.max_shifts_per_day then
    return false;
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_target.schedule_id
      and sa.user_id = v_target.user_id
      and sa.id <> v_target.assignment_id
      and sh.shift_date = v_requester.shift_date
      and sh.start_time < v_requester.end_time
      and sh.end_time > v_requester.start_time
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke execute on function public.shift_swap_pair_is_valid(uuid, uuid) from public, anon;
grant execute on function public.shift_swap_pair_is_valid(uuid, uuid) to authenticated;

-- =========================================================
-- USER RPCS
-- =========================================================

create or replace function public.list_my_shift_swap_assignments()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'assignment_id', sa.id,
        'schedule_id', sa.schedule_id,
        'shift_id', sh.id,
        'shift_date', sh.shift_date,
        'shift_name', sh.name,
        'start_time', sh.start_time,
        'end_time', sh.end_time
      )
      order by sh.shift_date, sh.start_time, sh.name
    )
    from public.schedule_assignments sa
    join public.schedules sc
      on sc.id = sa.schedule_id
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.user_id = auth.uid()
      and sc.status = 'PUBLISHED'::public.schedule_status
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.list_my_shift_swap_assignments() from public, anon;
grant execute on function public.list_my_shift_swap_assignments() to authenticated;

create or replace function public.list_shift_swap_targets(
  p_requester_assignment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.user_id
  into v_requester
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  where sa.id = p_requester_assignment_id
    and sa.user_id = auth.uid()
    and sc.status = 'PUBLISHED'::public.schedule_status;

  if not found then
    raise exception 'Bạn không sở hữu ca này hoặc ca chưa publish';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'target_assignment_id', candidate.assignment_id,
        'schedule_id', candidate.schedule_id,
        'target_user_id', candidate.user_id,
        'target_user_name', candidate.full_name,
        'target_user_email', candidate.email,
        'target_user_gender', candidate.gender,
        'shift_id', candidate.shift_id,
        'shift_date', candidate.shift_date,
        'shift_name', candidate.shift_name,
        'start_time', candidate.start_time,
        'end_time', candidate.end_time,
        'week_assigned_count', candidate.week_assigned_count,
        'max_shifts_per_week', candidate.max_shifts_per_week,
        'day_assigned_count', candidate.day_assigned_count,
        'max_shifts_per_day', candidate.max_shifts_per_day,
        'target_available_shift_count', candidate.available_shift_count
      )
      order by candidate.shift_date, candidate.start_time, candidate.shift_name
    )
    from (
      select
        sa.id as assignment_id,
        sa.schedule_id,
        sa.user_id,
        p.full_name,
        p.email,
        p.gender,
        p.max_shifts_per_week,
        p.max_shifts_per_day,
        sh.id as shift_id,
        sh.shift_date,
        sh.name as shift_name,
        sh.start_time,
        sh.end_time,
        (
          select count(*)
          from public.schedule_assignments sa_week
          where sa_week.schedule_id = sa.schedule_id
            and sa_week.user_id = sa.user_id
        ) as week_assigned_count,
        (
          select count(*)
          from public.schedule_assignments sa_day
          join public.shifts sh_day
            on sh_day.id = sa_day.shift_id
          where sa_day.schedule_id = sa.schedule_id
            and sa_day.user_id = sa.user_id
            and sh_day.shift_date = sh.shift_date
        ) as day_assigned_count,
        (
          select count(*)
          from public.availability_shifts av
          where av.user_id = sa.user_id
            and av.shift_id in (
              select sh2.id
              from public.shifts sh2
              where sh2.period_id = (
                select sc2.period_id
                from public.schedules sc2
                where sc2.id = sa.schedule_id
              )
            )
        ) as available_shift_count
      from public.schedule_assignments sa
      join public.profiles p
        on p.id = sa.user_id
      join public.shifts sh
        on sh.id = sa.shift_id
      where sa.schedule_id = v_requester.schedule_id
        and sa.user_id <> v_requester.user_id
        and sa.id <> p_requester_assignment_id
        and not exists (
          select 1
          from public.shift_swap_requests r
          where r.status = 'PENDING'::public.shift_swap_status
            and (
              r.requester_assignment_id in (p_requester_assignment_id, sa.id)
              or r.target_assignment_id in (p_requester_assignment_id, sa.id)
            )
        )
        and public.shift_swap_pair_is_valid(p_requester_assignment_id, sa.id)
    ) as candidate
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.list_shift_swap_targets(uuid) from public, anon;
grant execute on function public.list_shift_swap_targets(uuid) to authenticated;

create or replace function public.create_shift_swap_request_safe(
  p_requester_assignment_id uuid,
  p_target_assignment_id uuid,
  p_requester_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester record;
  v_target record;
  v_request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select sa.id, sa.user_id
  into v_requester
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  where sa.id = p_requester_assignment_id
    and sa.user_id = auth.uid()
    and sc.status = 'PUBLISHED'::public.schedule_status;

  if not found then
    raise exception 'Bạn chỉ có thể tạo yêu cầu cho ca của chính mình đã publish';
  end if;

  select sa.id, sa.user_id
  into v_target
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  where sa.id = p_target_assignment_id
    and sc.status = 'PUBLISHED'::public.schedule_status;

  if not found then
    raise exception 'Ca mục tiêu không tồn tại hoặc chưa publish';
  end if;

  if exists (
    select 1
    from public.shift_swap_requests r
    where r.status = 'PENDING'::public.shift_swap_status
      and (
        r.requester_assignment_id in (p_requester_assignment_id, p_target_assignment_id)
        or r.target_assignment_id in (p_requester_assignment_id, p_target_assignment_id)
      )
  ) then
    raise exception 'Một trong hai ca đang nằm trong yêu cầu đổi ca chờ xử lý';
  end if;

  if not public.shift_swap_pair_is_valid(
    p_requester_assignment_id,
    p_target_assignment_id
  ) then
    raise exception 'Hai ca này hiện không thể đổi cho nhau';
  end if;

  insert into public.shift_swap_requests (
    requester_user_id,
    requester_assignment_id,
    target_user_id,
    target_assignment_id,
    requester_note
  )
  values (
    auth.uid(),
    p_requester_assignment_id,
    v_target.user_id,
    p_target_assignment_id,
    nullif(trim(coalesce(p_requester_note, '')), '')
  )
  returning id into v_request_id;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    (select email from public.profiles where id = auth.uid()),
    'CREATE_SHIFT_SWAP_REQUEST',
    'shift_swap_request',
    v_request_id,
    jsonb_build_object(
      'requester_assignment_id', p_requester_assignment_id,
      'target_assignment_id', p_target_assignment_id
    )
  );

  return v_request_id;
end;
$$;

revoke execute on function public.create_shift_swap_request_safe(uuid, uuid, text) from public, anon;
grant execute on function public.create_shift_swap_request_safe(uuid, uuid, text) to authenticated;

create or replace function public.list_my_shift_swap_requests()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'status', r.status,
        'requester_note', r.requester_note,
        'admin_note', r.admin_note,
        'created_at', r.created_at,
        'approved_at', r.approved_at,
        'rejected_at', r.rejected_at,
        'cancelled_at', r.cancelled_at,
        'requester_user', jsonb_build_object(
          'id', req_user.id,
          'full_name', req_user.full_name,
          'email', req_user.email
        ),
        'target_user', jsonb_build_object(
          'id', tgt_user.id,
          'full_name', tgt_user.full_name,
          'email', tgt_user.email
        ),
        'requester_assignment', jsonb_build_object(
          'id', req_assign.id,
          'shift_date', req_shift.shift_date,
          'shift_name', req_shift.name,
          'start_time', req_shift.start_time,
          'end_time', req_shift.end_time
        ),
        'target_assignment', jsonb_build_object(
          'id', tgt_assign.id,
          'shift_date', tgt_shift.shift_date,
          'shift_name', tgt_shift.name,
          'start_time', tgt_shift.start_time,
          'end_time', tgt_shift.end_time
        )
      )
      order by r.created_at desc
    )
    from public.shift_swap_requests r
    join public.profiles req_user
      on req_user.id = r.requester_user_id
    join public.profiles tgt_user
      on tgt_user.id = r.target_user_id
    join public.schedule_assignments req_assign
      on req_assign.id = r.requester_assignment_id
    join public.schedule_assignments tgt_assign
      on tgt_assign.id = r.target_assignment_id
    join public.shifts req_shift
      on req_shift.id = req_assign.shift_id
    join public.shifts tgt_shift
      on tgt_shift.id = tgt_assign.shift_id
    where r.requester_user_id = auth.uid()
       or r.target_user_id = auth.uid()
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.list_my_shift_swap_requests() from public, anon;
grant execute on function public.list_my_shift_swap_requests() to authenticated;

create or replace function public.cancel_shift_swap_request_safe(
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_swap_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
  into v_request
  from public.shift_swap_requests
  where id = p_request_id;

  if not found then
    raise exception 'Yêu cầu đổi ca không tồn tại';
  end if;

  if v_request.requester_user_id <> auth.uid() then
    raise exception 'Bạn chỉ có thể hủy yêu cầu do mình tạo';
  end if;

  if v_request.status <> 'PENDING'::public.shift_swap_status then
    raise exception 'Chỉ yêu cầu đang chờ xử lý mới có thể bị hủy';
  end if;

  update public.shift_swap_requests
  set
    status = 'CANCELLED'::public.shift_swap_status,
    cancelled_at = now(),
    admin_note = coalesce(admin_note, 'Người dùng tự hủy yêu cầu')
  where id = p_request_id;

  return p_request_id;
end;
$$;

revoke execute on function public.cancel_shift_swap_request_safe(uuid) from public, anon;
grant execute on function public.cancel_shift_swap_request_safe(uuid) to authenticated;

-- =========================================================
-- ADMIN RPCS
-- =========================================================

create or replace function public.list_admin_shift_swap_requests()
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

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'status', r.status,
        'requester_note', r.requester_note,
        'admin_note', r.admin_note,
        'created_at', r.created_at,
        'approved_at', r.approved_at,
        'rejected_at', r.rejected_at,
        'cancelled_at', r.cancelled_at,
        'requester_user', jsonb_build_object(
          'id', req_user.id,
          'full_name', req_user.full_name,
          'email', req_user.email
        ),
        'target_user', jsonb_build_object(
          'id', tgt_user.id,
          'full_name', tgt_user.full_name,
          'email', tgt_user.email
        ),
        'requester_assignment', jsonb_build_object(
          'id', req_assign.id,
          'shift_date', req_shift.shift_date,
          'shift_name', req_shift.name,
          'start_time', req_shift.start_time,
          'end_time', req_shift.end_time
        ),
        'target_assignment', jsonb_build_object(
          'id', tgt_assign.id,
          'shift_date', tgt_shift.shift_date,
          'shift_name', tgt_shift.name,
          'start_time', tgt_shift.start_time,
          'end_time', tgt_shift.end_time
        )
      )
      order by
        case when r.status = 'PENDING'::public.shift_swap_status then 0 else 1 end,
        r.created_at desc
    )
    from public.shift_swap_requests r
    join public.profiles req_user
      on req_user.id = r.requester_user_id
    join public.profiles tgt_user
      on tgt_user.id = r.target_user_id
    join public.schedule_assignments req_assign
      on req_assign.id = r.requester_assignment_id
    join public.schedule_assignments tgt_assign
      on tgt_assign.id = r.target_assignment_id
    join public.shifts req_shift
      on req_shift.id = req_assign.shift_id
    join public.shifts tgt_shift
      on tgt_shift.id = tgt_assign.shift_id
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.list_admin_shift_swap_requests() from public, anon;
grant execute on function public.list_admin_shift_swap_requests() to authenticated;

create or replace function public.approve_shift_swap_request_safe(
  p_request_id uuid,
  p_admin_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_swap_requests;
  v_requester_user_id uuid;
  v_target_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select *
  into v_request
  from public.shift_swap_requests
  where id = p_request_id;

  if not found then
    raise exception 'Yêu cầu đổi ca không tồn tại';
  end if;

  if v_request.status <> 'PENDING'::public.shift_swap_status then
    raise exception 'Chỉ yêu cầu đang chờ xử lý mới có thể được duyệt';
  end if;

  if not public.shift_swap_pair_is_valid(
    v_request.requester_assignment_id,
    v_request.target_assignment_id
  ) then
    raise exception 'Yêu cầu không còn hợp lệ do phát sinh xung đột ca hoặc giới hạn';
  end if;

  select user_id into v_requester_user_id
  from public.schedule_assignments
  where id = v_request.requester_assignment_id;

  select user_id into v_target_user_id
  from public.schedule_assignments
  where id = v_request.target_assignment_id;

  update public.schedule_assignments
  set
    user_id = v_target_user_id,
    source = 'SWAP'::public.assignment_source
  where id = v_request.requester_assignment_id;

  update public.schedule_assignments
  set
    user_id = v_requester_user_id,
    source = 'SWAP'::public.assignment_source
  where id = v_request.target_assignment_id;

  update public.shift_swap_requests
  set
    status = 'APPROVED'::public.shift_swap_status,
    admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
    approved_by = auth.uid(),
    approved_at = now()
  where id = p_request_id;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    (select email from public.profiles where id = auth.uid()),
    'APPROVE_SHIFT_SWAP_REQUEST',
    'shift_swap_request',
    p_request_id,
    jsonb_build_object(
      'requester_assignment_id', v_request.requester_assignment_id,
      'target_assignment_id', v_request.target_assignment_id
    )
  );

  return p_request_id;
end;
$$;

revoke execute on function public.approve_shift_swap_request_safe(uuid, text) from public, anon;
grant execute on function public.approve_shift_swap_request_safe(uuid, text) to authenticated;

create or replace function public.reject_shift_swap_request_safe(
  p_request_id uuid,
  p_admin_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_swap_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select *
  into v_request
  from public.shift_swap_requests
  where id = p_request_id;

  if not found then
    raise exception 'Yêu cầu đổi ca không tồn tại';
  end if;

  if v_request.status <> 'PENDING'::public.shift_swap_status then
    raise exception 'Chỉ yêu cầu đang chờ xử lý mới có thể bị từ chối';
  end if;

  update public.shift_swap_requests
  set
    status = 'REJECTED'::public.shift_swap_status,
    admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
    rejected_by = auth.uid(),
    rejected_at = now()
  where id = p_request_id;

  return p_request_id;
end;
$$;

revoke execute on function public.reject_shift_swap_request_safe(uuid, text) from public, anon;
grant execute on function public.reject_shift_swap_request_safe(uuid, text) to authenticated;

notify pgrst, 'reload schema';
