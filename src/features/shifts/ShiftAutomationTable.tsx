import type { ShiftAutomationConfig } from "./types";

type ShiftAutomationTableProps = {
  configs: ShiftAutomationConfig[];
  pendingConfigId: string | null;
  onEdit: (config: ShiftAutomationConfig) => void;
  onToggle: (config: ShiftAutomationConfig) => Promise<void>;
  onDelete: (config: ShiftAutomationConfig) => Promise<void>;
};

const WEEKDAY_LABELS: Record<number, string> = {
  1: "T2",
  2: "T3",
  3: "T4",
  4: "T5",
  5: "T6",
  6: "T7",
  7: "CN",
};

function formatTime(value: string) {
  return value.slice(0, 5);
}

function formatWeekdays(weekdays: number[]) {
  if (weekdays.length === 7) {
    return "T2 → CN";
  }

  return [...weekdays]
    .sort((a, b) => a - b)
    .map((day) => WEEKDAY_LABELS[day] ?? String(day))
    .join(", ");
}

export function ShiftAutomationTable({
  configs,
  pendingConfigId,
  onEdit,
  onToggle,
  onDelete,
}: ShiftAutomationTableProps) {
  return (
    <section className="shift-automation-card">
      <div className="section-heading shift-automation-heading">
        <div>
          <h2>Cấu hình tự động tạo ca</h2>
          <p>
            Mỗi cấu hình là một loại ca. Khi có kỳ mới, hệ thống tự sinh ca từ
            các cấu hình đang bật.
          </p>
        </div>

        <div className="shift-automation-count">
          {configs.filter((config) => config.enabled).length}/{configs.length} đang bật
        </div>
      </div>

      {configs.length === 0 ? (
        <div className="shifts-empty compact">
          <h3>Chưa có cấu hình tự động</h3>
          <p>Thêm cấu hình như Ca sáng, Ca chiều hoặc Ca tối.</p>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="shift-automation-table">
            <thead>
              <tr>
                <th>Loại ca</th>
                <th>Thời gian</th>
                <th>Ngày áp dụng</th>
                <th>Người cần</th>
                <th>Nam</th>
                <th>Nữ</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {configs.map((config) => {
                const isPending = pendingConfigId === config.id;

                return (
                  <tr key={config.id}>
                    <td>
                      <strong>{config.name}</strong>
                    </td>
                    <td>
                      {formatTime(config.start_time)} – {formatTime(config.end_time)}
                    </td>
                    <td>{formatWeekdays(config.weekdays)}</td>
                    <td>{config.required_workers}</td>
                    <td>{config.min_male}</td>
                    <td>{config.min_female}</td>
                    <td>
                      <span
                        className={`automation-status ${
                          config.enabled ? "enabled" : "disabled"
                        }`}
                      >
                        <span className="automation-status-dot" />
                        {config.enabled ? "Đang bật" : "Đang tắt"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onEdit(config)}
                          disabled={isPending}
                        >
                          Sửa
                        </button>

                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => void onToggle(config)}
                          disabled={isPending}
                        >
                          {config.enabled ? "Tắt" : "Bật"}
                        </button>

                        <button
                          type="button"
                          className="ghost-button danger"
                          onClick={() => void onDelete(config)}
                          disabled={isPending}
                        >
                          Xóa
                        </button>
                      </div>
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
