-- =========================================================
-- PERIOD CREATION SOURCE
-- =========================================================

alter table public.scheduling_periods
add column if not exists creation_source text
not null
default 'MANUAL'
check (creation_source in ('MANUAL', 'AUTO'));


-- =========================================================
-- AUTO PERIOD CONFIG
-- Chỉ có đúng 1 row config
-- =========================================================

create table public.scheduling_period_config (
  id smallint primary key
    default 1
    check (id = 1),

  auto_create_enabled boolean
    not null
    default false,

  -- Tạo kỳ trước ngày bắt đầu bao nhiêu ngày
  create_days_before_start integer
    not null
    default 7
    check (
      create_days_before_start >= 1
      and create_days_before_start <= 28
    ),

  -- Deadline trước ngày bắt đầu bao nhiêu ngày
  deadline_days_before_start integer
    not null
    default 2
    check (
      deadline_days_before_start >= 0
      and deadline_days_before_start <= 27
    ),

  deadline_time time
    not null
    default '23:59',

  timezone text
    not null
    default 'Asia/Ho_Chi_Minh',

  updated_by uuid
    references public.profiles(id)
    on delete set null,

  updated_at timestamptz
    not null
    default now(),

  constraint period_config_valid_deadline
  check (
    deadline_days_before_start
    < create_days_before_start
  )
);


insert into public.scheduling_period_config (
  id
)
values (1)
on conflict (id) do nothing;


-- =========================================================
-- UPDATED_AT
-- =========================================================

create trigger scheduling_period_config_set_updated_at
before update
on public.scheduling_period_config
for each row
execute function public.set_updated_at();


-- =========================================================
-- RLS
-- =========================================================

alter table public.scheduling_period_config
enable row level security;


create policy "period_config_admin_select"
on public.scheduling_period_config
for select
to authenticated
using (
  (select public.is_admin())
);


create policy "period_config_admin_update"
on public.scheduling_period_config
for update
to authenticated
using (
  (select public.is_admin())
)
with check (
  (select public.is_admin())
);


grant select, update
on public.scheduling_period_config
to authenticated;

create or replace function private.auto_create_scheduling_periods()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config public.scheduling_period_config;

  v_today date;
  v_next_monday date;

  v_start_date date;
  v_end_date date;

  v_deadline_local timestamp;
  v_deadline timestamptz;

  v_days_until integer;

  i integer;
begin

  select *
  into v_config
  from public.scheduling_period_config
  where id = 1;

  if not found then
    return;
  end if;

  if not v_config.auto_create_enabled then
    return;
  end if;


  -- Ngày hiện tại theo timezone hệ thống
  v_today :=
    (now() at time zone v_config.timezone)::date;


  -- Tìm thứ 2 tiếp theo.
  --
  -- Nếu hôm nay là thứ 2:
  -- lấy thứ 2 tuần sau, không lấy hôm nay.
  v_next_monday :=
    v_today +
    case
      when extract(isodow from v_today)::integer = 1
        then 7
      else
        8 - extract(isodow from v_today)::integer
    end;


  /*
   * Kiểm tra một số tuần tiếp theo.
   *
   * Ví dụ config = 7 ngày:
   * chỉ tuần kế tiếp nằm trong phạm vi.
   *
   * Config = 14 ngày:
   * có thể chuẩn bị sớm hơn.
   */
  for i in 0..4 loop

    v_start_date :=
      v_next_monday + (i * 7);

    v_days_until :=
      v_start_date - v_today;


    if v_days_until >
       v_config.create_days_before_start
    then
      exit;
    end if;


    v_end_date :=
      v_start_date + 6;


    -- Nếu kỳ đã tồn tại thì bỏ qua.
    if exists (
      select 1
      from public.scheduling_periods p
      where p.start_date = v_start_date
        and p.end_date = v_end_date
    ) then
      continue;
    end if;


    -- Deadline local
    v_deadline_local :=
      (
        v_start_date
        - v_config.deadline_days_before_start
      )::timestamp
      + v_config.deadline_time;


    -- Convert timezone local -> timestamptz
    v_deadline :=
      v_deadline_local
      at time zone v_config.timezone;


    /*
     * Nếu hệ thống bị trễ quá mức và deadline
     * đã qua thì không tự tạo kỳ.
     *
     * Admin vẫn có thể tạo thủ công.
     */
    if v_deadline <= now() then
      continue;
    end if;


    insert into public.scheduling_periods (
      name,
      start_date,
      end_date,
      registration_deadline,
      status,
      created_by,
      creation_source
    )
    values (
      to_char(
        v_start_date,
        'DD/MM/YYYY'
      )
      ||
      ' - '
      ||
      to_char(
        v_end_date,
        'DD/MM/YYYY'
      ),

      v_start_date,
      v_end_date,
      v_deadline,

      'OPEN',
      null,
      'AUTO'
    )
    on conflict (
      start_date,
      end_date
    )
    do nothing;

  end loop;

end;
$$;
create extension if not exists pg_cron;
select cron.schedule(
  'auto-create-scheduling-periods',

  '0 * * * *',

  $$
    select private.auto_create_scheduling_periods();
  $$
);