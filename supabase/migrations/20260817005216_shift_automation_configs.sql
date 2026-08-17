-- =========================================================
-- SHIFT AUTOMATION CONFIG
-- Mỗi row = một loại ca tự động
-- =========================================================

create table public.shift_automation_configs (
  id uuid primary key
    default gen_random_uuid(),

  name text not null,

  enabled boolean
    not null
    default true,

  start_time time
    not null,

  end_time time
    not null,

  required_workers integer
    not null
    check (
      required_workers >= 2
    ),

  min_male integer
    not null
    default 1
    check (
      min_male >= 1
    ),

  min_female integer
    not null
    default 1
    check (
      min_female >= 1
    ),

  -- ISO weekday:
  -- 1 = Monday
  -- ...
  -- 7 = Sunday
  weekdays smallint[]
    not null
    default array[1,2,3,4,5,6,7]::smallint[],

  sort_order integer
    not null
    default 0,

  created_by uuid
    references public.profiles(id)
    on delete set null,

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now(),

  constraint shift_automation_valid_time
  check (
    start_time < end_time
  ),

  constraint shift_automation_gender_requirement
  check (
    min_male + min_female
    <= required_workers
  ),

  constraint shift_automation_weekdays
  check (
    weekdays <@ array[1,2,3,4,5,6,7]::smallint[]
  )
);


create trigger shift_automation_configs_set_updated_at
before update
on public.shift_automation_configs
for each row
execute function public.set_updated_at();


-- =========================================================
-- SHIFTS - thêm nguồn sinh
-- =========================================================

alter table public.shifts
add column if not exists
creation_source text
not null
default 'MANUAL'
check (
  creation_source in (
    'MANUAL',
    'AUTO'
  )
);


alter table public.shifts
add column if not exists
automation_config_id uuid
references public.shift_automation_configs(id)
on delete set null;


create index if not exists
shifts_automation_config_idx
on public.shifts(automation_config_id);


-- =========================================================
-- Tránh automation tạo cùng một ca nhiều lần
-- =========================================================

create unique index if not exists
shifts_auto_unique_idx
on public.shifts (
  period_id,
  shift_date,
  automation_config_id
)
where automation_config_id is not null;


-- =========================================================
-- RLS
-- =========================================================

alter table public.shift_automation_configs
enable row level security;


create policy "shift_automation_admin_select"
on public.shift_automation_configs
for select
to authenticated
using (
  (select public.is_admin())
);


create policy "shift_automation_admin_insert"
on public.shift_automation_configs
for insert
to authenticated
with check (
  (select public.is_admin())
);


create policy "shift_automation_admin_update"
on public.shift_automation_configs
for update
to authenticated
using (
  (select public.is_admin())
)
with check (
  (select public.is_admin())
);


create policy "shift_automation_admin_delete"
on public.shift_automation_configs
for delete
to authenticated
using (
  (select public.is_admin())
);


grant
  select,
  insert,
  update,
  delete
on public.shift_automation_configs
to authenticated;

create or replace function private.apply_shift_automation(
  p_period_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.scheduling_periods;

  v_config public.shift_automation_configs;

  v_date date;

  v_created integer := 0;
begin

  select *
  into v_period
  from public.scheduling_periods
  where id = p_period_id;

  if not found then
    raise exception
      'Scheduling period not found';
  end if;


  /*
   * Chỉ sinh ca cho period OPEN.
   */
  if v_period.status <> 'OPEN' then
    return 0;
  end if;


  for v_config in
    select *
    from public.shift_automation_configs
    where enabled = true
    order by
      sort_order,
      start_time
  loop

    v_date :=
      v_period.start_date;


    while
      v_date <= v_period.end_date
    loop

      /*
       * ISO weekday:
       * Monday = 1
       * Sunday = 7
       */
      if
        extract(
          isodow
          from v_date
        )::integer
        = any(v_config.weekdays)
      then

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
        values (
          v_period.id,
          v_date,

          v_config.name,

          v_config.start_time,
          v_config.end_time,

          v_config.required_workers,

          v_config.min_male,
          v_config.min_female,

          'AUTO',
          v_config.id
        )
        on conflict (
          period_id,
          shift_date,
          automation_config_id
        )
        where
          automation_config_id
          is not null
        do nothing;


        if found then
          v_created :=
            v_created + 1;
        end if;

      end if;


      v_date :=
        v_date + 1;

    end loop;

  end loop;


  return v_created;

end;
$$;
create or replace function public.apply_shift_automation_to_latest_period()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_period_id uuid;
begin

  if auth.uid() is null then
    raise exception
      'Authentication required';
  end if;


  if not public.is_admin() then
    raise exception
      'Admin permission required';
  end if;


  /*
   * Lấy kỳ OPEN mới nhất
   * có ngày kết thúc chưa qua.
   */
  select p.id
  into v_period_id
  from public.scheduling_periods p
  where
    p.status = 'OPEN'
    and p.end_date >= current_date
  order by
    p.start_date desc
  limit 1;


  if v_period_id is null then
    raise exception
      'No open scheduling period found';
  end if;


  return
    private.apply_shift_automation(
      v_period_id
    );

end;
$$;


revoke execute
on function public.apply_shift_automation_to_latest_period()
from public;

revoke execute
on function public.apply_shift_automation_to_latest_period()
from anon;

grant execute
on function public.apply_shift_automation_to_latest_period()
to authenticated;

create or replace function private.handle_new_period_shift_automation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

  if NEW.status = 'OPEN' then

    perform
      private.apply_shift_automation(
        NEW.id
      );

  end if;


  return NEW;

end;
$$;


create trigger scheduling_period_auto_create_shifts
after insert
on public.scheduling_periods
for each row
execute function private.handle_new_period_shift_automation();