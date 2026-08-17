import { useEffect, useState } from "react";

import { listAuditLogs } from "../../features/audit/audit-api";
import type { AuditLog } from "../../features/audit/types";

const ACTION_LABELS: Record<string, string> = {
  CREATE_PERIOD: "Tạo kỳ xếp ca",
  UPDATE_PERIOD: "Chỉnh sửa kỳ",
  CLOSE_PERIOD_REGISTRATION: "Đóng đăng ký",
  CHANGE_PERIOD_STATUS: "Thay đổi trạng thái",
  DELETE_PERIOD: "Xóa kỳ",
};

function formatDateTime(value: string) {
  const date = new Date(value);

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date);
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLogs(await listAuditLogs());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể tải nhật ký.");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Hệ thống</p>

          <h1>Nhật ký Admin</h1>

          <p>Theo dõi các thao tác quản trị quan trọng trong hệ thống.</p>
        </div>
      </div>

      {error && <div className="page-alert error">{error}</div>}

      <section className="content-card">
        {loading ? (
          <p>Đang tải nhật ký...</p>
        ) : logs.length === 0 ? (
          <div className="empty-state">
            <h2>Chưa có nhật ký</h2>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Admin</th>
                  <th>Hành động</th>
                  <th>Đối tượng</th>
                </tr>
              </thead>

              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTime(log.created_at)}</td>

                    <td>{log.actor_email ?? "System"}</td>

                    <td>
                      <strong>{ACTION_LABELS[log.action] ?? log.action}</strong>
                    </td>

                    <td>{log.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
