import { memo, useMemo } from "react";

import type { MonthlyWorkloadSummary, ScheduleOverview } from "./types";

type WeekendWorkloadPanelProps = {
  month: string;
  members: MonthlyWorkloadSummary[];
  overview: ScheduleOverview;
  isLoading: boolean;
  onMonthChange: (month: string) => void;
};

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(parseDateOnly(value));
}

function getGenderLabel(gender: MonthlyWorkloadSummary["gender"]): string {
  if (gender === "MALE") return "Nam";
  if (gender === "FEMALE") return "Nữ";
  return "--";
}

export const WeekendWorkloadPanel = memo(function WeekendWorkloadPanel({
  month,
  members,
  overview,
  isLoading,
  onMonthChange,
}: WeekendWorkloadPanelProps) {
  const weekendNoRegistration = useMemo(
    () =>
      overview.shifts
        .filter((shift) => {
          const day = parseDateOnly(shift.shift_date).getDay();
          return (day === 0 || day === 6) && shift.registered_total === 0;
        })
        .sort((a, b) =>
          `${a.shift_date}-${a.start_time}`.localeCompare(
            `${b.shift_date}-${b.start_time}`,
          ),
        ),
    [overview.shifts],
  );

  const rows = useMemo(
    () =>
      [...members].sort((left, right) => {
        if (left.sunday_target_met !== right.sunday_target_met) {
          return left.sunday_target_met ? 1 : -1;
        }

        if (left.weighted_score !== right.weighted_score) {
          return left.weighted_score - right.weighted_score;
        }

        return (left.full_name ?? left.email).localeCompare(
          right.full_name ?? right.email,
          "vi",
        );
      }),
    [members],
  );

  const missingSundayCount = members.filter(
    (member) => !member.sunday_target_met,
  ).length;

  return (
    <section className="weekend-workload-card">
      <div className="weekend-workload-heading">
        <div>
          <p className="page-kicker">Cân bằng tháng</p>
          <h2>Theo dõi Thứ 7 / Chủ nhật</h2>
          <p>
            Mục tiêu: mỗi nhân viên có ít nhất 1 ngày Chủ nhật trong tháng. Điểm
            tải dùng để hỗ trợ Admin phân ca công bằng hơn.
          </p>
        </div>

        <label className="weekend-month-picker">
          <span>Tháng theo dõi</span>
          <input
            type="month"
            value={month}
            onChange={(event) => onMonthChange(event.target.value)}
          />
        </label>
      </div>

      <div className="weekend-weight-rule">
        <span>
          Ngày thường <strong>x1</strong>
        </span>
        <span>
          Thứ 7 <strong>x1.5</strong>
        </span>
        <span>
          Chủ nhật <strong>x2</strong>
        </span>
        <span>
          Chưa đủ CN tháng <strong>{missingSundayCount} người</strong>
        </span>
      </div>

      {weekendNoRegistration.length > 0 && (
        <div className="weekend-force-warning">
          <strong>
            Có {weekendNoRegistration.length} ca cuối tuần không có người đăng
            ký.
          </strong>
          <span>
            Admin có thể giao phó thủ công. Khi chọn người, ưu tiên người chưa
            có Chủ nhật trong tháng và người có điểm tải thấp hơn.
          </span>
          <div>
            {weekendNoRegistration.map((shift) => (
              <span key={shift.id}>
                {formatDate(shift.shift_date)} · {shift.name} ·{" "}
                {shift.start_time.slice(0, 5)}-{shift.end_time.slice(0, 5)}
              </span>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="weekend-workload-state">Đang tải lịch sử tháng...</div>
      ) : rows.length === 0 ? (
        <div className="weekend-workload-state">
          Chưa có nhân viên ACTIVE để theo dõi.
        </div>
      ) : (
        <>
          <div className="weekend-workload-mobile">
            {rows.map((member) => (
              <article key={member.id} className="weekend-member-card">
                <div className="weekend-member-card-head">
                  <div>
                    <strong>{member.full_name?.trim() || member.email}</strong>
                    <span>{getGenderLabel(member.gender)}</span>
                  </div>
                  <span
                    className={`weekend-target-badge ${
                      member.sunday_target_met ? "met" : "missing"
                    }`}
                  >
                    {member.sunday_target_met ? "Đã có CN" : "Chưa có CN"}
                  </span>
                </div>

                <div className="weekend-member-metrics">
                  <div>
                    <span>Chủ nhật</span>
                    <strong>{member.sunday_days}</strong>
                    <small>{member.completed_sunday_days} đã làm</small>
                  </div>
                  <div>
                    <span>Thứ 7</span>
                    <strong>{member.saturday_days}</strong>
                    <small>{member.completed_saturday_days} đã làm</small>
                  </div>
                  <div>
                    <span>Ngày thường</span>
                    <strong>{member.weekday_days}</strong>
                  </div>
                  <div>
                    <span>Điểm tải</span>
                    <strong>{member.weighted_score}</strong>
                  </div>
                </div>

                <div className="weekend-registration-note">
                  Đăng ký kỳ này: CN {member.registered_sunday_shifts} ca · T7{" "}
                  {member.registered_saturday_shifts} ca
                </div>
              </article>
            ))}
          </div>

          <div className="weekend-workload-scroll">
            <table className="weekend-workload-table">
              <thead>
                <tr>
                  <th>Họ tên</th>
                  <th>Giới tính</th>
                  <th>CN tháng</th>
                  <th>T7 tháng</th>
                  <th>Ngày thường</th>
                  <th>Điểm tải</th>
                  <th>Đăng ký CN / T7 kỳ này</th>
                  <th>Nhắc nhở</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong>
                        {member.full_name?.trim() || member.email}
                      </strong>
                    </td>
                    <td>{getGenderLabel(member.gender)}</td>
                    <td>
                      <strong>{member.sunday_days}</strong>
                      <small>{member.completed_sunday_days} đã làm</small>
                    </td>
                    <td>
                      <strong>{member.saturday_days}</strong>
                      <small>{member.completed_saturday_days} đã làm</small>
                    </td>
                    <td>{member.weekday_days}</td>
                    <td>
                      <strong>{member.weighted_score}</strong>
                    </td>
                    <td>
                      CN {member.registered_sunday_shifts} · T7{" "}
                      {member.registered_saturday_shifts}
                    </td>
                    <td>
                      <span
                        className={`weekend-target-badge ${
                          member.sunday_target_met ? "met" : "missing"
                        }`}
                      >
                        {member.sunday_target_met
                          ? "Đã đạt CN tháng"
                          : member.saturday_days === 0
                            ? "Chưa có CN và T7"
                            : "Chưa có CN tháng"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
});
