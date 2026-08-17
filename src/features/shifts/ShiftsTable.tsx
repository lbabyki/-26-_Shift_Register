import type { Shift } from "./types";

type ShiftsTableProps = {
  shifts: Shift[];
  pendingShiftId: string | null;
  canManage: boolean;
  onEdit: (shift: Shift) => void;
  onDelete: (shift: Shift) => Promise<void>;
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(year, month - 1, day));
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

export function ShiftsTable({
  shifts,
  pendingShiftId,
  canManage,
  onEdit,
  onDelete,
}: ShiftsTableProps) {
  if (shifts.length === 0) {
    return (
      <section className="shifts-table-card">
        <div className="shifts-empty">
          <h3>Chưa có ca làm</h3>
          <p>
            Tạo ca thủ công hoặc chạy cấu hình tự động cho kỳ xếp ca hiện tại.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="shifts-table-card">
      <div className="section-heading">
        <div>
          <h2>Danh sách ca</h2>
          <p>Có {shifts.length} ca trong kỳ hiện tại.</p>
        </div>
      </div>

      <div className="table-scroll">
        <table className="shifts-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Ca</th>
              <th>Thời gian</th>
              <th>Người cần</th>
              <th>Nam</th>
              <th>Nữ</th>
              <th>Nguồn</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {shifts.map((shift) => {
              const isPending = pendingShiftId === shift.id;

              return (
                <tr key={shift.id}>
                  <td>{formatDate(shift.shift_date)}</td>
                  <td>
                    <strong>{shift.name}</strong>
                  </td>
                  <td>
                    {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                  </td>
                  <td>{shift.required_workers}</td>
                  <td>{shift.min_male}</td>
                  <td>{shift.min_female}</td>
                  <td>
                    <span
                      className={`shift-source-badge ${
                        shift.creation_source === "AUTO" ? "auto" : "manual"
                      }`}
                    >
                      {shift.creation_source === "AUTO" ? "Tự động" : "Thủ công"}
                    </span>
                  </td>
                  <td>
                    {canManage ? (
                      <div className="table-actions">
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onEdit(shift)}
                          disabled={isPending}
                        >
                          Sửa
                        </button>

                        <button
                          type="button"
                          className="ghost-button danger"
                          onClick={() => void onDelete(shift)}
                          disabled={isPending}
                        >
                          {isPending ? "Đang xử lý..." : "Xóa"}
                        </button>
                      </div>
                    ) : (
                      <span className="table-muted">Đã khóa chỉnh sửa</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
