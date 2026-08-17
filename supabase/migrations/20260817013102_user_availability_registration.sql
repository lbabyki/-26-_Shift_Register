-- =========================================================
-- USER AVAILABILITY REGISTRATION
-- Atomic submit/update of one user's availability for a period.
-- =========================================================

create or replace function public.submit_my_availability(
  p_period_id uuid,
  p_shift_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_profile public.profiles;
  v_period public.scheduling_periods;
  v_availability_id uuid;
  v_submitted_at timestamptz;
  v_selected_count integer;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.*
  into v_profile
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'User profile not found';
  end if;

  if v_profile.role <> 'USER'::public.app_role then
    raise exception 'Only regular users can submit availability';
  end if;

  if v_profile.status <> 'ACTIVE'::public.user_status then
    raise exception 'Only active users can submit availability';
  end if;

  -- Khóa row period trong lúc submit để tránh race
  -- với thao tác Admin đóng đăng ký.
  select p.*
  into v_period
  from public.scheduling_periods p
  where p.id = p_period_id
  for update;

  if not found then
    raise exception 'Scheduling period not found';
  end if;

  if v_period.status <> 'OPEN'::public.scheduling_period_status then
    raise exception 'Scheduling period is not open for registration';
  end if;

  if now() > v_period.registration_deadline then
    raise exception 'Registration deadline has passed';
  end if;

  -- Tất cả shift gửi lên phải tồn tại
  -- và thuộc đúng period.
  if exists (
    select 1
    from (
      select distinct unnest(
        coalesce(
          p_shift_ids,
          '{}'::uuid[]
        )
      ) as shift_id
    ) requested
    left join public.shifts s
      on s.id = requested.shift_id
    where s.id is null
      or s.period_id <> p_period_id
  ) then
    raise exception
      'One or more shifts do not belong to the scheduling period';
  end if;

  -- 1 user / 1 period chỉ có 1 availability.
  insert into public.availabilities (
    period_id,
    user_id,
    submitted_at
  )
  values (
    p_period_id,
    v_user_id,
    now()
  )
  on conflict (
    period_id,
    user_id
  )
  do update set
    submitted_at = excluded.submitted_at
  returning
    id,
    submitted_at
  into
    v_availability_id,
    v_submitted_at;

  -- Thay toàn bộ lựa chọn cũ bằng lựa chọn mới.
  delete
  from public.availability_shifts
  where availability_id = v_availability_id;

  insert into public.availability_shifts (
    availability_id,
    shift_id
  )
  select
    v_availability_id,
    requested.shift_id
  from (
    select distinct unnest(
      coalesce(
        p_shift_ids,
        '{}'::uuid[]
      )
    ) as shift_id
  ) requested;

  select count(*)::integer
  into v_selected_count
  from public.availability_shifts a_s
  where a_s.availability_id =
    v_availability_id;

  return jsonb_build_object(
    'availability_id',
    v_availability_id,

    'period_id',
    p_period_id,

    'selected_count',
    v_selected_count,

    'submitted_at',
    v_submitted_at
  );
end;
$$;

revoke execute
on function public.submit_my_availability(
  uuid,
  uuid[]
)
from public;

revoke execute
on function public.submit_my_availability(
  uuid,
  uuid[]
)
from anon;

grant execute
on function public.submit_my_availability(
  uuid,
  uuid[]
)
to authenticated;