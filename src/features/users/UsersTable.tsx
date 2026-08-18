import type { AdminUser } from "./types.ts";

type UsersTableProps = {
  users: AdminUser[];
  activeUserId: string | null;
  pendingUserId: string | null;
  onEdit: (user: AdminUser) => void;
  onToggleStatus: (user: AdminUser) => Promise<void>;
  onApprove: (user: AdminUser) => Promise<void>;
  onReject: (user: AdminUser) => Promise<void>;
  onResetPassword: (user: AdminUser) => void;
};

function getStatusLabel(user: AdminUser) {
  if (user.status === "PENDING") return "Chờ duyệt";
  if (user.status === "ACTIVE") return "Đang hoạt động";
  return "Đã khóa";
}

function getStatusClass(user: AdminUser) {
  return user.status === "ACTIVE" ? "is-active" : "is-inactive";
}

function getZaloUrl(phoneNumber: string): string {
  const normalized = phoneNumber.replace(/[^0-9]/g, "");
  return `https://zalo.me/${normalized}`;
}

export function UsersTable({
  activeUserId,
  onApprove,
  onEdit,
  onReject,
  onResetPassword,
  onToggleStatus,
  pendingUserId,
  users,
}: UsersTableProps) {
  const pendingCount = users.filter((user) => user.status === "PENDING").length;

  return (
    <section className="users-table-card">
      <div className="section-heading">
        <div>
          <h2>Danh sách thành viên</h2>
          <p>Quản lý tài khoản nhân viên và duyệt các tài khoản tự đăng ký.</p>
        </div>

        <div className="users-count">
          {users.length} thành viên
          {pendingCount > 0 ? ` · ${pendingCount} chờ duyệt` : ""}
        </div>
      </div>

      <div className="table-scroll">
        <table className="users-table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Họ tên</th>
              <th>Giới tính</th>
              <th>Liên hệ</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th>Ca/tuần</th>
              <th>Ca/ngày</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {users.map((user) => {
              const isPendingRequest = pendingUserId === user.id;

              return (
                <tr
                  key={user.id}
                  className={activeUserId === user.id ? "is-active-row" : ""}
                >
                  <td>{user.email}</td>
                  <td>{user.full_name ?? "-"}</td>
                  <td>
                    {user.gender === "MALE"
                      ? "Nam"
                      : user.gender === "FEMALE"
                        ? "Nữ"
                        : "-"}
                  </td>
                  <td>
                    {user.phone_number ? (
                      <div className="user-contact-cell">
                        <strong>{user.phone_number}</strong>
                        <div className="user-contact-actions">
                          <a
                            className="user-contact-link"
                            href={`tel:${user.phone_number}`}
                          >
                            Gọi
                          </a>
                          <a
                            className="user-contact-link zalo"
                            href={getZaloUrl(user.phone_number)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Zalo
                          </a>
                        </div>
                      </div>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>{user.role === "ADMIN" ? "Admin" : "Nhân viên"}</td>
                  <td>
                    <span className={`status-pill ${getStatusClass(user)}`}>
                      {getStatusLabel(user)}
                    </span>
                  </td>
                  <td>{user.max_shifts_per_week}</td>
                  <td>{user.max_shifts_per_day}</td>
                  <td>
                    {user.status === "PENDING" ? (
                      <div className="table-actions">
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => void onApprove(user)}
                          disabled={isPendingRequest}
                        >
                          {isPendingRequest ? "Đang xử lý..." : "Duyệt"}
                        </button>

                        <button
                          type="button"
                          className="ghost-button danger"
                          onClick={() => void onReject(user)}
                          disabled={isPendingRequest}
                        >
                          Từ chối
                        </button>
                      </div>
                    ) : (
                      <div className="table-actions">
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onEdit(user)}
                          disabled={isPendingRequest}
                        >
                          Sửa
                        </button>

                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => void onToggleStatus(user)}
                          disabled={isPendingRequest}
                        >
                          {isPendingRequest
                            ? "Đang cập nhật..."
                            : user.status === "ACTIVE"
                              ? "Khóa"
                              : "Mở khóa"}
                        </button>

                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => onResetPassword(user)}
                          disabled={isPendingRequest}
                        >
                          Đặt lại MK
                        </button>
                      </div>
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
