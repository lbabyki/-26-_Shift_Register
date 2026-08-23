import { memo, useMemo, useState } from "react";

import type {
  ScheduleRegistrationMember,
  ScheduleRegisteredShift,
} from "./types";

type ScheduleRegistrationOverviewProps = {
  members: ScheduleRegistrationMember[];
  isLoading: boolean;
};

const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatShiftLabel(shift: ScheduleRegisteredShift): string {
  const date = parseDateOnly(shift.shift_date);
  const weekday = WEEKDAY_LABELS[date.getDay()] ?? "--";
  const dayMonth = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);

  return `${weekday} ${dayMonth} · ${shift.name} · ${shift.start_time.slice(0, 5)}-${shift.end_time.slice(0, 5)}`;
}

function getGenderLabel(gender: ScheduleRegistrationMember["gender"]): string {
  if (gender === "MALE") return "Nam";
  if (gender === "FEMALE") return "Nữ";
  return "Chưa xác định";
}

export const ScheduleRegistrationOverview = memo(
  function ScheduleRegistrationOverview({
    members,
    isLoading,
  }: ScheduleRegistrationOverviewProps) {
    const [query, setQuery] = useState("");

    const rows = useMemo(() => {
      const normalized = query.trim().toLocaleLowerCase("vi");

      return members.filter((member) => {
        if (!normalized) return true;

        return `${member.full_name ?? ""} ${member.email}`
          .toLocaleLowerCase("vi")
          .includes(normalized);
      });
    }, [members, query]);

    const totalSelections = useMemo(
      () =>
        members.reduce(
          (sum, member) => sum + member.registered_shifts.length,
          0,
        ),
      [members],
    );

    const assignedSelections = useMemo(
      () =>
        members.reduce(
          (sum, member) =>
            sum +
            member.registered_shifts.filter((shift) => shift.assigned).length,
          0,
        ),
      [members],
    );

    return (
      <section className="schedule-registration-card">
        <div className="schedule-registration-heading">
          <div>
            <p className="page-kicker">Availability</p>
            <h2>Nhân viên đã đăng ký ca nào?</h2>
            <p>
              Xem chính xác ca từng nhân viên có thể làm và đối chiếu nhanh với
              ca đã được phân công.
            </p>
          </div>

          <div className="schedule-registration-summary">
            <div>
              <span>Nhân viên</span>
              <strong>{members.length}</strong>
            </div>
            <div>
              <span>Lượt đăng ký</span>
              <strong>{totalSelections}</strong>
            </div>
            <div>
              <span>Đã xếp đúng ca đăng ký</span>
              <strong>{assignedSelections}</strong>
            </div>
          </div>
        </div>

        <div className="schedule-registration-search">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm nhân viên theo tên hoặc email..."
          />
        </div>

        {isLoading ? (
          <div className="schedule-registration-state">
            Đang tải đăng ký ca...
          </div>
        ) : rows.length === 0 ? (
          <div className="schedule-registration-state">
            Chưa có nhân viên đăng ký ca trong kỳ này.
          </div>
        ) : (
          <div className="schedule-registration-list">
            {rows.map((member) => {
              const assignedCount = member.registered_shifts.filter(
                (shift) => shift.assigned,
              ).length;

              return (
                <article
                  key={member.id}
                  className="schedule-registration-member"
                >
                  <div className="schedule-registration-member-head">
                    <div>
                      <strong>
                        {member.full_name?.trim() || "Chưa cập nhật tên"}
                      </strong>
                      <span>{getGenderLabel(member.gender)}</span>
                    </div>
                    <span>
                      {assignedCount}/{member.registered_shifts.length} ca đăng
                      ký đã được xếp
                    </span>
                  </div>

                  <div className="schedule-registration-shifts">
                    {member.registered_shifts.map((shift) => (
                      <div
                        key={shift.shift_id}
                        className={`schedule-registration-shift ${
                          shift.assigned ? "assigned" : ""
                        }`}
                      >
                        <span>{formatShiftLabel(shift)}</span>
                        <strong>
                          {shift.assigned ? "Đã xếp" : "Chưa xếp"}
                        </strong>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  },
);
