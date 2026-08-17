import { memo, useMemo } from "react";

import type { ScheduleMemberSummary, ScheduleOverview } from "./types";

type ScheduleMemberSummaryTableProps = {
  overview: ScheduleOverview;
  members: ScheduleMemberSummary[];
};

type MemberScheduleStats = {
  assignedCount: number;
  assignedDates: string[];
};

type MemberSummaryRow = ScheduleMemberSummary & {
  displayName: string;
  assignedCount: number;
  assignedDates: string[];
  workingDayCount: number;
  remainingWeeklySlots: number;
};

const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getWeekdayLabel(value: string): string {
  return WEEKDAY_LABELS[parseDateOnly(value).getDay()] ?? "--";
}

function getDayMonth(value: string): string {
  const date = parseDateOnly(value);
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

function getGenderLabel(gender: ScheduleMemberSummary["gender"]): string {
  if (gender === "MALE") return "Nam";
  if (gender === "FEMALE") return "Nữ";
  return "Chưa xác định";
}

function getLoadStatus(row: MemberSummaryRow): {
  label: string;
  className: string;
} {
  if (row.assignedCount === 0) {
    return { label: "Chưa được xếp", className: "empty" };
  }

  if (row.remainingWeeklySlots === 0) {
    return { label: "Đã đủ quota", className: "full" };
  }

  if (row.remainingWeeklySlots === 1) {
    return { label: "Gần đầy", className: "near" };
  }

  return { label: "Còn có thể nhận", className: "available" };
}

function buildAssignmentStats(
  overview: ScheduleOverview,
): Map<string, MemberScheduleStats> {
  const stats = new Map<
    string,
    { assignedCount: number; assignedDates: Set<string> }
  >();

  for (const shift of overview.shifts) {
    for (const assignment of shift.assignments) {
      const current = stats.get(assignment.user_id) ?? {
        assignedCount: 0,
        assignedDates: new Set<string>(),
      };

      current.assignedCount += 1;
      current.assignedDates.add(shift.shift_date);
      stats.set(assignment.user_id, current);
    }
  }

  return new Map(
    [...stats.entries()].map(([userId, value]) => [
      userId,
      {
        assignedCount: value.assignedCount,
        assignedDates: [...value.assignedDates].sort(),
      },
    ]),
  );
}

export const ScheduleMemberSummaryTable = memo(
  function ScheduleMemberSummaryTable({
    overview,
    members,
  }: ScheduleMemberSummaryTableProps) {
    const rows = useMemo<MemberSummaryRow[]>(() => {
      const assignmentStats = buildAssignmentStats(overview);

      return members
        .map((member) => {
          const stats = assignmentStats.get(member.id) ?? {
            assignedCount: 0,
            assignedDates: [],
          };

          return {
            ...member,
            displayName: member.full_name?.trim() || "Chưa cập nhật tên",
            assignedCount: stats.assignedCount,
            assignedDates: stats.assignedDates,
            workingDayCount: stats.assignedDates.length,
            remainingWeeklySlots: Math.max(
              member.max_shifts_per_week - stats.assignedCount,
              0,
            ),
          };
        })
        .filter(
          (member) =>
            member.registered_shift_count > 0 || member.assignedCount > 0,
        )
        .sort((left, right) => {
          const assignmentCompare = right.assignedCount - left.assignedCount;
          if (assignmentCompare !== 0) return assignmentCompare;
          return left.displayName.localeCompare(right.displayName, "vi");
        });
    }, [members, overview]);

    if (rows.length === 0) {
      return (
        <section className="schedule-member-summary-card">
          <div className="schedule-member-summary-heading">
            <div>
              <h2>Tổng quan thành viên trong kỳ</h2>
              <p>
                Chưa có nhân viên đăng ký hoặc được phân công trong kỳ đang
                chọn.
              </p>
            </div>
          </div>
        </section>
      );
    }

    return (
      <section className="schedule-member-summary-card">
        <div className="schedule-member-summary-heading">
          <div>
            <h2>Tổng quan thành viên trong kỳ</h2>
            <p>
              Theo dõi nhanh ngày làm, tải lịch và khả năng nhận thêm ca của
              từng thành viên.
            </p>
          </div>
          <span className="schedule-member-summary-count">
            {rows.length} thành viên
          </span>
        </div>

        <div className="schedule-member-summary-mobile">
          {rows.map((row) => {
            const loadStatus = getLoadStatus(row);

            return (
              <article key={row.id} className="schedule-member-card">
                <div className="schedule-member-card-header">
                  <div>
                    <strong>{row.displayName}</strong>
                    <span
                      className={`schedule-member-gender ${
                        row.gender?.toLowerCase() ?? "unknown"
                      }`}
                    >
                      {getGenderLabel(row.gender)}
                    </span>
                  </div>

                  <span
                    className={`schedule-member-load-status ${loadStatus.className}`}
                  >
                    {loadStatus.label}
                  </span>
                </div>

                <div className="schedule-member-working-days">
                  <span>Thứ đang làm</span>
                  <div>
                    {row.assignedDates.length === 0 ? (
                      <small>Chưa có ngày làm</small>
                    ) : (
                      row.assignedDates.map((date) => (
                        <span
                          key={date}
                          className="schedule-member-day-chip"
                          title={getDayMonth(date)}
                        >
                          {getWeekdayLabel(date)}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="schedule-member-mobile-metrics">
                  <div>
                    <span>Số ca làm</span>
                    <strong>
                      {row.assignedCount}/{row.max_shifts_per_week}
                    </strong>
                  </div>
                  <div>
                    <span>Số ngày làm</span>
                    <strong>{row.workingDayCount}</strong>
                  </div>
                  <div>
                    <span>Ca đăng ký</span>
                    <strong>{row.registered_shift_count}</strong>
                  </div>
                  <div>
                    <span>Giới hạn/ngày</span>
                    <strong>{row.max_shifts_per_day}</strong>
                  </div>
                  <div>
                    <span>Còn nhận</span>
                    <strong>{row.remainingWeeklySlots}</strong>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="schedule-member-summary-scroll">
          <table className="schedule-member-summary-table">
            <thead>
              <tr>
                <th>Họ tên</th>
                <th>Thứ đang làm</th>
                <th>Giới tính</th>
                <th>Số ca làm</th>
                <th>Số ngày làm</th>
                <th>Ca đã đăng ký</th>
                <th>Giới hạn/ngày</th>
                <th>Còn nhận</th>
                <th>Tình trạng</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => {
                const loadStatus = getLoadStatus(row);

                return (
                  <tr key={row.id}>
                    <td className="schedule-member-name-cell">
                      <strong>{row.displayName}</strong>
                    </td>
                    <td>
                      <div className="schedule-member-day-list">
                        {row.assignedDates.length === 0 ? (
                          <span className="schedule-member-no-days">--</span>
                        ) : (
                          row.assignedDates.map((date) => (
                            <span
                              key={date}
                              className="schedule-member-day-chip"
                              title={`${getWeekdayLabel(date)} ${getDayMonth(date)}`}
                            >
                              {getWeekdayLabel(date)}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`schedule-member-gender ${
                          row.gender?.toLowerCase() ?? "unknown"
                        }`}
                      >
                        {getGenderLabel(row.gender)}
                      </span>
                    </td>
                    <td>
                      <strong className="schedule-member-shift-count">
                        {row.assignedCount}/{row.max_shifts_per_week}
                      </strong>
                    </td>
                    <td>{row.workingDayCount}</td>
                    <td>{row.registered_shift_count}</td>
                    <td>{row.max_shifts_per_day}</td>
                    <td>
                      <strong>{row.remainingWeeklySlots}</strong>
                    </td>
                    <td>
                      <span
                        className={`schedule-member-load-status ${loadStatus.className}`}
                      >
                        {loadStatus.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  },
);
