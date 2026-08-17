-- =========================================================
-- SHIFT SCHEDULER - SHIFT MANAGEMENT RULES
-- =========================================================


-- =========================================================
-- 1. Mỗi ca bắt buộc có ít nhất 1 nam + 1 nữ
-- =========================================================

alter table public.shifts
drop constraint if exists shifts_valid_gender_requirement;

alter table public.shifts
drop constraint if exists shifts_minimum_gender_requirement;

alter table public.shifts
add constraint shifts_minimum_gender_requirement
check (
  min_male >= 1
  and min_female >= 1
  and min_male + min_female <= required_workers
);


-- =========================================================
-- 2. Không tạo trùng cùng ngày + cùng giờ trong một kỳ
-- =========================================================

create unique index if not exists
shifts_unique_period_date_time_idx
on public.shifts (
  period_id,
  shift_date,
  start_time,
  end_time
);


-- =========================================================
-- 3. SAFE DELETE
-- =========================================================

create or replace function public.delete_shift_safe(
  p_shift_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_period_status public.scheduling_period_status;
begin

  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;


  select s.*
  into v_shift
  from public.shifts s
  where s.id = p_shift_id;

  if not found then
    raise exception 'Shift not found';
  end if;


  select p.status
  into v_period_status
  from public.scheduling_periods p
  where p.id = v_shift.period_id;


  if v_period_status not in (
    'OPEN',
    'REGISTRATION_CLOSED'
  ) then
    raise exception
      'Shift cannot be deleted after scheduling has started';
  end if;


  -- User đã chọn ca này thì không cho xóa.
  if exists (
    select 1
    from public.availability_shifts a
    where a.shift_id = p_shift_id
  ) then
    raise exception
      'Shift already has user registrations';
  end if;


  -- Ca đã được phân vào schedule thì không cho xóa.
  if exists (
    select 1
    from public.schedule_assignments sa
    where sa.shift_id = p_shift_id
  ) then
    raise exception
      'Shift already has schedule assignments';
  end if;


  delete
  from public.shifts
  where id = p_shift_id;

end;
$$;


revoke execute
on function public.delete_shift_safe(uuid)
from public;

revoke execute
on function public.delete_shift_safe(uuid)
from anon;

grant execute
on function public.delete_shift_safe(uuid)
to authenticated;


-- =========================================================
-- 4. SAFE UPDATE CHECK
-- Không sửa cấu trúc ca sau khi user đã đăng ký ca đó.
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
    'OPEN',
    'REGISTRATION_CLOSED'
  ) then
    raise exception
      'Shift cannot be updated after scheduling has started';
  end if;


  if p_shift_date < v_period.start_date
     or p_shift_date > v_period.end_date then
    raise exception
      'Shift date must be inside scheduling period';
  end if;


  if p_start_time >= p_end_time then
    raise exception
      'Shift start time must be before end time';
  end if;


  if p_min_male < 1 or p_min_female < 1 then
    raise exception
      'Shift requires at least one male and one female';
  end if;


  if p_min_male + p_min_female > p_required_workers then
    raise exception
      'Gender requirements exceed required workers';
  end if;


  if exists (
    select 1
    from public.availability_shifts a
    where a.shift_id = p_shift_id
  ) then
    raise exception
      'Shift cannot be edited because users already registered for it';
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
  returning *
  into v_shift;


  return v_shift;

end;
$$;


revoke execute
on function public.update_shift_safe(
  uuid,
  date,
  text,
  time,
  time,
  integer,
  integer,
  integer
)
from public;

revoke execute
on function public.update_shift_safe(
  uuid,
  date,
  text,
  time,
  time,
  integer,
  integer,
  integer
)
from anon;

grant execute
on function public.update_shift_safe(
  uuid,
  date,
  text,
  time,
  time,
  integer,
  integer,
  integer
)
to authenticated;