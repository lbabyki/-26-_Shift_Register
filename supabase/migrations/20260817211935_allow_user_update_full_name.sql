-- =========================================================
-- ALLOW USER TO UPDATE OWN FULL NAME
-- =========================================================
-- Keep the previous migration immutable. Replace the old 4-argument RPC
-- with the new 5-argument version that also updates profiles.full_name.

revoke execute
on function public.update_my_profile_safe(public.app_gender, text, integer, integer)
from public, anon, authenticated;

drop function if exists public.update_my_profile_safe(
  public.app_gender,
  text,
  integer,
  integer
);

create or replace function public.update_my_profile_safe(
  p_full_name text,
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
  v_full_name text;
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

  v_full_name := nullif(trim(coalesce(p_full_name, '')), '');

  if v_full_name is null then
    raise exception 'Full name is required';
  end if;

  if char_length(v_full_name) > 120 then
    raise exception 'Full name must not exceed 120 characters';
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
    full_name = v_full_name,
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
      'full_name', v_old_profile.full_name,
      'gender', v_old_profile.gender,
      'phone_number', v_old_profile.phone_number,
      'max_shifts_per_week', v_old_profile.max_shifts_per_week,
      'max_shifts_per_day', v_old_profile.max_shifts_per_day
    ),
    jsonb_build_object(
      'full_name', v_profile.full_name,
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
on function public.update_my_profile_safe(text, public.app_gender, text, integer, integer)
from public, anon;

grant execute
on function public.update_my_profile_safe(text, public.app_gender, text, integer, integer)
to authenticated;

notify pgrst, 'reload schema';
