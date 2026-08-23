import { memo, useMemo } from "react";
import type { ReactNode } from "react";

import type {
  AppGender,
  ScheduleAssignment,
  ScheduleOverview,
  ScheduleShiftOverview,
} from "./types";

type ScheduleSpreadsheetProps = {
  overview: ScheduleOverview;
  editable: boolean;
  pendingShiftId: string | null;
  pendingAssignmentId: string | null;
  onAssign: (
    shift: ScheduleShiftOverview,
    preferredGender: AppGender | null,
  ) => void;
  onRemove: (assignment: ScheduleAssignment) => Promise<void>;
  headerActions?: ReactNode;
};

type GridSlot = {
  key: string;
  requirement: AppGender | null;
  assignment: ScheduleAssignment | null;
  mismatch: boolean;
};

type ShiftRow = {
  key: string;
  name: string;
  startTime: string;
  endTime: string;
  shiftsByDate: Map<string, ScheduleShiftOverview>;
};

type ScheduleCellProps = {
  shift: ScheduleShiftOverview | null;
  editable: boolean;
  isShiftPending: boolean;
  pendingAssignmentId: string | null;
  onAssign: (
    shift: ScheduleShiftOverview,
    preferredGender: AppGender | null,
  ) => void;
  onRemove: (assignment: ScheduleAssignment) => Promise<void>;
};

type ShiftCardProps = Omit<ScheduleCellProps, "shift"> & {
  shift: ScheduleShiftOverview;
  dateLabel?: string;
};

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildDateRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  const cursor = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);

  while (cursor <= end) {
    result.push(formatDateOnly(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return result;
}

function getWeekday(value: string): string {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[parseDateOnly(value).getDay()];
}

function getDayMonth(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(parseDateOnly(value));
}

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function displayName(assignment: ScheduleAssignment): string {
  return assignment.full_name?.trim() || assignment.email;
}

function requirementLabel(requirement: AppGender | null): string {
  if (requirement === "MALE") return "Ưu tiên Nam";
  if (requirement === "FEMALE") return "Ưu tiên Nữ";
  return "Linh hoạt";
}

function isShiftAtTarget(shift: ScheduleShiftOverview): boolean {
  return (
    shift.assigned_total >= shift.required_workers &&
    shift.assigned_male >= shift.min_male &&
    shift.assigned_female >= shift.min_female
  );
}

function buildSlots(shift: ScheduleShiftOverview): GridSlot[] {
  const slots: GridSlot[] = [];

  for (let index = 0; index < shift.min_male; index += 1) {
    slots.push({
      key: `male-${index}`,
      requirement: "MALE",
      assignment: null,
      mismatch: false,
    });
  }

  for (let index = 0; index < shift.min_female; index += 1) {
    slots.push({
      key: `female-${index}`,
      requirement: "FEMALE",
      assignment: null,
      mismatch: false,
    });
  }

  const flexibleCount = Math.max(
    shift.required_workers - shift.min_male - shift.min_female,
    0,
  );

  for (let index = 0; index < flexibleCount; index += 1) {
    slots.push({
      key: `flex-${index}`,
      requirement: null,
      assignment: null,
      mismatch: false,
    });
  }

  const remaining = [...shift.assignments];

  for (const slot of slots) {
    if (!slot.requirement) continue;

    const assignmentIndex = remaining.findIndex(
      (assignment) => assignment.gender === slot.requirement,
    );

    if (assignmentIndex >= 0) {
      slot.assignment = remaining.splice(assignmentIndex, 1)[0];
    }
  }

  for (const assignment of remaining) {
    const target = slots.find((slot) => slot.assignment === null);
    if (!target) break;

    target.assignment = assignment;
    target.mismatch =
      target.requirement !== null && assignment.gender !== target.requirement;
  }

  return slots;
}

function getRows(shifts: ScheduleShiftOverview[]): ShiftRow[] {
  const rowMap = new Map<string, ShiftRow>();

  for (const shift of shifts) {
    const key = `${shift.start_time}|${shift.end_time}|${shift.name}`;
    const row = rowMap.get(key) ?? {
      key,
      name: shift.name,
      startTime: shift.start_time,
      endTime: shift.end_time,
      shiftsByDate: new Map<string, ScheduleShiftOverview>(),
    };

    row.shiftsByDate.set(shift.shift_date, shift);
    rowMap.set(key, row);
  }

  return [...rowMap.values()].sort((left, right) => {
    const timeCompare = left.startTime.localeCompare(right.startTime);
    if (timeCompare !== 0) return timeCompare;
    return left.name.localeCompare(right.name, "vi");
  });
}

const ShiftSlotList = memo(function ShiftSlotList({
  shift,
  editable,
  isShiftPending,
  pendingAssignmentId,
  onAssign,
  onRemove,
}: ShiftCardProps) {
  const slots = buildSlots(shift);

  return (
    <div className="schedule-slot-list">
      {slots.map((slot, index) => {
        if (slot.assignment) {
          const isAssignmentPending =
            pendingAssignmentId === slot.assignment.id;

          return (
            <div
              key={slot.key}
              className={`schedule-slot assigned ${
                slot.mismatch ? "mismatch" : ""
              }`}
            >
              <div className="schedule-slot-person">
                <span
                  className={`slot-number ${
                    slot.requirement?.toLowerCase() ?? "flexible"
                  }`}
                >
                  {index + 1}
                </span>

                <div>
                  <strong>{displayName(slot.assignment)}</strong>
                  <small>
                    {slot.assignment.gender === "MALE"
                      ? "Nam"
                      : slot.assignment.gender === "FEMALE"
                        ? "Nữ"
                        : "Chưa xác định"}
                    {slot.mismatch
                      ? ` · ${requirementLabel(slot.requirement)}`
                      : ""}
                  </small>
                </div>
              </div>

              {editable && (
                <button
                  type="button"
                  className="schedule-slot-remove"
                  title="Gỡ khỏi ca"
                  disabled={isShiftPending || isAssignmentPending}
                  onClick={() => void onRemove(slot.assignment!)}
                >
                  {isAssignmentPending ? "…" : "×"}
                </button>
              )}
            </div>
          );
        }

        return (
          <button
            key={slot.key}
            type="button"
            className={`schedule-slot empty ${
              slot.requirement?.toLowerCase() ?? "flexible"
            }`}
            disabled={!editable || isShiftPending}
            onClick={() => onAssign(shift, slot.requirement)}
          >
            <span className="slot-number">{index + 1}</span>
            <span className="schedule-slot-empty-copy">
              <strong>
                {isShiftPending ? "Đang xử lý..." : "+ Phân người"}
              </strong>
              <small>{requirementLabel(slot.requirement)}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
});

const MobileShiftCard = memo(function MobileShiftCard({
  shift,
  editable,
  isShiftPending,
  pendingAssignmentId,
  onAssign,
  onRemove,
  dateLabel,
}: ShiftCardProps) {
  const atTarget = isShiftAtTarget(shift);

  return (
    <article
      className={`schedule-mobile-card ${atTarget ? "covered" : "shortage"}`}
    >
      <div className="schedule-mobile-card-header">
        <div>
          {dateLabel ? (
            <span className="schedule-mobile-date">{dateLabel}</span>
          ) : null}
          <strong>{shift.name}</strong>
          <p>
            {formatTime(shift.start_time)} - {formatTime(shift.end_time)}
          </p>
        </div>

        <div className="schedule-mobile-meta">
          <span>
            {shift.assigned_total}/{shift.required_workers} người
          </span>
          <small>
            ♂ {shift.assigned_male}/{shift.min_male} · ♀ {shift.assigned_female}
            /{shift.min_female}
          </small>
        </div>
      </div>

      {!atTarget ? (
        <span
          className="coverage-badge warning"
          title="Chỉ là cảnh báo, không khóa duyệt hoặc publish"
        >
          Chưa đạt mục tiêu
        </span>
      ) : null}

      <ShiftSlotList
        shift={shift}
        editable={editable}
        isShiftPending={isShiftPending}
        pendingAssignmentId={pendingAssignmentId}
        onAssign={onAssign}
        onRemove={onRemove}
      />
    </article>
  );
});

const ScheduleCell = memo(function ScheduleCell({
  shift,
  editable,
  isShiftPending,
  pendingAssignmentId,
  onAssign,
  onRemove,
}: ScheduleCellProps) {
  if (!shift) {
    return (
      <td className="schedule-sheet-cell no-shift">
        <span>—</span>
      </td>
    );
  }

  const atTarget = isShiftAtTarget(shift);

  return (
    <td className={`schedule-sheet-cell ${atTarget ? "covered" : "shortage"}`}>
      <div className="schedule-sheet-cell-meta">
        <span>
          {shift.assigned_total}/{shift.required_workers} người
        </span>
        <span>
          ♂ {shift.assigned_male}/{shift.min_male} · ♀ {shift.assigned_female}/
          {shift.min_female}
        </span>
      </div>

      {!atTarget && (
        <span
          className="coverage-badge warning"
          title="Chỉ là cảnh báo, không khóa duyệt hoặc publish"
        >
          Chưa đạt mục tiêu
        </span>
      )}

      <ShiftSlotList
        shift={shift}
        editable={editable}
        isShiftPending={isShiftPending}
        pendingAssignmentId={pendingAssignmentId}
        onAssign={onAssign}
        onRemove={onRemove}
      />
    </td>
  );
});

export const ScheduleSpreadsheet = memo(function ScheduleSpreadsheet({
  overview,
  editable,
  pendingShiftId,
  pendingAssignmentId,
  onAssign,
  onRemove,
  headerActions,
}: ScheduleSpreadsheetProps) {
  const dates = useMemo(
    () => buildDateRange(overview.period.start_date, overview.period.end_date),
    [overview.period.end_date, overview.period.start_date],
  );

  const rows = useMemo(() => getRows(overview.shifts), [overview.shifts]);

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, ScheduleShiftOverview[]>();

    for (const shift of overview.shifts) {
      const current = map.get(shift.shift_date) ?? [];
      current.push(shift);
      map.set(shift.shift_date, current);
    }

    for (const [key, value] of map.entries()) {
      map.set(
        key,
        value.sort((left, right) => {
          const timeCompare = left.start_time.localeCompare(right.start_time);
          if (timeCompare !== 0) return timeCompare;
          return left.name.localeCompare(right.name, "vi");
        }),
      );
    }

    return map;
  }, [overview.shifts]);

  return (
    <section className="schedule-sheet-card">
      <div className="schedule-sheet-heading">
        <div>
          <h2>Bảng xếp lịch tuần</h2>
          <p>
            Desktop giữ dạng bảng tuần. Trên điện thoại, giao diện sẽ chuyển
            sang danh sách theo ngày để Admin dễ phân/gỡ người hơn.
          </p>
        </div>

        <div className="schedule-sheet-heading-actions">
          <div className="schedule-sheet-legend">
            <span>
              <i className="legend-dot male" /> Ưu tiên Nam
            </span>
            <span>
              <i className="legend-dot female" /> Ưu tiên Nữ
            </span>
            <span>
              <i className="legend-dot flexible" /> Linh hoạt
            </span>
          </div>
          {headerActions}
        </div>
      </div>

      <div className="schedule-mobile-board">
        {dates.map((date) => {
          const dayShifts = shiftsByDate.get(date) ?? [];

          return (
            <section key={date} className="schedule-mobile-day-section">
              <div className="schedule-mobile-day-header">
                <div>
                  <strong>{getWeekday(date)}</strong>
                  <span>{getDayMonth(date)}</span>
                </div>

                <small>{dayShifts.length} ca</small>
              </div>

              {dayShifts.length === 0 ? (
                <div className="schedule-mobile-empty">
                  Không có ca trong ngày này.
                </div>
              ) : (
                <div className="schedule-mobile-card-list">
                  {dayShifts.map((shift) => (
                    <MobileShiftCard
                      key={shift.id}
                      shift={shift}
                      editable={editable}
                      isShiftPending={pendingShiftId === shift.id}
                      pendingAssignmentId={
                        shift.assignments.some(
                          (assignment) => assignment.id === pendingAssignmentId,
                        )
                          ? pendingAssignmentId
                          : null
                      }
                      onAssign={onAssign}
                      onRemove={onRemove}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="schedule-sheet-scroll schedule-desktop-board">
        <table className="schedule-sheet-table">
          <thead>
            <tr>
              <th className="schedule-sheet-shift-column">Ca / vị trí</th>
              {dates.map((date) => (
                <th key={date}>
                  <strong>{getWeekday(date)}</strong>
                  <span>{getDayMonth(date)}</span>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th className="schedule-sheet-shift-column" scope="row">
                  <strong>{row.name}</strong>
                  <span>
                    {formatTime(row.startTime)} - {formatTime(row.endTime)}
                  </span>
                </th>

                {dates.map((date) => (
                  <ScheduleCell
                    key={date}
                    shift={row.shiftsByDate.get(date) ?? null}
                    editable={editable}
                    isShiftPending={
                      pendingShiftId ===
                      (row.shiftsByDate.get(date)?.id ?? null)
                    }
                    pendingAssignmentId={
                      row.shiftsByDate
                        .get(date)
                        ?.assignments.some(
                          (assignment) => assignment.id === pendingAssignmentId,
                        )
                        ? pendingAssignmentId
                        : null
                    }
                    onAssign={onAssign}
                    onRemove={onRemove}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
