import { useMemo, type FormEvent } from "react";

import { AvailabilityDay } from "./AvailabilityDay";
import type { AvailabilityShift } from "./types";

type AvailabilityFormProps = {
  shifts: AvailabilityShift[];
  selectedShiftIds: Set<string>;
  disabled: boolean;
  isSubmitting: boolean;
  isDirty: boolean;
  onToggle: (shiftId: string) => void;
  onSetDaySelection: (shiftIds: string[], shouldSelect: boolean) => void;
  onSubmit: () => Promise<void>;
};

type DayGroup = {
  date: string;
  shifts: AvailabilityShift[];
};

type SelectedDaySummary = {
  date: string;
  weekday: string;
  dayMonth: string;
  selectedCount: number;
  totalCount: number;
};

function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getWeekdayLabel(value: string): string {
  const date = parseLocalDate(value);
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[date.getDay()];
}

function formatDayMonth(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(parseLocalDate(value));
}

export function AvailabilityForm({
  shifts,
  selectedShiftIds,
  disabled,
  isSubmitting,
  isDirty,
  onToggle,
  onSetDaySelection,
  onSubmit,
}: AvailabilityFormProps) {
  const groupedShifts = useMemo<DayGroup[]>(() => {
    const groups = new Map<string, AvailabilityShift[]>();

    for (const shift of shifts) {
      const current = groups.get(shift.shift_date) ?? [];
      current.push(shift);
      groups.set(shift.shift_date, current);
    }

    return Array.from(groups.entries())
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, dayShifts]) => ({
        date,
        shifts: [...dayShifts].sort((a, b) =>
          a.start_time.localeCompare(b.start_time),
        ),
      }));
  }, [shifts]);

  const selectedDays = useMemo<SelectedDaySummary[]>(() => {
    return groupedShifts
      .map((group) => {
        const selectedCount = group.shifts.filter((shift) =>
          selectedShiftIds.has(shift.id),
        ).length;

        return {
          date: group.date,
          weekday: getWeekdayLabel(group.date),
          dayMonth: formatDayMonth(group.date),
          selectedCount,
          totalCount: group.shifts.length,
        };
      })
      .filter((day) => day.selectedCount > 0);
  }, [groupedShifts, selectedShiftIds]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await onSubmit();
  };

  const scrollToDay = (date: string) => {
    document.getElementById(`availability-day-${date}`)?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  };

  if (shifts.length === 0) {
    return (
      <section className="availability-empty">
        <h2>Chưa có ca làm</h2>
        <p>Admin chưa tạo ca cho kỳ xếp ca này.</p>
      </section>
    );
  }

  return (
    <form className="availability-form" onSubmit={handleSubmit}>
      <section className="availability-selection-header">
        <div>
          <h2>Chọn ca bạn có thể làm</h2>
          <p>
            Toàn bộ ca trong tuần được hiển thị cùng lúc. Bạn có thể chọn nhiều
            ca ở nhiều ngày khác nhau.
          </p>
        </div>

        <div className="availability-selection-status">
          <strong>{selectedDays.length}</strong>
          <span>ngày đã chọn</span>
        </div>
      </section>

      <nav
        className="availability-day-navigator"
        aria-label="Đi đến ngày trong tuần"
      >
        {groupedShifts.map((group) => {
          const selectedCount = group.shifts.filter((shift) =>
            selectedShiftIds.has(shift.id),
          ).length;

          return (
            <button
              key={group.date}
              type="button"
              className={`availability-day-nav-item ${
                selectedCount > 0 ? "selected" : ""
              }`}
              onClick={() => scrollToDay(group.date)}
            >
              <strong>{getWeekdayLabel(group.date)}</strong>
              <span>{formatDayMonth(group.date)}</span>
              {selectedCount > 0 ? <em>{selectedCount}</em> : null}
            </button>
          );
        })}
      </nav>

      <div
        className="availability-week-board"
        aria-label="Các ca làm trong tuần"
      >
        {groupedShifts.map((group) => (
          <AvailabilityDay
            key={group.date}
            date={group.date}
            shifts={group.shifts}
            selectedShiftIds={selectedShiftIds}
            disabled={disabled || isSubmitting}
            onToggle={onToggle}
            onSetDaySelection={onSetDaySelection}
          />
        ))}
      </div>

      <section className="availability-selected-summary">
        <div className="availability-selected-summary-heading">
          <div>
            <strong>Lịch có thể làm đã chọn</strong>
            <span>
              {selectedDays.length === 0
                ? "Bạn chưa chọn ngày làm nào."
                : "Các ngày dưới đây sẽ được gửi cho hệ thống xếp lịch."}
            </span>
          </div>

          <span className="availability-selected-total">
            {selectedShiftIds.size} ca
          </span>
        </div>

        <div className="availability-selected-day-list">
          {selectedDays.length === 0 ? (
            <span className="availability-selected-empty">
              Chưa có ngày được chọn
            </span>
          ) : (
            selectedDays.map((day) => (
              <button
                key={day.date}
                type="button"
                className="availability-selected-day-chip"
                onClick={() => scrollToDay(day.date)}
              >
                <strong>{day.weekday}</strong>
                <span>{day.dayMonth}</span>
                <em>
                  {day.selectedCount}/{day.totalCount} ca
                </em>
              </button>
            ))
          )}
        </div>
      </section>

      <div className="availability-save-bar">
        <div className="availability-save-info">
          <strong>
            {selectedDays.length === 0
              ? "Chưa chọn lịch có thể làm"
              : `${selectedDays.length} ngày · ${selectedShiftIds.size} ca`}
          </strong>

          <span>
            {disabled
              ? "Kỳ đăng ký hiện đã bị khóa."
              : isDirty
                ? "Bạn có thay đổi chưa được lưu."
                : "Lịch đăng ký hiện đã được lưu."}
          </span>
        </div>

        <div className="availability-save-days">
          {selectedDays.slice(0, 7).map((day) => (
            <span key={day.date}>
              <strong>{day.weekday}</strong> {day.dayMonth}
            </span>
          ))}
        </div>

        <button
          type="submit"
          className="primary-button availability-save-button"
          disabled={disabled || isSubmitting || !isDirty}
        >
          {isSubmitting ? "Đang lưu..." : "Lưu đăng ký"}
        </button>
      </div>
    </form>
  );
}
