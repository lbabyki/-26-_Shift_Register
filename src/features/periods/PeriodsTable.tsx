import type { SchedulingPeriod, SchedulingPeriodStatus } from "./types";

type PeriodsTableProps = {
  periods: SchedulingPeriod[];
  pendingPeriodId: string | null;

  onEdit: (period: SchedulingPeriod) => void;

  onCloseRegistration: (period: SchedulingPeriod) => Promise<void>;

  onDelete: (period: SchedulingPeriod) => Promise<void>;

  onReopenRegistration: (period: SchedulingPeriod) => void;
};

const STATUS_LABELS: Record<SchedulingPeriodStatus, string> = {
  OPEN: "Đang mở đăng ký",
  REGISTRATION_CLOSED: "Đã đóng đăng ký",
  GENERATING: "Đang xếp lịch",
  DRAFT: "Bản nháp",
  APPROVED: "Đã duyệt",
  PUBLISHED: "Đã công bố",
};

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN").format(
    new Date(year, month - 1, day),
  );
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function statusClass(status: SchedulingPeriodStatus) {
  return `period-status-${status.toLowerCase().replaceAll("_", "-")}`;
}

export function PeriodsTable({
  periods,
  pendingPeriodId,
  onEdit,
  onCloseRegistration,
  onDelete,
  onReopenRegistration,
}: PeriodsTableProps) {
  return (
    <section className="periods-table-card">
      <div className="section-heading">
        <div>
          <h2>Danh sách kỳ xếp ca</h2>
          <p>Quản lý các kỳ đăng ký và xếp lịch theo tuần.</p>
        </div>

        <div className="periods-count">{periods.length} kỳ</div>
      </div>

      {periods.length === 0 ? (
        <div className="periods-empty">
          <h3>Chưa có kỳ xếp ca</h3>

          <p>Tạo kỳ đầu tiên để bắt đầu nhận đăng ký lịch từ thành viên.</p>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="periods-table">
            <thead>
              <tr>
                <th>Tên kỳ</th>
                <th>Thời gian</th>
                <th>Hạn đăng ký</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {periods.map((period) => {
                const isPending = pendingPeriodId === period.id;

                return (
                  <tr key={period.id}>
                    <td>
                      <strong>{period.name}</strong>
                    </td>

                    <td>
                      {formatDate(period.start_date)}
                      {" → "}
                      {formatDate(period.end_date)}
                    </td>

                    <td>{formatDateTime(period.registration_deadline)}</td>

                    <td>
                      <span
                        className={`period-status-pill ${statusClass(
                          period.status,
                        )}`}
                      >
                        {STATUS_LABELS[period.status]}
                      </span>
                    </td>

                    <td>
                      {period.status === "OPEN" && (
                        <div className="table-actions">
                          <button
                            type="button"
                            className="ghost-button"
                            onClick={() => onEdit(period)}
                            disabled={isPending}
                          >
                            Sửa
                          </button>

                          <button
                            type="button"
                            className="ghost-button"
                            onClick={() => void onCloseRegistration(period)}
                            disabled={isPending}
                          >
                            {isPending ? "Đang xử lý..." : "Đóng đăng ký"}
                          </button>

                          <button
                            type="button"
                            className="ghost-button danger"
                            onClick={() => void onDelete(period)}
                            disabled={isPending}
                          >
                            Xóa
                          </button>
                        </div>
                      )}

                      {period.status === "REGISTRATION_CLOSED" && (
                        <div className="table-actions">
                          <button
                            type="button"
                            className="ghost-button"
                            onClick={() => onReopenRegistration(period)}
                            disabled={isPending}
                          >
                            Mở lại đăng ký
                          </button>
                        </div>
                      )}

                      {!["OPEN", "REGISTRATION_CLOSED"].includes(
                        period.status,
                      ) && (
                        <span className="table-muted">Không có thao tác</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
