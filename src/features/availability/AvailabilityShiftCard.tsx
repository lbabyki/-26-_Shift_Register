import type { AvailabilityShift } from "./types";

type AvailabilityShiftCardProps = {
  shift: AvailabilityShift;
  selected: boolean;
  disabled: boolean;
  onToggle: (shiftId: string) => void;
};

function formatTime(value: string): string {
  return value.slice(0, 5);
}

export function AvailabilityShiftCard({
  shift,
  selected,
  disabled,
  onToggle,
}: AvailabilityShiftCardProps) {
  return (
    <button
      type="button"
      className={`availability-shift-option ${selected ? "selected" : ""}`}
      onClick={() => onToggle(shift.id)}
      disabled={disabled}
      aria-pressed={selected}
      title={`${shift.name}: ${formatTime(shift.start_time)} - ${formatTime(
        shift.end_time,
      )}`}
    >
      <span className="availability-shift-check" aria-hidden="true">
        {selected ? "✓" : ""}
      </span>

      <span className="availability-shift-main">
        <strong>{shift.name}</strong>

        <span>
          {formatTime(shift.start_time)} - {formatTime(shift.end_time)}
        </span>
      </span>
    </button>
  );
}
