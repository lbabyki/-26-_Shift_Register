-- =========================================================
-- FIX: DELETE SHIFT AUTOMATION CONFIG
-- =========================================================

create or replace function public.delete_shift_automation_config_safe(
  p_config_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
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
  -- CONFIG EXISTS
  -- =====================================================

  if not exists (
    select 1
    from public.shift_automation_configs c
    where c.id = p_config_id
  ) then
    raise exception 'Shift automation config not found';
  end if;


  -- =====================================================
  -- CONFIG ĐÃ TỪNG SINH CA
  --
  -- Không xóa vì cần giữ lịch sử nguồn sinh ca.
  -- Admin phải chuyển enabled = false thay vì delete.
  -- =====================================================

  if exists (
    select 1
    from public.shifts s
    where s.automation_config_id = p_config_id
  ) then
    raise exception 'Config already generated shifts';
  end if;


  -- =====================================================
  -- DELETE
  -- =====================================================

  delete
  from public.shift_automation_configs
  where id = p_config_id;

end;
$$;


-- =========================================================
-- PERMISSIONS
-- =========================================================

revoke execute
on function public.delete_shift_automation_config_safe(uuid)
from public;

revoke execute
on function public.delete_shift_automation_config_safe(uuid)
from anon;

grant execute
on function public.delete_shift_automation_config_safe(uuid)
to authenticated;


-- =========================================================
-- POSTGREST SCHEMA CACHE
-- =========================================================

notify pgrst, 'reload schema';