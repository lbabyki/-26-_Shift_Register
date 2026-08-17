-- =========================================================
-- SHIFT COVER REQUESTS
-- Business flow:
--   Employee A asks employee B to cover A's published shift.
--   The published assignment DOES NOT change while request is PENDING.
--   Admin must APPROVE before assignment is transferred A -> B.
-- =========================================================

create type public.shift_cover_status as enum (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED'
);

create table public.shift_cover_requests (
  id uuid primary key default gen_random_uuid(),

  schedule_id uuid not null
    references public.schedules(id)
    on delete cascade,

  shift_id uuid not null
    references public.shifts(id)
    on delete cascade,

  assignment_id uuid not null
    references public.schedule_assignments(id)
    on delete cascade,

  requester_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  requested_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  status public.shift_cover_status not null
    default 'PENDING',

  requester_note text,
  admin_note text,

  approved_by uuid
    references public.profiles(id),
  approved_at timestamptz,

  rejected_by uuid
    references public.profiles(id),
  rejected_at timestamptz,

  cancelled_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint shift_cover_users_must_differ
    check (requester_user_id <> requested_user_id)
);

create trigger shift_cover_requests_set_updated_at
before update on public.shift_cover_requests
for each row
execute function public.set_updated_at();

create index shift_cover_requests_status_created_idx
on public.shift_cover_requests(status, created_at desc);

create index shift_cover_requests_requester_idx
on public.shift_cover_requests(requester_user_id, created_at desc);

create index shift_cover_requests_requested_idx
on public.shift_cover_requests(requested_user_id, created_at desc);

create unique index shift_cover_requests_one_pending_per_assignment_idx
on public.shift_cover_requests(assignment_id)
where status = 'PENDING'::public.shift_cover_status;

alter table public.shift_cover_requests enable row level security;

-- Admin needs SELECT for Realtime notifications.
create policy "shift_cover_requests_admin_select"
on public.shift_cover_requests
for select
to authenticated
using (public.is_admin());

-- =========================================================
-- CANDIDATE VALIDATION
-- Hard constraints only:
--   ACTIVE USER
--   not requester
--   not already in same shift
--   max shifts/week
--   max shifts/day
--   no time overlap
-- Availability is a ranking signal, not a hard constraint.
-- =========================================================

create or replace function public.shift_cover_candidate_is_valid(
  p_assignment_id uuid,
  p_candidate_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_assignment record;
  v_candidate public.profiles;
  v_week_count integer;
  v_day_count integer;
begin
  if p_assignment_id is null or p_candidate_user_id is null then
    return false;
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.shift_id,
    sa.user_id as requester_user_id,
    sc.period_id,
    sc.status as schedule_status,
    sh.shift_date,
    sh.start_time,
    sh.end_time
  into v_assignment
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  join public.shifts sh
    on sh.id = sa.shift_id
  where sa.id = p_assignment_id;

  if not found then
    return false;
  end if;

  if v_assignment.schedule_status <> 'PUBLISHED'::public.schedule_status then
    return false;
  end if;

  if v_assignment.requester_user_id = p_candidate_user_id then
    return false;
  end if;

  select p.*
  into v_candidate
  from public.profiles p
  where p.id = p_candidate_user_id;

  if not found then
    return false;
  end if;

  if v_candidate.role <> 'USER'::public.app_role
     or v_candidate.status <> 'ACTIVE'::public.user_status then
    return false;
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    where sa.schedule_id = v_assignment.schedule_id
      and sa.shift_id = v_assignment.shift_id
      and sa.user_id = p_candidate_user_id
  ) then
    return false;
  end if;

  select count(*)::integer
  into v_week_count
  from public.schedule_assignments sa
  where sa.schedule_id = v_assignment.schedule_id
    and sa.user_id = p_candidate_user_id;

  if v_week_count >= v_candidate.max_shifts_per_week then
    return false;
  end if;

  select count(*)::integer
  into v_day_count
  from public.schedule_assignments sa
  join public.shifts sh
    on sh.id = sa.shift_id
  where sa.schedule_id = v_assignment.schedule_id
    and sa.user_id = p_candidate_user_id
    and sh.shift_date = v_assignment.shift_date;

  if v_day_count >= v_candidate.max_shifts_per_day then
    return false;
  end if;

  if exists (
    select 1
    from public.schedule_assignments sa
    join public.shifts sh
      on sh.id = sa.shift_id
    where sa.schedule_id = v_assignment.schedule_id
      and sa.user_id = p_candidate_user_id
      and sh.shift_date = v_assignment.shift_date
      and sh.start_time < v_assignment.end_time
      and sh.end_time > v_assignment.start_time
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke execute
on function public.shift_cover_candidate_is_valid(uuid, uuid)
from public, anon;

grant execute
on function public.shift_cover_candidate_is_valid(uuid, uuid)
to authenticated;

-- =========================================================
-- USER: ASSIGNMENTS THAT CAN REQUEST COVER
-- =========================================================

create or replace function public.list_my_shift_cover_assignments()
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
        'period_id', sc.period_id,
        'shift_id', sh.id,
        'shift_date', sh.shift_date,
        'shift_name', sh.name,
        'start_time', sh.start_time,
        'end_time', sh.end_time,
        'has_pending_request', exists (
          select 1
          from public.shift_cover_requests r
          where r.assignment_id = sa.id
            and r.status = 'PENDING'::public.shift_cover_status
        ),
        'pending_request_id', (
          select r.id
          from public.shift_cover_requests r
          where r.assignment_id = sa.id
            and r.status = 'PENDING'::public.shift_cover_status
          order by r.created_at desc
          limit 1
        )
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
      and sh.shift_date >= current_date
  ), '[]'::jsonb);
end;
$$;

revoke execute
on function public.list_my_shift_cover_assignments()
from public, anon;

grant execute
on function public.list_my_shift_cover_assignments()
to authenticated;

-- =========================================================
-- USER: RANKED CANDIDATES FOR ONE ASSIGNMENT
-- IMPORTANT: availability_shifts has NO user_id.
-- Correct join is availability_shifts -> availabilities -> user_id.
-- =========================================================

create or replace function public.list_shift_cover_candidates(
  p_assignment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignment record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.shift_id,
    sa.user_id,
    sc.period_id,
    sc.status as schedule_status,
    sh.shift_date,
    sh.start_time,
    sh.end_time
  into v_assignment
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  join public.shifts sh
    on sh.id = sa.shift_id
  where sa.id = p_assignment_id
    and sa.user_id = auth.uid();

  if not found then
    raise exception 'Bạn không sở hữu phân công này';
  end if;

  if v_assignment.schedule_status <> 'PUBLISHED'::public.schedule_status then
    raise exception 'Chỉ ca trong lịch PUBLISHED mới có thể nhờ thay';
  end if;

  if v_assignment.shift_date < current_date then
    raise exception 'Không thể tạo yêu cầu thay cho ca đã qua';
  end if;

  if exists (
    select 1
    from public.shift_cover_requests r
    where r.assignment_id = p_assignment_id
      and r.status = 'PENDING'::public.shift_cover_status
  ) then
    return '[]'::jsonb;
  end if;

  return coalesce((
    with candidate_stats as (
      select
        p.id,
        p.full_name,
        p.email,
        p.gender,
        p.max_shifts_per_week,
        p.max_shifts_per_day,
        exists (
          select 1
          from public.availabilities av
          join public.availability_shifts avs
            on avs.availability_id = av.id
          where av.user_id = p.id
            and av.period_id = v_assignment.period_id
            and avs.shift_id = v_assignment.shift_id
        ) as registered_for_shift,
        (
          select count(*)::integer
          from public.schedule_assignments sa_week
          where sa_week.schedule_id = v_assignment.schedule_id
            and sa_week.user_id = p.id
        ) as week_assigned_count,
        (
          select count(*)::integer
          from public.schedule_assignments sa_day
          join public.shifts sh_day
            on sh_day.id = sa_day.shift_id
          where sa_day.schedule_id = v_assignment.schedule_id
            and sa_day.user_id = p.id
            and sh_day.shift_date = v_assignment.shift_date
        ) as day_assigned_count,
        (
          select count(*)::integer
          from public.availabilities av_count
          join public.availability_shifts avs_count
            on avs_count.availability_id = av_count.id
          where av_count.user_id = p.id
            and av_count.period_id = v_assignment.period_id
        ) as available_shift_count
      from public.profiles p
      where p.role = 'USER'::public.app_role
        and p.status = 'ACTIVE'::public.user_status
        and p.id <> auth.uid()
        and public.shift_cover_candidate_is_valid(p_assignment_id, p.id)
    ), scored as (
      select
        cs.*,
        least(
          100,
          greatest(
            0,
            (
              case when cs.registered_for_shift then 45 else 15 end
              + round(
                  (1 - cs.week_assigned_count::numeric / greatest(cs.max_shifts_per_week, 1)) * 25
                )::integer
              + round(
                  (1 - cs.day_assigned_count::numeric / greatest(cs.max_shifts_per_day, 1)) * 15
                )::integer
              + case when cs.available_shift_count > 0 then 5 else 0 end
            )
          )
        )::integer as priority_score
      from candidate_stats cs
    )
    select jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'full_name', s.full_name,
        'email', s.email,
        'display_name', coalesce(nullif(trim(s.full_name), ''), s.email),
        'gender', s.gender,
        'registered_for_shift', s.registered_for_shift,
        'week_assigned_count', s.week_assigned_count,
        'max_shifts_per_week', s.max_shifts_per_week,
        'day_assigned_count', s.day_assigned_count,
        'max_shifts_per_day', s.max_shifts_per_day,
        'available_shift_count', s.available_shift_count,
        'priority_score', s.priority_score
      )
      order by
        s.registered_for_shift desc,
        (s.week_assigned_count::numeric / greatest(s.max_shifts_per_week, 1)) asc,
        (s.day_assigned_count::numeric / greatest(s.max_shifts_per_day, 1)) asc,
        s.available_shift_count asc,
        s.priority_score desc,
        coalesce(nullif(trim(s.full_name), ''), s.email)
    )
    from scored s
  ), '[]'::jsonb);
end;
$$;

revoke execute
on function public.list_shift_cover_candidates(uuid)
from public, anon;

grant execute
on function public.list_shift_cover_candidates(uuid)
to authenticated;

-- =========================================================
-- USER: CREATE REQUEST
-- No schedule assignment is changed here.
-- =========================================================

create or replace function public.create_shift_cover_request_safe(
  p_assignment_id uuid,
  p_requested_user_id uuid,
  p_requester_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester public.profiles;
  v_assignment record;
  v_request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select p.*
  into v_requester
  from public.profiles p
  where p.id = auth.uid();

  if not found
     or v_requester.role <> 'USER'::public.app_role
     or v_requester.status <> 'ACTIVE'::public.user_status then
    raise exception 'Chỉ nhân viên ACTIVE mới có thể gửi yêu cầu thay ca';
  end if;

  select
    sa.id as assignment_id,
    sa.schedule_id,
    sa.shift_id,
    sa.user_id,
    sc.status as schedule_status,
    sh.shift_date
  into v_assignment
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  join public.shifts sh
    on sh.id = sa.shift_id
  where sa.id = p_assignment_id
    and sa.user_id = auth.uid()
  for update of sa;

  if not found then
    raise exception 'Bạn không sở hữu phân công này';
  end if;

  if v_assignment.schedule_status <> 'PUBLISHED'::public.schedule_status then
    raise exception 'Chỉ ca trong lịch PUBLISHED mới có thể nhờ thay';
  end if;

  if v_assignment.shift_date < current_date then
    raise exception 'Không thể tạo yêu cầu thay cho ca đã qua';
  end if;

  if exists (
    select 1
    from public.shift_cover_requests r
    where r.assignment_id = p_assignment_id
      and r.status = 'PENDING'::public.shift_cover_status
  ) then
    raise exception 'Ca này đã có yêu cầu thay ca đang chờ Admin duyệt';
  end if;

  if not public.shift_cover_candidate_is_valid(
    p_assignment_id,
    p_requested_user_id
  ) then
    raise exception 'Đồng nghiệp được chọn hiện không thể nhận ca này';
  end if;

  insert into public.shift_cover_requests (
    schedule_id,
    shift_id,
    assignment_id,
    requester_user_id,
    requested_user_id,
    requester_note
  )
  values (
    v_assignment.schedule_id,
    v_assignment.shift_id,
    p_assignment_id,
    auth.uid(),
    p_requested_user_id,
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
    v_requester.email,
    'CREATE_SHIFT_COVER_REQUEST',
    'SHIFT_COVER_REQUEST',
    v_request_id,
    jsonb_build_object(
      'assignment_id', p_assignment_id,
      'requested_user_id', p_requested_user_id
    )
  );

  return v_request_id;
end;
$$;

revoke execute
on function public.create_shift_cover_request_safe(uuid, uuid, text)
from public, anon;

grant execute
on function public.create_shift_cover_request_safe(uuid, uuid, text)
to authenticated;

-- =========================================================
-- SHARED REQUEST JSON
-- =========================================================

create or replace function public.list_my_shift_cover_requests()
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
          'id', requester.id,
          'full_name', requester.full_name,
          'email', requester.email
        ),
        'requested_user', jsonb_build_object(
          'id', requested.id,
          'full_name', requested.full_name,
          'email', requested.email
        ),
        'assignment', jsonb_build_object(
          'id', r.assignment_id,
          'shift_id', r.shift_id,
          'shift_date', sh.shift_date,
          'shift_name', sh.name,
          'start_time', sh.start_time,
          'end_time', sh.end_time
        )
      )
      order by r.created_at desc
    )
    from public.shift_cover_requests r
    join public.profiles requester
      on requester.id = r.requester_user_id
    join public.profiles requested
      on requested.id = r.requested_user_id
    join public.shifts sh
      on sh.id = r.shift_id
    where r.requester_user_id = auth.uid()
  ), '[]'::jsonb);
end;
$$;

revoke execute
on function public.list_my_shift_cover_requests()
from public, anon;

grant execute
on function public.list_my_shift_cover_requests()
to authenticated;

create or replace function public.cancel_shift_cover_request_safe(
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_cover_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select r.*
  into v_request
  from public.shift_cover_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Yêu cầu thay ca không tồn tại';
  end if;

  if v_request.requester_user_id <> auth.uid() then
    raise exception 'Bạn chỉ có thể hủy yêu cầu do mình tạo';
  end if;

  if v_request.status <> 'PENDING'::public.shift_cover_status then
    raise exception 'Chỉ yêu cầu đang chờ duyệt mới có thể bị hủy';
  end if;

  update public.shift_cover_requests
  set
    status = 'CANCELLED'::public.shift_cover_status,
    cancelled_at = now()
  where id = p_request_id;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id
  )
  values (
    auth.uid(),
    (select email from public.profiles where id = auth.uid()),
    'CANCEL_SHIFT_COVER_REQUEST',
    'SHIFT_COVER_REQUEST',
    p_request_id
  );

  return p_request_id;
end;
$$;

revoke execute
on function public.cancel_shift_cover_request_safe(uuid)
from public, anon;

grant execute
on function public.cancel_shift_cover_request_safe(uuid)
to authenticated;

-- =========================================================
-- ADMIN: LIST / COUNT
-- =========================================================

create or replace function public.get_pending_shift_cover_request_count()
returns bigint
language plpgsql
stable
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

  return (
    select count(*)
    from public.shift_cover_requests r
    where r.status = 'PENDING'::public.shift_cover_status
  );
end;
$$;

revoke execute
on function public.get_pending_shift_cover_request_count()
from public, anon;

grant execute
on function public.get_pending_shift_cover_request_count()
to authenticated;

create or replace function public.list_admin_shift_cover_requests()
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
          'id', requester.id,
          'full_name', requester.full_name,
          'email', requester.email
        ),
        'requested_user', jsonb_build_object(
          'id', requested.id,
          'full_name', requested.full_name,
          'email', requested.email
        ),
        'assignment', jsonb_build_object(
          'id', r.assignment_id,
          'shift_id', r.shift_id,
          'shift_date', sh.shift_date,
          'shift_name', sh.name,
          'start_time', sh.start_time,
          'end_time', sh.end_time
        )
      )
      order by
        case when r.status = 'PENDING'::public.shift_cover_status then 0 else 1 end,
        r.created_at desc
    )
    from public.shift_cover_requests r
    join public.profiles requester
      on requester.id = r.requester_user_id
    join public.profiles requested
      on requested.id = r.requested_user_id
    join public.shifts sh
      on sh.id = r.shift_id
  ), '[]'::jsonb);
end;
$$;

revoke execute
on function public.list_admin_shift_cover_requests()
from public, anon;

grant execute
on function public.list_admin_shift_cover_requests()
to authenticated;

-- =========================================================
-- ADMIN: APPROVE
-- Revalidate at approval time and then transfer assignment A -> B.
-- =========================================================

create or replace function public.approve_shift_cover_request_safe(
  p_request_id uuid,
  p_admin_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_cover_requests;
  v_assignment public.schedule_assignments;
  v_actor_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select r.*
  into v_request
  from public.shift_cover_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Yêu cầu thay ca không tồn tại';
  end if;

  if v_request.status <> 'PENDING'::public.shift_cover_status then
    raise exception 'Chỉ yêu cầu đang chờ duyệt mới có thể được duyệt';
  end if;

  select sa.*
  into v_assignment
  from public.schedule_assignments sa
  join public.schedules sc
    on sc.id = sa.schedule_id
  where sa.id = v_request.assignment_id
    and sa.schedule_id = v_request.schedule_id
    and sa.shift_id = v_request.shift_id
    and sc.status = 'PUBLISHED'::public.schedule_status
  for update of sa;

  if not found then
    raise exception 'Phân công gốc không còn tồn tại trong lịch PUBLISHED';
  end if;

  if v_assignment.user_id <> v_request.requester_user_id then
    raise exception 'Ca này đã được thay đổi từ lúc yêu cầu được tạo';
  end if;

  if not public.shift_cover_candidate_is_valid(
    v_request.assignment_id,
    v_request.requested_user_id
  ) then
    raise exception 'Đồng nghiệp được chọn không còn đủ điều kiện nhận ca';
  end if;

  update public.schedule_assignments
  set
    user_id = v_request.requested_user_id,
    source = 'TRANSFER'::public.assignment_source
  where id = v_request.assignment_id;

  update public.shift_cover_requests
  set
    status = 'APPROVED'::public.shift_cover_status,
    admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
    approved_by = auth.uid(),
    approved_at = now()
  where id = p_request_id;

  select email
  into v_actor_email
  from public.profiles
  where id = auth.uid();

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data,
    metadata
  )
  values (
    auth.uid(),
    v_actor_email,
    'APPROVE_SHIFT_COVER_REQUEST',
    'SHIFT_COVER_REQUEST',
    p_request_id,
    jsonb_build_object(
      'assignment_id', v_request.assignment_id,
      'user_id', v_request.requester_user_id
    ),
    jsonb_build_object(
      'assignment_id', v_request.assignment_id,
      'user_id', v_request.requested_user_id,
      'source', 'TRANSFER'
    ),
    jsonb_build_object(
      'schedule_id', v_request.schedule_id,
      'shift_id', v_request.shift_id
    )
  );

  return p_request_id;
end;
$$;

revoke execute
on function public.approve_shift_cover_request_safe(uuid, text)
from public, anon;

grant execute
on function public.approve_shift_cover_request_safe(uuid, text)
to authenticated;

create or replace function public.reject_shift_cover_request_safe(
  p_request_id uuid,
  p_admin_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.shift_cover_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  select r.*
  into v_request
  from public.shift_cover_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Yêu cầu thay ca không tồn tại';
  end if;

  if v_request.status <> 'PENDING'::public.shift_cover_status then
    raise exception 'Chỉ yêu cầu đang chờ duyệt mới có thể bị từ chối';
  end if;

  update public.shift_cover_requests
  set
    status = 'REJECTED'::public.shift_cover_status,
    admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
    rejected_by = auth.uid(),
    rejected_at = now()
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
    'REJECT_SHIFT_COVER_REQUEST',
    'SHIFT_COVER_REQUEST',
    p_request_id,
    jsonb_build_object(
      'assignment_id', v_request.assignment_id,
      'requested_user_id', v_request.requested_user_id
    )
  );

  return p_request_id;
end;
$$;

revoke execute
on function public.reject_shift_cover_request_safe(uuid, text)
from public, anon;

grant execute
on function public.reject_shift_cover_request_safe(uuid, text)
to authenticated;

-- =========================================================
-- REALTIME ADMIN NOTIFICATION
-- =========================================================

do $$
begin
  if exists (
    select 1
    from pg_catalog.pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shift_cover_requests'
  ) then
    alter publication supabase_realtime
      add table public.shift_cover_requests;
  end if;
end;
$$;

notify pgrst, 'reload schema';
