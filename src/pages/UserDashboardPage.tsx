import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { getUserDashboardSummary } from "../features/dashboard/dashboard-api";
import type {
  DashboardPeriodStatus,
  UserDashboardSummary,
} from "../features/dashboard/types";

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function todayDateOnly(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(parseDateOnly(value));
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

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function periodStatusLabel(status: DashboardPeriodStatus): string {
  const labels: Record<DashboardPeriodStatus, string> = {
    OPEN: "Đang mở đăng ký",
    REGISTRATION_CLOSED: "Đã đóng đăng ký",
    GENERATING: "Đang xếp lịch",
    DRAFT: "Lịch nháp",
    APPROVED: "Đã duyệt",
    PUBLISHED: "Đã publish",
  };
  return labels[status];
}

function periodStatusClass(status: DashboardPeriodStatus): string {
  return `dashboard-status-badge is-${status.toLowerCase().replaceAll("_", "-")}`;
}

export function UserDashboardPage() {
  const [summary, setSummary] = useState<UserDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getUserDashboardSummary();
      setSummary(data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải dữ liệu Dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const value = (number: number | undefined) => {
    if (loading) return "…";
    return String(number ?? 0);
  };

  const today = todayDateOnly();

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Dashboard</p>
          <h1>Lịch làm của tôi</h1>
          <p>Theo dõi ca làm và đăng ký lịch cho tuần tiếp theo.</p>
        </div>
      </div>

      {error ? (
        <div className="dashboard-state-message">
          {error}
          <button type="button" onClick={() => void loadSummary()}>
            Thử lại
          </button>
        </div>
      ) : null}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">▦</div>
          <div>
            <span>Ca được xếp</span>
            <strong>{value(summary?.published_assignment_count)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">✓</div>
          <div>
            <span>Ca đã đăng ký</span>
            <strong>{value(summary?.registered_shift_count)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">⇄</div>
          <div>
            <span>Yêu cầu thay ca đang chờ</span>
            <strong>{value(summary?.pending_cover_requests)}</strong>
          </div>
        </div>
      </div>

      <div className="dashboard-overview-grid">
        <section className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Ca làm sắp tới</h2>
              <p>
                Chỉ hiển thị ca thuộc lịch chính thức đã được Admin publish.
              </p>
            </div>
            {summary?.published_period ? (
              <span
                className={periodStatusClass(summary.published_period.status)}
              >
                {periodStatusLabel(summary.published_period.status)}
              </span>
            ) : null}
          </div>

          {summary?.published_period && summary.published_schedule ? (
            <>
              <div className="dashboard-period-meta">
                <strong>{summary.published_period.name}</strong>
                <span>
                  {formatDateRange(
                    summary.published_period.start_date,
                    summary.published_period.end_date,
                  )}
                </span>
                {summary.today_shift_count > 0 ? (
                  <span>
                    Hôm nay có <strong>{summary.today_shift_count}</strong> ca
                  </span>
                ) : null}
              </div>

              {summary.next_shifts.length > 0 ? (
                <div className="dashboard-next-shifts">
                  {summary.next_shifts.map((shift) => (
                    <div
                      className="dashboard-next-shift"
                      key={shift.assignment_id}
                    >
                      <div className="dashboard-next-shift-date">
                        {formatDate(shift.shift_date)}
                      </div>
                      <div className="dashboard-next-shift-main">
                        <strong>{shift.shift_name}</strong>
                        <span>
                          {formatTime(shift.start_time)} -{" "}
                          {formatTime(shift.end_time)}
                        </span>
                      </div>
                      {shift.shift_date === today ? (
                        <span className="dashboard-today-badge">HÔM NAY</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dashboard-empty-compact">
                  <h3>Không còn ca sắp tới</h3>
                  <p>
                    Lịch đã publish nhưng bạn không có ca nào từ hôm nay trở đi.
                  </p>
                </div>
              )}

              <div className="dashboard-panel-actions">
                <Link className="dashboard-inline-link" to="/user/schedule">
                  Xem toàn bộ lịch làm
                </Link>
                {summary.published_assignment_count > 0 ? (
                  <Link
                    className="dashboard-inline-link secondary"
                    to="/user/shift-cover"
                  >
                    Nhờ đồng nghiệp thay ca
                  </Link>
                ) : null}
              </div>
            </>
          ) : (
            <div className="dashboard-empty-compact">
              <h3>Chưa có lịch được publish</h3>
              <p>
                Lịch chính thức sẽ xuất hiện sau khi Admin duyệt và publish.
              </p>
              <div
                className="dashboard-panel-actions"
                style={{ justifyContent: "center" }}
              >
                <Link
                  className="dashboard-inline-link secondary"
                  to="/user/schedule"
                >
                  Xem lịch làm
                </Link>
              </div>
            </div>
          )}
        </section>

        <section className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Đăng ký ca</h2>
              <p>Tình trạng đăng ký của kỳ gần nhất.</p>
            </div>
            {summary?.registration_period ? (
              <span
                className={periodStatusClass(
                  summary.registration_period.status,
                )}
              >
                {periodStatusLabel(summary.registration_period.status)}
              </span>
            ) : null}
          </div>

          {summary?.registration_period ? (
            <>
              <strong>{summary.registration_period.name}</strong>
              <div className="dashboard-registration-summary">
                <strong>{summary.registered_shift_count}</strong>
                <span>/ {summary.registration_total_shifts} ca đã chọn</span>
              </div>

              <div className="dashboard-period-meta">
                <span>
                  {formatDateRange(
                    summary.registration_period.start_date,
                    summary.registration_period.end_date,
                  )}
                </span>
                <span>
                  Hạn đăng ký:{" "}
                  {formatDateTime(
                    summary.registration_period.registration_deadline,
                  )}
                </span>
              </div>

              <div className="dashboard-member-split">
                <div>
                  <span>Tối đa / tuần</span>
                  <strong>{summary.max_shifts_per_week}</strong>
                </div>
                <div>
                  <span>Tối đa / ngày</span>
                  <strong>{summary.max_shifts_per_day}</strong>
                </div>
              </div>

              <div className="dashboard-panel-actions">
                <Link className="dashboard-inline-link" to="/user/availability">
                  {summary.registration_period.status === "OPEN"
                    ? "Đăng ký / chỉnh ca"
                    : "Xem ca đã đăng ký"}
                </Link>
              </div>
            </>
          ) : (
            <div className="dashboard-empty-compact">
              <h3>Chưa có kỳ đăng ký</h3>
              <p>Khi kỳ mới được mở, thông tin đăng ký sẽ xuất hiện tại đây.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
