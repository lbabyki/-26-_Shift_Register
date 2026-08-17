-- =========================================================
-- NEW USER DEFAULT = PENDING
-- =========================================================

alter table public.profiles
alter column status
set default 'PENDING';


-- =========================================================
-- APPROVAL INFORMATION
-- =========================================================

alter table public.profiles
add column if not exists approved_by uuid
references public.profiles(id)
on delete set null;

alter table public.profiles
add column if not exists approved_at timestamptz;


create index if not exists profiles_status_created_at_idx
on public.profiles(status, created_at);


-- =========================================================
-- CURRENT USER ACCESS STATE
-- =========================================================

create or replace function public.get_my_access_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'role', p.role,
    'status', p.status
  )
  from public.profiles p
  where p.id = auth.uid();
$$;


revoke execute
on function public.get_my_access_state()
from public;

revoke execute
on function public.get_my_access_state()
from anon;

grant execute
on function public.get_my_access_state()
to authenticated;