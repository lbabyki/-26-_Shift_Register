-- =========================================================
-- FIX AUTO PERIOD CREATION
-- ON CONFLICT(start_date, end_date) requires a UNIQUE index
-- =========================================================

-- Kiểm tra trước nếu DB hiện có kỳ trùng.
do $$
begin
  if exists (
    select 1
    from public.scheduling_periods
    group by start_date, end_date
    having count(*) > 1
  ) then
    raise exception
      'Cannot create unique period range index because duplicate scheduling periods exist';
  end if;
end;
$$;

-- Một tuần chỉ được tồn tại một kỳ cùng start/end.
create unique index if not exists
  scheduling_periods_unique_range_idx
on public.scheduling_periods (
  start_date,
  end_date
);

notify pgrst, 'reload schema';