-- =========================================================
-- SELF-SERVICE PROFILE + PHONE + DEFAULT WEEKLY LIMIT = 7
-- =========================================================

alter table public.profiles
add column if not exists phone_number text;

alter table public.profiles
alter column max_shifts_per_week
set default 7;

-- Existing users keep their current configured value.
-- Only newly-created profiles inherit 7 when the value is omitted.

create or replace function public.get_my_profile()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'email', p.email,
    'full_name', p.full_name,
    'gender', p.gender,
    'phone_number', p.phone_number,
    'role', p.role,
    'status', p.status,
    'max_shifts_per_week', p.max_shifts_per_week,
    'max_shifts_per_day', p.max_shifts_per_day,
    'created_at', p.created_at,
    'updated_at', p.updated_at
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke execute on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

create or replace function public.update_my_profile_safe(
  p_gender public.app_gender,
  p_phone_number text,
  p_max_shifts_per_week integer,
  p_max_shifts_per_day integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_old_profile public.profiles;
  v_phone text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
  into v_old_profile
  from public.profiles
  where id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;

  if v_old_profile.status <> 'ACTIVE'::public.user_status then
    raise exception 'Only ACTIVE users can update their profile';
  end if;

  if p_max_shifts_per_week is null or p_max_shifts_per_week < 1 then
    raise exception 'Weekly shift limit must be at least 1';
  end if;

  if p_max_shifts_per_day is null or p_max_shifts_per_day < 1 then
    raise exception 'Daily shift limit must be at least 1';
  end if;

  v_phone := nullif(
    regexp_replace(trim(coalesce(p_phone_number, '')), '[^0-9+]', '', 'g'),
    ''
  );

  if v_phone is not null then
    if v_phone ~ '^\+84[0-9]{9}$' then
      v_phone := '0' || substring(v_phone from 4);
    elsif v_phone ~ '^84[0-9]{9}$' then
      v_phone := '0' || substring(v_phone from 3);
    elsif v_phone ~ '^0[0-9]{9}$' then
      null;
    else
      raise exception 'Phone number must be a valid Vietnamese mobile number';
    end if;
  end if;

  update public.profiles
  set
    gender = p_gender,
    phone_number = v_phone,
    max_shifts_per_week = p_max_shifts_per_week,
    max_shifts_per_day = p_max_shifts_per_day
  where id = auth.uid()
  returning * into v_profile;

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
    v_profile.email,
    'UPDATE_OWN_PROFILE',
    'USER',
    v_profile.id,
    jsonb_build_object(
      'gender', v_old_profile.gender,
      'phone_number', v_old_profile.phone_number,
      'max_shifts_per_week', v_old_profile.max_shifts_per_week,
      'max_shifts_per_day', v_old_profile.max_shifts_per_day
    ),
    jsonb_build_object(
      'gender', v_profile.gender,
      'phone_number', v_profile.phone_number,
      'max_shifts_per_week', v_profile.max_shifts_per_week,
      'max_shifts_per_day', v_profile.max_shifts_per_day
    ),
    jsonb_build_object('source', 'SELF_SERVICE_PROFILE')
  );

  return jsonb_build_object(
    'id', v_profile.id,
    'email', v_profile.email,
    'full_name', v_profile.full_name,
    'gender', v_profile.gender,
    'phone_number', v_profile.phone_number,
    'role', v_profile.role,
    'status', v_profile.status,
    'max_shifts_per_week', v_profile.max_shifts_per_week,
    'max_shifts_per_day', v_profile.max_shifts_per_day,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at
  );
end;
$$;

revoke execute
on function public.update_my_profile_safe(public.app_gender, text, integer, integer)
from public, anon;

grant execute
on function public.update_my_profile_safe(public.app_gender, text, integer, integer)
to authenticated;

notify pgrst, 'reload schema';
