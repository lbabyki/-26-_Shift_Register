import { AvailabilityShiftCard } from "./AvailabilityShiftCard";
import type { AvailabilityShift } from "./types";

type AvailabilityDayProps = {
  date: string;
  shifts: AvailabilityShift[];
  selectedShiftIds: Set<string>;
  disabled: boolean;
  onToggle: (shiftId: string) => void;
  onSetDaySelection: (shiftIds: string[], shouldSelect: boolean) => void;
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

function getFullWeekdayLabel(value: string): string {
  const date = parseLocalDate(value);

  const labels = [
    "Chủ nhật",
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
  ];

  return labels[date.getDay()];
}

function formatDayMonth(value: string): string {
  const date = parseLocalDate(value);

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function AvailabilityDay({
  date,
  shifts,
  selectedShiftIds,
  disabled,
  onToggle,
  onSetDaySelection,
}: AvailabilityDayProps) {
  const selectedCount = shifts.filter((shift) =>
    selectedShiftIds.has(shift.id),
  ).length;

  const allSelected = shifts.length > 0 && selectedCount === shifts.length;
  const shiftIds = shifts.map((shift) => shift.id);

  return (
    <section
      id={`availability-day-${date}`}
      className={`availability-week-day ${selectedCount > 0 ? "has-selection" : ""}`}
    >
      <div className="availability-week-day-header">
        <div className="availability-day-title">
          <span
            className="availability-day-weekday"
            title={getFullWeekdayLabel(date)}
          >
            {getWeekdayLabel(date)}
          </span>

          <strong>{formatDayMonth(date)}</strong>
        </div>

        <span className="availability-day-count">
          {selectedCount}/{shifts.length}
        </span>
      </div>

      {!disabled && shifts.length > 0 ? (
        <button
          type="button"
          className="availability-select-day-button"
          onClick={() => onSetDaySelection(shiftIds, !allSelected)}
        >
          {allSelected ? "Bỏ cả ngày" : "Chọn cả ngày"}
        </button>
      ) : null}

      <div className="availability-day-shifts">
        {shifts.map((shift) => (
          <AvailabilityShiftCard
            key={shift.id}
            shift={shift}
            selected={selectedShiftIds.has(shift.id)}
            disabled={disabled}
            onToggle={onToggle}
          />
        ))}
      </div>
    </section>
  );
}
