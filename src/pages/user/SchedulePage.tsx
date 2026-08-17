import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { getMyPublishedSchedule } from "../../features/schedules/schedule-api";
import type {
  MyPublishedSchedule,
  MyPublishedShift,
} from "../../features/schedules/types";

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
  const dates: string[] = [];
  const cursor = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);

  while (cursor <= end) {
    dates.push(formatDateOnly(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

function formatDateRange(startDate: string, endDate: string): string {
  const formatter = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return `${formatter.format(parseDateOnly(startDate))} - ${formatter.format(
    parseDateOnly(endDate),
  )}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(parseDateOnly(value));
}

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function getTodayDateOnly(): string {
  return formatDateOnly(new Date());
}

export function SchedulePage() {
  const [schedule, setSchedule] = useState<MyPublishedSchedule | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    getMyPublishedSchedule()
      .then((data) => {
        if (mounted) setSchedule(data);
      })
      .catch((error) => {
        if (!mounted) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch làm chính thức.",
        );
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const assignmentsByDate = useMemo(() => {
    const result = new Map<string, MyPublishedShift[]>();

    for (const assignment of schedule?.assignments ?? []) {
      const current = result.get(assignment.shift.shift_date) ?? [];
      current.push(assignment);
      result.set(assignment.shift.shift_date, current);
    }

    for (const assignments of result.values()) {
      assignments.sort((left, right) =>
        left.shift.start_time.localeCompare(right.shift.start_time),
      );
    }

    return result;
  }, [schedule?.assignments]);

  const dates = useMemo(() => {
    if (!schedule) return [];
    return buildDateRange(schedule.period.start_date, schedule.period.end_date);
  }, [schedule]);

  const today = useMemo(() => getTodayDateOnly(), []);

  const todayAssignments = useMemo(
    () => assignmentsByDate.get(today) ?? [],
    [assignmentsByDate, today],
  );

  return (
    <div className="page my-schedule-page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Lịch làm</p>
          <h1>Lịch làm chính thức</h1>
          <p>
            Chỉ hiển thị lịch đã publish. Nếu Admin chỉnh lịch đã publish, dữ
            liệu mới sẽ xuất hiện khi tải lại trang.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="period-form-message error" role="alert">
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải lịch làm</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : !schedule ? (
        <section className="content-card empty-state">
          <h2>Chưa có lịch được publish</h2>
          <p>
            Khi Admin publish lịch chính thức, lịch của bạn sẽ xuất hiện ở đây.
          </p>
        </section>
      ) : (
        <>
          <section className="my-schedule-hero">
            <div>
              <span className="my-schedule-label">Đã publish</span>
              <h2>{schedule.period.name}</h2>
              <p>
                {formatDateRange(
                  schedule.period.start_date,
                  schedule.period.end_date,
                )}
              </p>
            </div>

            <div className="my-schedule-total">
              <strong>{schedule.assignments.length}</strong>
              <span>ca của bạn</span>
            </div>
          </section>

          {todayAssignments.length > 0 && (
            <section
              className="my-schedule-today-alert"
              aria-label="Ca làm hôm nay"
            >
              <div>
                <span>Hôm nay</span>
                <strong>
                  Bạn có {todayAssignments.length} ca làm cần chú ý
                </strong>
              </div>

              <div className="my-schedule-today-times">
                {todayAssignments.map((assignment) => (
                  <span key={assignment.assignment_id}>
                    {assignment.shift.name} ·{" "}
                    {formatTime(assignment.shift.start_time)} -{" "}
                    {formatTime(assignment.shift.end_time)}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="my-schedule-day-list">
            {dates.map((date) => {
              const assignments = assignmentsByDate.get(date) ?? [];
              const isToday = date === today;
              const isTodayWithShift = isToday && assignments.length > 0;

              return (
                <article
                  className={`my-schedule-day-card${
                    isTodayWithShift ? " today-with-shift" : ""
                  }`}
                  key={date}
                >
                  <div className="my-schedule-day-heading">
                    <div>
                      <span>{formatDate(date)}</span>
                      <h3>{date}</h3>
                    </div>

                    <div className="my-schedule-day-status">
                      {isTodayWithShift && (
                        <span className="my-schedule-today-badge">
                          Hôm nay · Có ca
                        </span>
                      )}

                      <strong>
                        {assignments.length > 0
                          ? `${assignments.length} ca`
                          : "Nghỉ"}
                      </strong>
                    </div>
                  </div>

                  {assignments.length > 0 ? (
                    <div className="my-schedule-shifts">
                      {assignments.map((assignment) => (
                        <div
                          className="my-schedule-shift"
                          key={assignment.assignment_id}
                        >
                          <div className="my-schedule-time">
                            <strong>
                              {formatTime(assignment.shift.start_time)}
                            </strong>
                            <span>
                              đến {formatTime(assignment.shift.end_time)}
                            </span>
                          </div>

                          <div className="my-schedule-shift-info">
                            <strong>{assignment.shift.name}</strong>
                            <span>Lịch làm chính thức</span>
                          </div>

                          <div className="my-schedule-shift-actions">
                            <span className="my-schedule-confirmed">
                              Đã phân công
                            </span>
                            {date >= today && (
                              <Link
                                className="my-schedule-cover-button"
                                to={`/user/shift-cover?assignment=${assignment.assignment_id}`}
                              >
                                Nhờ đồng nghiệp thay ca
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">
                      <p>Không có ca làm trong ngày này.</p>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
