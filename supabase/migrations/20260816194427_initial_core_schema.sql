-- =========================================================
-- SHIFT SCHEDULER - INITIAL CORE SCHEMA
-- =========================================================

create extension if not exists pgcrypto;

-- =========================================================
-- ENUMS
-- =========================================================

create type public.app_role as enum (
  'ADMIN',
  'USER'
);

create type public.app_gender as enum (
  'MALE',
  'FEMALE'
);

create type public.user_status as enum (
  'ACTIVE',
  'INACTIVE'
);

create type public.scheduling_period_status as enum (
  'OPEN',
  'REGISTRATION_CLOSED',
  'GENERATING',
  'DRAFT',
  'APPROVED',
  'PUBLISHED'
);

create type public.schedule_status as enum (
  'DRAFT',
  'APPROVED',
  'PUBLISHED'
);

create type public.assignment_source as enum (
  'AUTO',
  'MANUAL',
  'TRANSFER',
  'SWAP'
);

-- =========================================================
-- COMMON UPDATED_AT FUNCTION
-- =========================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =========================================================
-- PROFILES
-- 1:1 with auth.users
-- =========================================================

create table public.profiles (
  id uuid primary key
    references auth.users(id)
    on delete cascade,

  email text not null unique,

  full_name text,

  gender public.app_gender,

  role public.app_role
    not null
    default 'USER',

  status public.user_status
    not null
    default 'ACTIVE',

  max_shifts_per_week integer
    not null
    default 5
    check (max_shifts_per_week > 0),

  max_shifts_per_day integer
    not null
    default 1
    check (max_shifts_per_day > 0),

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

-- =========================================================
-- AUTO CREATE PROFILE WHEN AUTH USER IS CREATED
-- =========================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id,
    email,
    full_name,
    gender
  )
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',

    case
      when lower(
        coalesce(
          new.raw_user_meta_data ->> 'gender',
          ''
        )
      ) = 'male'
      then 'MALE'::public.app_gender

      when lower(
        coalesce(
          new.raw_user_meta_data ->> 'gender',
          ''
        )
      ) = 'female'
      then 'FEMALE'::public.app_gender

      else null
    end
  );

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- =========================================================
-- SCHEDULING PERIODS
-- =========================================================

create table public.scheduling_periods (
  id uuid primary key
    default gen_random_uuid(),

  name text not null,

  start_date date not null,

  end_date date not null,

  registration_deadline timestamptz not null,

  status public.scheduling_period_status
    not null
    default 'OPEN',

  created_by uuid
    references public.profiles(id),

  published_at timestamptz,

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now(),

  constraint scheduling_period_valid_dates
    check (start_date <= end_date)
);

create trigger scheduling_periods_set_updated_at
before update on public.scheduling_periods
for each row
execute function public.set_updated_at();

create index scheduling_periods_status_idx
on public.scheduling_periods(status);

create index scheduling_periods_start_date_idx
on public.scheduling_periods(start_date);
-- =========================================================
-- SHIFTS
-- =========================================================

create table public.shifts (
  id uuid primary key
    default gen_random_uuid(),

  period_id uuid not null
    references public.scheduling_periods(id)
    on delete cascade,

  shift_date date not null,

  name text not null,

  start_time time not null,

  end_time time not null,

  required_workers integer
    not null
    check (required_workers > 0),

  min_male integer
    not null
    default 1
    check (min_male >= 0),

  min_female integer
    not null
    default 1
    check (min_female >= 0),

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now(),

  constraint shifts_valid_time
    check (start_time < end_time),

  constraint shifts_valid_gender_requirement
    check (
      min_male + min_female <= required_workers
    )
);

create trigger shifts_set_updated_at
before update on public.shifts
for each row
execute function public.set_updated_at();

create index shifts_period_id_idx
on public.shifts(period_id);

create index shifts_date_idx
on public.shifts(shift_date);

-- =========================================================
-- AVAILABILITIES
-- =========================================================

create table public.availabilities (
  id uuid primary key
    default gen_random_uuid(),

  period_id uuid not null
    references public.scheduling_periods(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  submitted_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now(),

  constraint availability_unique_user_period
    unique (period_id, user_id)
);

create trigger availabilities_set_updated_at
before update on public.availabilities
for each row
execute function public.set_updated_at();

create index availabilities_period_id_idx
on public.availabilities(period_id);

create index availabilities_user_id_idx
on public.availabilities(user_id);


-- =========================================================
-- AVAILABILITY SHIFTS
-- =========================================================

create table public.availability_shifts (
  availability_id uuid not null
    references public.availabilities(id)
    on delete cascade,

  shift_id uuid not null
    references public.shifts(id)
    on delete cascade,

  created_at timestamptz
    not null
    default now(),

  primary key (
    availability_id,
    shift_id
  )
);

create index availability_shifts_shift_id_idx
on public.availability_shifts(shift_id);

-- =========================================================
-- SCHEDULES
-- =========================================================

create table public.schedules (
  id uuid primary key
    default gen_random_uuid(),

  period_id uuid not null unique
    references public.scheduling_periods(id)
    on delete cascade,

  status public.schedule_status
    not null
    default 'DRAFT',

  generated_at timestamptz,

  approved_by uuid
    references public.profiles(id),

  approved_at timestamptz,

  published_by uuid
    references public.profiles(id),

  published_at timestamptz,

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()
);

create trigger schedules_set_updated_at
before update on public.schedules
for each row
execute function public.set_updated_at();

-- =========================================================
-- SCHEDULE ASSIGNMENTS
-- =========================================================

create table public.schedule_assignments (
  id uuid primary key
    default gen_random_uuid(),

  schedule_id uuid not null
    references public.schedules(id)
    on delete cascade,

  shift_id uuid not null
    references public.shifts(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id),

  source public.assignment_source
    not null
    default 'AUTO',

  created_at timestamptz
    not null
    default now(),

  constraint assignment_unique
    unique (
      schedule_id,
      shift_id,
      user_id
    )
);

create index schedule_assignments_schedule_idx
on public.schedule_assignments(schedule_id);

create index schedule_assignments_shift_idx
on public.schedule_assignments(shift_id);

create index schedule_assignments_user_idx
on public.schedule_assignments(user_id);

-- =========================================================
-- AUTHORIZATION HELPERS
-- =========================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'ADMIN'::public.app_role
      and p.status = 'ACTIVE'::public.user_status
  );
$$;

revoke all
on function public.is_admin()
from public;

grant execute
on function public.is_admin()
to authenticated;

-- =========================================================
-- ENABLE RLS
-- =========================================================

alter table public.profiles
enable row level security;

alter table public.scheduling_periods
enable row level security;

alter table public.shifts
enable row level security;

alter table public.availabilities
enable row level security;

alter table public.availability_shifts
enable row level security;

alter table public.schedules
enable row level security;

alter table public.schedule_assignments
enable row level security;

-- =========================================================
-- ENABLE RLS
-- =========================================================

alter table public.profiles
enable row level security;

alter table public.scheduling_periods
enable row level security;

alter table public.shifts
enable row level security;

alter table public.availabilities
enable row level security;

alter table public.availability_shifts
enable row level security;

alter table public.schedules
enable row level security;

alter table public.schedule_assignments
enable row level security;

create policy "period_select"
on public.scheduling_periods
for select
to authenticated
using (true);

create policy "period_admin_insert"
on public.scheduling_periods
for insert
to authenticated
with check (
  (select public.is_admin())
);

create policy "period_admin_update"
on public.scheduling_periods
for update
to authenticated
using (
  (select public.is_admin())
)
with check (
  (select public.is_admin())
);

create policy "period_admin_delete"
on public.scheduling_periods
for delete
to authenticated
using (
  (select public.is_admin())
);

create policy "shift_select"
on public.shifts
for select
to authenticated
using (true);

create policy "shift_admin_insert"
on public.shifts
for insert
to authenticated
with check (
  (select public.is_admin())
);

create policy "shift_admin_update"
on public.shifts
for update
to authenticated
using (
  (select public.is_admin())
)
with check (
  (select public.is_admin())
);

create policy "shift_admin_delete"
on public.shifts
for delete
to authenticated
using (
  (select public.is_admin())
);

create policy "availability_select"
on public.availabilities
for select
to authenticated
using (
  user_id = (select auth.uid())
  or
  (select public.is_admin())
);

create policy "availability_insert"
on public.availabilities
for insert
to authenticated
with check (
  (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.scheduling_periods p
      where p.id = period_id
        and p.status = 'OPEN'
        and now() <= p.registration_deadline
    )
  )
  or
  (select public.is_admin())
);

create policy "availability_update"
on public.availabilities
for update
to authenticated
using (
  user_id = (select auth.uid())
  or
  (select public.is_admin())
)
with check (
  (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.scheduling_periods p
      where p.id = period_id
        and p.status = 'OPEN'
        and now() <= p.registration_deadline
    )
  )
  or
  (select public.is_admin())
);

create policy "availability_delete"
on public.availabilities
for delete
to authenticated
using (
  (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.scheduling_periods p
      where p.id = period_id
        and p.status = 'OPEN'
        and now() <= p.registration_deadline
    )
  )
  or
  (select public.is_admin())
);

create policy "availability_shift_select"
on public.availability_shifts
for select
to authenticated
using (
  exists (
    select 1
    from public.availabilities a
    where a.id = availability_id
      and (
        a.user_id = (select auth.uid())
        or
        (select public.is_admin())
      )
  )
);

create policy "availability_shift_insert"
on public.availability_shifts
for insert
to authenticated
with check (
  exists (
    select 1
    from public.availabilities a
    join public.scheduling_periods p
      on p.id = a.period_id
    where a.id = availability_id
      and (
        (
          a.user_id = (select auth.uid())
          and p.status = 'OPEN'
          and now() <= p.registration_deadline
        )
        or
        (select public.is_admin())
      )
  )
);

create policy "availability_shift_delete"
on public.availability_shifts
for delete
to authenticated
using (
  exists (
    select 1
    from public.availabilities a
    join public.scheduling_periods p
      on p.id = a.period_id
    where a.id = availability_id
      and (
        (
          a.user_id = (select auth.uid())
          and p.status = 'OPEN'
          and now() <= p.registration_deadline
        )
        or
        (select public.is_admin())
      )
  )
);





create policy "schedule_admin_select"
on public.schedules
for select
to authenticated
using (
  (select public.is_admin())
);

create policy "schedule_user_published_select"
on public.schedules
for select
to authenticated
using (
  status = 'PUBLISHED'
);

create policy "schedule_admin_all"
on public.schedules
for all
to authenticated
using (
  (select public.is_admin())
)
with check (
  (select public.is_admin())
);

grant select, update
on public.profiles
to authenticated;

grant select, insert, update, delete
on public.scheduling_periods
to authenticated;

grant select, insert, update, delete
on public.shifts
to authenticated;

grant select, insert, update, delete
on public.availabilities
to authenticated;

grant select, insert, delete
on public.availability_shifts
to authenticated;

grant select, insert, update, delete
on public.schedules
to authenticated;

grant select, insert, update, delete
on public.schedule_assignments
to authenticated;