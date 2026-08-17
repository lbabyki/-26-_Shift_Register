import type { AutomationHealth, PeriodAutomationConfig } from "./types";

type PeriodAutomationCardProps = {
  config: PeriodAutomationConfig;
  health: AutomationHealth | null;
  onEdit: () => void;
  onRefreshHealth: () => void;
  isRefreshingHealth: boolean;
};

function formatDateTime(value: string | null): string {
  if (!value) return "Chưa có";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function statusLabel(value: boolean): string {
  return value ? "Hoạt động" : "Không hoạt động";
}

function runStatusLabel(value: string | null): string {
  if (!value) return "Chưa có lần chạy";
  if (value.toLowerCase() === "succeeded") return "Thành công";
  if (value.toLowerCase() === "failed") return "Thất bại";
  return value;
}

export function PeriodAutomationCard({
  config,
  health,
  onEdit,
  onRefreshHealth,
  isRefreshingHealth,
}: PeriodAutomationCardProps) {
  return (
    <section className="period-automation-card">
      <div className="automation-card-top">
        <div>
          <div className="automation-title-row">
            <h2>Tự động hóa hệ thống</h2>

            <span
              className={`automation-status ${
                health?.period_creation.operational ? "enabled" : "disabled"
              }`}
            >
              <span className="automation-status-dot" />
              {health
                ? statusLabel(health.period_creation.operational)
                : config.auto_create_enabled
                  ? "Đang bật cấu hình"
                  : "Đang tắt"}
            </span>
          </div>

          <p className="automation-description">
            Phần này kiểm tra cả cấu hình nghiệp vụ và engine thực tế
            (pg_cron/trigger), không chỉ trạng thái bật/tắt trên form.
          </p>
        </div>

        <div className="period-header-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={onRefreshHealth}
            disabled={isRefreshingHealth}
          >
            {isRefreshingHealth ? "Đang kiểm tra..." : "Kiểm tra hoạt động"}
          </button>

          <button
            type="button"
            className="secondary-button automation-config-button"
            onClick={onEdit}
          >
            Cấu hình tạo kỳ
          </button>
        </div>
      </div>

      <div className="automation-config-summary">
        <div className="automation-summary-item">
          <span className="automation-summary-label">Tạo kỳ trước</span>
          <strong>{config.create_days_before_start} ngày</strong>
        </div>

        <div className="automation-summary-item">
          <span className="automation-summary-label">Deadline trước</span>
          <strong>{config.deadline_days_before_start} ngày</strong>
        </div>

        <div className="automation-summary-item">
          <span className="automation-summary-label">Giờ deadline</span>
          <strong>{config.deadline_time.slice(0, 5)}</strong>
        </div>

        <div className="automation-summary-item">
          <span className="automation-summary-label">Chu kỳ</span>
          <strong>Thứ 2 → Chủ nhật</strong>
        </div>
      </div>

      {health && (
        <div className="automation-config-summary">
          <div className="automation-summary-item">
            <span className="automation-summary-label">Tự động tạo kỳ</span>
            <strong>
              {health.period_creation.operational
                ? "✓ Engine hoạt động"
                : "⚠ Chưa hoạt động"}
            </strong>
            <small>
              Cron {health.period_creation.cron_active ? "ACTIVE" : "INACTIVE"}
              {health.period_creation.cron_schedule
                ? ` · ${health.period_creation.cron_schedule}`
                : ""}
            </small>
            <small>
              Lần chạy: {runStatusLabel(health.period_creation.last_run_status)}{" "}
              · {formatDateTime(health.period_creation.last_run_started_at)}
            </small>
            <small>
              Kỳ AUTO gần nhất:{" "}
              {formatDateTime(health.period_creation.last_auto_period_at)}
            </small>
          </div>

          <div className="automation-summary-item">
            <span className="automation-summary-label">Tự động tạo ca</span>
            <strong>
              {health.shift_creation.operational
                ? "✓ Trigger hoạt động"
                : "⚠ Chưa hoạt động"}
            </strong>
            <small>
              Trigger{" "}
              {health.shift_creation.trigger_enabled ? "ENABLED" : "DISABLED"}
            </small>
            <small>
              Config đang bật: {health.shift_creation.enabled_config_count}/
              {health.shift_creation.total_config_count}
            </small>
            <small>
              Ca AUTO gần nhất:{" "}
              {formatDateTime(health.shift_creation.last_auto_shift_at)}
            </small>
          </div>

          <div className="automation-summary-item">
            <span className="automation-summary-label">
              Đóng kỳ + sinh lịch
            </span>
            <strong>
              {health.schedule_generation.operational
                ? "✓ Cron hoạt động"
                : "⚠ Chưa hoạt động"}
            </strong>
            <small>
              Cron{" "}
              {health.schedule_generation.cron_active ? "ACTIVE" : "INACTIVE"}
              {health.schedule_generation.cron_schedule
                ? ` · ${health.schedule_generation.cron_schedule}`
                : ""}
            </small>
            <small>
              Lần chạy:{" "}
              {runStatusLabel(health.schedule_generation.last_run_status)} ·{" "}
              {formatDateTime(health.schedule_generation.last_run_started_at)}
            </small>
          </div>
        </div>
      )}
    </section>
  );
}
