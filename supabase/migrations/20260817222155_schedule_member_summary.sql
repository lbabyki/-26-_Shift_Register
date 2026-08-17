-- =========================================================
-- ADMIN SCHEDULE MEMBER SUMMARY
-- Read-only summary data for the member table below the
-- weekly schedule board. Existing schedule RPCs are untouched.
-- =========================================================

create or replace function public.get_schedule_member_summary(
  p_period_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;

  if not exists (
    select 1
    from public.scheduling_periods sp
    where sp.id = p_period_id
  ) then
    raise exception 'Scheduling period not found';
  end if;

  select s.id
  into v_schedule_id
  from public.schedules s
  where s.period_id = p_period_id
  limit 1;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'gender', p.gender,
        'max_shifts_per_week', p.max_shifts_per_week,
        'max_shifts_per_day', p.max_shifts_per_day,
        'registered_shift_count', (
          select count(*)::integer
          from public.availability_shifts avs
          join public.availabilities a
            on a.id = avs.availability_id
          where a.period_id = p_period_id
            and a.user_id = p.id
        )
      )
      order by lower(coalesce(nullif(trim(p.full_name), ''), p.email)), p.id
    ),
    '[]'::jsonb
  )
  into v_result
  from public.profiles p
  where p.role = 'USER'::public.app_role
    and (
      exists (
        select 1
        from public.availabilities a
        where a.period_id = p_period_id
          and a.user_id = p.id
      )
      or (
        v_schedule_id is not null
        and exists (
          select 1
          from public.schedule_assignments sa
          where sa.schedule_id = v_schedule_id
            and sa.user_id = p.id
        )
      )
    );

  return v_result;
end;
$$;

revoke execute
on function public.get_schedule_member_summary(uuid)
from public, anon;

grant execute
on function public.get_schedule_member_summary(uuid)
to authenticated;

notify pgrst, 'reload schema';
