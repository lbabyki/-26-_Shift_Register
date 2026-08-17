-- =========================================================
-- FIX MANUAL SHIFT AUTOMATION
-- Public RPC được Admin gọi từ frontend.
-- Private automation vẫn không expose cho authenticated.
-- =========================================================

create or replace function public.apply_shift_automation_to_latest_period()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period_id uuid;
begin

  -- =====================================================
  -- AUTH
  -- =====================================================

  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;


  -- =====================================================
  -- ADMIN ONLY
  -- =====================================================

  if not public.is_admin() then
    raise exception 'Admin permission required';
  end if;


  -- =====================================================
  -- LATEST OPEN PERIOD
  -- =====================================================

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
    raise exception 'No open scheduling period found';
  end if;


  -- =====================================================
  -- APPLY PRIVATE AUTOMATION
  -- SECURITY DEFINER cho phép wrapper an toàn gọi private.
  -- User không được gọi private function trực tiếp.
  -- =====================================================

  return private.apply_shift_automation(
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


notify pgrst, 'reload schema';