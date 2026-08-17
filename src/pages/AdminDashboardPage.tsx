import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { getAdminDashboardSummary } from "../features/dashboard/dashboard-api";
import type {
  AdminDashboardSummary,
  DashboardPeriodStatus,
} from "../features/dashboard/types";

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parseDateOnly(value));
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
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

export function AdminDashboardPage() {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getAdminDashboardSummary();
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

  const staffingPercent = useMemo(() => {
    if (!summary || summary.staffing_target <= 0) {
      return 0;
    }

    return Math.min(
      100,
      Math.round((summary.assigned_slots / summary.staffing_target) * 100),
    );
  }, [summary]);

  const value = (number: number | undefined) => {
    if (loading) return "…";
    return String(number ?? 0);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Dashboard</p>
          <h1>Tổng quan</h1>
          <p>Theo dõi thành viên và hoạt động xếp ca của hệ thống.</p>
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
          <div className="stat-icon">♙</div>
          <div>
            <span>Thành viên ACTIVE</span>
            <strong>{value(summary?.active_members)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">◷</div>
          <div>
            <span>Ca trong kỳ</span>
            <strong>{value(summary?.shift_count)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">✓</div>
          <div>
            <span>Đã đăng ký</span>
            <strong>{value(summary?.registered_users)}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">⇄</div>
          <div>
            <span>Yêu cầu thay ca chờ duyệt</span>
            <strong>{value(summary?.pending_cover_requests)}</strong>
          </div>
        </div>
      </div>

      <div className="dashboard-overview-grid">
        <section className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Kỳ đang theo dõi</h2>
              <p>
                Ưu tiên kỳ đang diễn ra; nếu chưa tới kỳ sẽ lấy kỳ gần nhất sắp
                tới.
              </p>
            </div>

            {summary?.period ? (
              <span className={periodStatusClass(summary.period.status)}>
                {periodStatusLabel(summary.period.status)}
              </span>
            ) : null}
          </div>

          {summary?.period ? (
            <>
              <div className="dashboard-period-meta">
                <strong>{summary.period.name}</strong>
                <span>
                  {formatDate(summary.period.start_date)} →{" "}
                  {formatDate(summary.period.end_date)}
                </span>
                <span>
                  Hạn đăng ký:{" "}
                  {formatDateTime(summary.period.registration_deadline)}
                </span>
              </div>

              <div className="dashboard-metrics-grid">
                <div className="dashboard-metric">
                  <span>Ca làm</span>
                  <strong>{summary.shift_count}</strong>
                </div>
                <div className="dashboard-metric">
                  <span>Nhân viên đăng ký</span>
                  <strong>{summary.registered_users}</strong>
                </div>
                <div className="dashboard-metric">
                  <span>Lượt phân công</span>
                  <strong>{summary.assigned_slots}</strong>
                </div>
                <div className="dashboard-metric">
                  <span>Vị trí còn thiếu</span>
                  <strong>{summary.unfilled_slots}</strong>
                </div>
              </div>

              <div className="dashboard-progress">
                <div className="dashboard-progress-row">
                  <span>Mức phủ nhân sự</span>
                  <strong>
                    {summary.assigned_slots}/{summary.staffing_target} vị trí ·{" "}
                    {staffingPercent}%
                  </strong>
                </div>
                <div className="dashboard-progress-track">
                  <div
                    className="dashboard-progress-value"
                    style={{ width: `${staffingPercent}%` }}
                  />
                </div>
              </div>

              <div className="dashboard-panel-actions">
                <Link className="dashboard-inline-link" to="/admin/schedules">
                  Mở bảng xếp lịch
                </Link>
                <Link
                  className="dashboard-inline-link secondary"
                  to="/admin/periods"
                >
                  Xem kỳ xếp ca
                </Link>
              </div>
            </>
          ) : (
            <div className="dashboard-empty-compact">
              <h3>Chưa có kỳ xếp ca</h3>
              <p>Hệ thống chưa có kỳ để tổng hợp dữ liệu Dashboard.</p>
            </div>
          )}
        </section>

        <section className="dashboard-panel">
          <div className="dashboard-panel-header">
            <div>
              <h2>Nhân sự</h2>
              <p>Cơ cấu nhân viên ACTIVE hiện tại.</p>
            </div>
          </div>

          <div className="dashboard-registration-summary">
            <strong>{value(summary?.active_members)}</strong>
            <span>thành viên đang hoạt động</span>
          </div>

          <div className="dashboard-member-split">
            <div>
              <span>Nam</span>
              <strong>{value(summary?.male_members)}</strong>
            </div>
            <div>
              <span>Nữ</span>
              <strong>{value(summary?.female_members)}</strong>
            </div>
          </div>

          <div className="dashboard-panel-actions">
            <Link className="dashboard-inline-link secondary" to="/admin/users">
              Quản lý thành viên
            </Link>
            <Link
              className="dashboard-inline-link secondary"
              to="/admin/shift-cover"
            >
              Duyệt thay ca ({value(summary?.pending_cover_requests)})
            </Link>
          </div>
        </section>
      </div>

      <section className="content-card">
        <div className="content-card-header">
          <div>
            <h2>Quản lý hệ thống</h2>
            <p>Truy cập nhanh các chức năng quản trị.</p>
          </div>
        </div>

        <div className="quick-actions">
          <Link to="/admin/users" className="quick-action">
            <strong>Quản lý thành viên</strong>
            <span>Xem, thêm và chỉnh sửa nhân viên →</span>
          </Link>

          <Link to="/admin/schedules" className="quick-action">
            <strong>Xếp lịch tuần</strong>
            <span>Sinh, duyệt và publish lịch làm →</span>
          </Link>

          <Link to="/admin/shift-cover" className="quick-action">
            <strong>Yêu cầu thay ca</strong>
            <span>
              Xem và duyệt yêu cầu nhân viên nhờ đồng nghiệp thay ca →
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
