-- =========================================================
-- OWNER / ADMIN / USER HIERARCHY + PASSWORD SECURITY METADATA
-- =========================================================
-- IMPORTANT:
-- - Actual passwords remain exclusively in Supabase Auth as hashes.
-- - This migration deliberately does NOT store plaintext/reversible passwords
--   and does NOT copy auth.users.encrypted_password.
-- - account_password_security stores security metadata only.
-- =========================================================

-- ---------------------------------------------------------
-- 1. ROLE HELPERS
-- ---------------------------------------------------------

create or replace function public.is_owner()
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
      and p.role = 'OWNER'::public.app_role
      and p.status = 'ACTIVE'::public.user_status
  );
$$;

revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- OWNER inherits every existing operational ADMIN capability.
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
      and p.role in (
        'OWNER'::public.app_role,
        'ADMIN'::public.app_role
      )
      and p.status = 'ACTIVE'::public.user_status
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------
-- 2. SAFE BOOTSTRAP
-- ---------------------------------------------------------
-- The project currently uses one administrator account. If there is exactly
-- one ADMIN and no OWNER, promote that sole ADMIN automatically. If there are
-- multiple ADMIN accounts, do nothing so ownership is never guessed.

do $$
declare
  v_owner_count integer;
  v_admin_count integer;
begin
  select count(*)::integer
  into v_owner_count
  from public.profiles
  where role = 'OWNER'::public.app_role;

  select count(*)::integer
  into v_admin_count
  from public.profiles
  where role = 'ADMIN'::public.app_role;

  if v_owner_count = 0 and v_admin_count = 1 then
    update public.profiles
    set role = 'OWNER'::public.app_role
    where role = 'ADMIN'::public.app_role;
  end if;
end;
$$;

-- ---------------------------------------------------------
-- 3. OWNER-ONLY PASSWORD SECURITY METADATA
-- ---------------------------------------------------------

create table if not exists public.account_password_security (
  user_id uuid primary key
    references public.profiles(id)
    on delete cascade,

  last_password_changed_at timestamptz,

  last_changed_by uuid
    references public.profiles(id)
    on delete set null,

  last_change_source text
    not null
    default 'UNKNOWN'
    check (
      last_change_source in (
        'UNKNOWN',
        'ACCOUNT_CREATED',
        'SELF_CHANGE',
        'RECOVERY',
        'ADMIN_RESET',
        'OWNER_RESET'
      )
    ),

  reset_count integer
    not null
    default 0
    check (reset_count >= 0),

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()
);

alter table public.account_password_security
enable row level security;

drop policy if exists "account_password_security_owner_select"
on public.account_password_security;

create policy "account_password_security_owner_select"
on public.account_password_security
for select
to authenticated
using ((select public.is_owner()));

revoke all
on table public.account_password_security
from public, anon, authenticated;

grant select
on table public.account_password_security
to authenticated;

-- Use the existing updated_at helper.
drop trigger if exists account_password_security_set_updated_at
on public.account_password_security;

create trigger account_password_security_set_updated_at
before update on public.account_password_security
for each row
execute function public.set_updated_at();

-- Add metadata rows for existing accounts without pretending we know when
-- their current password was last changed.
insert into public.account_password_security (
  user_id,
  last_password_changed_at,
  last_changed_by,
  last_change_source,
  reset_count
)
select
  p.id,
  null,
  null,
  'UNKNOWN',
  0
from public.profiles p
on conflict (user_id) do nothing;

-- ---------------------------------------------------------
-- 4. RECORD SELF PASSWORD CHANGES
-- ---------------------------------------------------------
-- Called only after Supabase Auth has successfully changed the password.
-- This records metadata; it never receives/stores the password itself.

create or replace function public.record_my_password_change(
  p_source text default 'SELF_CHANGE'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_source text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select p.*
  into v_profile
  from public.profiles p
  where p.id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;

  if v_profile.status <> 'ACTIVE'::public.user_status then
    raise exception 'Only ACTIVE accounts can update password metadata';
  end if;

  v_source := upper(trim(coalesce(p_source, 'SELF_CHANGE')));

  if v_source not in ('SELF_CHANGE', 'RECOVERY') then
    v_source := 'SELF_CHANGE';
  end if;

  insert into public.account_password_security (
    user_id,
    last_password_changed_at,
    last_changed_by,
    last_change_source,
    reset_count
  )
  values (
    auth.uid(),
    now(),
    auth.uid(),
    v_source,
    0
  )
  on conflict (user_id)
  do update set
    last_password_changed_at = excluded.last_password_changed_at,
    last_changed_by = excluded.last_changed_by,
    last_change_source = excluded.last_change_source;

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
    v_profile.email,
    case
      when v_source = 'RECOVERY' then 'PASSWORD_CHANGED_BY_RECOVERY'
      else 'PASSWORD_CHANGED_SELF'
    end,
    'ACCOUNT_SECURITY',
    auth.uid(),
    jsonb_build_object(
      'source', v_source,
      'password_stored', false
    )
  );
end;
$$;

revoke execute
on function public.record_my_password_change(text)
from public, anon;

grant execute
on function public.record_my_password_change(text)
to authenticated;

-- ---------------------------------------------------------
-- 5. NEW AUTH USERS ALSO GET PASSWORD SECURITY METADATA
-- ---------------------------------------------------------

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
      when lower(coalesce(new.raw_user_meta_data ->> 'gender', '')) = 'male'
        then 'MALE'::public.app_gender
      when lower(coalesce(new.raw_user_meta_data ->> 'gender', '')) = 'female'
        then 'FEMALE'::public.app_gender
      else null
    end
  );

  insert into public.account_password_security (
    user_id,
    last_password_changed_at,
    last_changed_by,
    last_change_source,
    reset_count
  )
  values (
    new.id,
    now(),
    null,
    'ACCOUNT_CREATED',
    0
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

notify pgrst, 'reload schema';
