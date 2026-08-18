import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { PasswordResetModal } from "../../features/security/PasswordResetModal";
import { SelfPasswordForm } from "../../features/security/SelfPasswordForm";
import {
  createAdminAccount,
  listOwnerAccounts,
  resetManagedAccountPassword,
  updateAdminAccount,
} from "../../features/security/security-api";
import type {
  OwnerManagedAccount,
  PasswordSecurityMetadata,
  SecurityAccountRole,
  SecurityAccountStatus,
} from "../../features/security/types";
import { useAuth } from "../../features/auth/useAuth";

function roleLabel(role: SecurityAccountRole): string {
  if (role === "OWNER") return "Owner";
  if (role === "ADMIN") return "Admin";
  return "User";
}

function statusLabel(status: SecurityAccountStatus): string {
  if (status === "ACTIVE") return "Đang hoạt động";
  if (status === "PENDING") return "Chờ duyệt";
  return "Đã khóa";
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Chưa ghi nhận";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function passwordSourceLabel(
  source: PasswordSecurityMetadata["last_change_source"] | undefined,
): string {
  switch (source) {
    case "ACCOUNT_CREATED":
      return "Tạo tài khoản";
    case "SELF_CHANGE":
      return "Tự đổi";
    case "RECOVERY":
      return "Khôi phục";
    case "ADMIN_RESET":
      return "Admin đặt lại";
    case "OWNER_RESET":
      return "Owner đặt lại";
    default:
      return "Chưa xác định";
  }
}

type CreateAdminModalProps = {
  open: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: {
    email: string;
    full_name: string;
    password: string;
  }) => Promise<void>;
};

function CreateAdminModal({
  open,
  isSubmitting,
  onClose,
  onSubmit,
}: CreateAdminModalProps) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (!fullName.trim()) {
      setValidationError("Họ tên Admin không được để trống.");
      return;
    }

    if (password.length < 6) {
      setValidationError("Mật khẩu phải có ít nhất 6 ký tự.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Mật khẩu xác nhận không khớp.");
      return;
    }

    await onSubmit({
      email: email.trim(),
      full_name: fullName.trim(),
      password,
    });
  };

  return createPortal(
    <div
      className="security-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        className="security-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-admin-title"
      >
        <div className="security-modal-header">
          <div>
            <span className="security-eyebrow">Owner</span>
            <h2 id="create-admin-title">Tạo tài khoản Admin</h2>
            <p>Chỉ Owner có thể tạo tài khoản quản trị mới.</p>
          </div>
          <button
            type="button"
            className="security-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>

        <form className="security-form-grid" onSubmit={handleSubmit}>
          <div className="field field-span-2">
            <label htmlFor="owner-admin-full-name">Họ tên</label>
            <input
              id="owner-admin-full-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="field field-span-2">
            <label htmlFor="owner-admin-email">Email</label>
            <input
              id="owner-admin-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="owner-admin-password">Mật khẩu ban đầu</label>
            <input
              id="owner-admin-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={6}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="owner-admin-password-confirm">Xác nhận</label>
            <input
              id="owner-admin-password-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={6}
              disabled={isSubmitting}
              required
            />
          </div>

          {validationError && (
            <div className="page-alert error field-span-2" role="alert">
              {validationError}
            </div>
          )}

          <div className="security-modal-actions field-span-2">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Đang tạo..." : "Tạo Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

type EditAdminModalProps = {
  account: OwnerManagedAccount | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: {
    id: string;
    full_name: string;
    status: "ACTIVE" | "INACTIVE";
  }) => Promise<void>;
};

function EditAdminModal({
  account,
  isSubmitting,
  onClose,
  onSubmit,
}: EditAdminModalProps) {
  const [fullName, setFullName] = useState(account?.full_name ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(
    account?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  );

  useEffect(() => {
    setFullName(account?.full_name ?? "");
    setStatus(account?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
  }, [account]);

  if (!account) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fullName.trim()) return;

    await onSubmit({
      id: account.id,
      full_name: fullName.trim(),
      status,
    });
  };

  return createPortal(
    <div
      className="security-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        className="security-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-admin-title"
      >
        <div className="security-modal-header">
          <div>
            <span className="security-eyebrow">Owner</span>
            <h2 id="edit-admin-title">Quản lý Admin</h2>
            <p>{account.email}</p>
          </div>
          <button
            type="button"
            className="security-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>

        <form className="security-form-grid" onSubmit={handleSubmit}>
          <div className="field field-span-2">
            <label htmlFor="owner-edit-admin-name">Họ tên</label>
            <input
              id="owner-edit-admin-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="field field-span-2">
            <label htmlFor="owner-edit-admin-status">Trạng thái</label>
            <select
              id="owner-edit-admin-status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as "ACTIVE" | "INACTIVE")
              }
              disabled={isSubmitting}
            >
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Đã khóa</option>
            </select>
          </div>

          <div className="security-modal-actions field-span-2">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting || !fullName.trim()}
            >
              {isSubmitting ? "Đang lưu..." : "Lưu Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export function OwnerAccountsPage() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<OwnerManagedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [editAdminTarget, setEditAdminTarget] =
    useState<OwnerManagedAccount | null>(null);
  const [passwordTarget, setPasswordTarget] =
    useState<OwnerManagedAccount | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);

    try {
      const data = await listOwnerAccounts();
      setAccounts(data);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải danh sách tài khoản.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const stats = useMemo(
    () => ({
      owner: accounts.filter((item) => item.role === "OWNER").length,
      admin: accounts.filter((item) => item.role === "ADMIN").length,
      user: accounts.filter((item) => item.role === "USER").length,
    }),
    [accounts],
  );

  const handleCreateAdmin = async (input: {
    email: string;
    full_name: string;
    password: string;
  }) => {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await createAdminAccount(input);
      setCreateAdminOpen(false);
      setSuccessMessage(`Đã tạo Admin ${input.email}.`);
      await loadAccounts();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo Admin.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateAdmin = async (input: {
    id: string;
    full_name: string;
    status: "ACTIVE" | "INACTIVE";
  }) => {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateAdminAccount(input);
      setAccounts((current) =>
        current.map((account) =>
          account.id === updated.id
            ? { ...account, ...updated, password_security: account.password_security }
            : account,
        ),
      );
      setEditAdminTarget(null);
      setSuccessMessage(`Đã cập nhật Admin ${updated.email}.`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể cập nhật Admin.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (password: string) => {
    if (!passwordTarget) return;

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await resetManagedAccountPassword(passwordTarget.id, password);
      const email = passwordTarget.email;
      setPasswordTarget(null);
      setSuccessMessage(`Đã đặt lại mật khẩu cho ${email}.`);
      await loadAccounts();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể đặt lại mật khẩu.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderActions = (account: OwnerManagedAccount) => {
    if (account.role === "OWNER") {
      return <span className="field-help">Được bảo vệ cấp Owner</span>;
    }

    return (
      <div className="security-account-actions">
        {account.role === "ADMIN" && (
          <button
            type="button"
            className="ghost-button"
            onClick={() => setEditAdminTarget(account)}
          >
            Sửa Admin
          </button>
        )}
        <button
          type="button"
          className="ghost-button"
          onClick={() => setPasswordTarget(account)}
        >
          Đặt lại MK
        </button>
      </div>
    );
  };

  return (
    <div className="page security-page">
      <div className="page-header users-page-header">
        <div>
          <p className="page-kicker">Owner</p>
          <h1>Tài khoản & bảo mật</h1>
          <p>
            Quản lý tài khoản cấp hệ thống. Admin không thể truy cập trang này
            và chỉ được quản lý USER.
          </p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={() => setCreateAdminOpen(true)}
        >
          + Tạo Admin
        </button>
      </div>

      <div className="security-owner-note">
        <strong>OWNER &gt; ADMIN &gt; USER.</strong> Owner kế thừa toàn bộ quyền
        vận hành của Admin và có quyền quản lý Admin. Mật khẩu hiện tại không
        được hiển thị hoặc lưu dạng có thể đọc lại; bảng bảo mật chỉ lưu thời
        điểm/lần đặt lại và người thực hiện.
      </div>

      {errorMessage && (
        <div className="page-alert error" role="alert">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="page-alert success" role="status">
          {successMessage}
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">★</div>
          <div>
            <span>Owner</span>
            <strong>{stats.owner}</strong>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">◆</div>
          <div>
            <span>Admin</span>
            <strong>{stats.admin}</strong>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">♙</div>
          <div>
            <span>User</span>
            <strong>{stats.user}</strong>
          </div>
        </div>
      </div>

      <SelfPasswordForm
        title="Đổi mật khẩu Owner"
        description={`Đổi mật khẩu cho tài khoản Owner đang đăng nhập${user?.email ? ` (${user.email})` : ""}. Không có chức năng xem mật khẩu hiện tại.`}
      />

      <section className="security-accounts-card">
        <div className="security-accounts-heading">
          <div>
            <span className="security-eyebrow">Owner only</span>
            <h2>Hồ sơ tài khoản</h2>
            <p>
              Owner xem được metadata bảo mật của toàn bộ tài khoản. Admin không
              có quyền đọc bảng bảo mật này.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="loading-copy">
            <h2>Đang tải tài khoản</h2>
            <div className="loading-bar" />
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Vai trò</th>
                    <th>Trạng thái</th>
                    <th>Bảo mật mật khẩu</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <strong>{account.full_name?.trim() || "Chưa có tên"}</strong>
                        <div className="field-help">{account.email}</div>
                      </td>
                      <td>
                        <span
                          className={`security-account-role ${account.role.toLowerCase()}`}
                        >
                          {roleLabel(account.role)}
                        </span>
                      </td>
                      <td>{statusLabel(account.status)}</td>
                      <td>
                        <div className="security-password-meta">
                          <strong>
                            {formatDateTime(
                              account.password_security?.last_password_changed_at,
                            )}
                          </strong>
                          <span>
                            {passwordSourceLabel(
                              account.password_security?.last_change_source,
                            )}
                          </span>
                          <small>
                            Đã đặt lại {account.password_security?.reset_count ?? 0} lần
                          </small>
                        </div>
                      </td>
                      <td>{renderActions(account)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="security-mobile-list">
              {accounts.map((account) => (
                <article className="security-mobile-card" key={account.id}>
                  <div className="security-mobile-card-header">
                    <div>
                      <strong>{account.full_name?.trim() || "Chưa có tên"}</strong>
                      <span>{account.email}</span>
                    </div>
                    <span
                      className={`security-account-role ${account.role.toLowerCase()}`}
                    >
                      {roleLabel(account.role)}
                    </span>
                  </div>

                  <div className="security-mobile-meta">
                    <div>
                      <span>Trạng thái</span>
                      <strong>{statusLabel(account.status)}</strong>
                    </div>
                    <div>
                      <span>Đổi MK gần nhất</span>
                      <strong>
                        {formatDateTime(
                          account.password_security?.last_password_changed_at,
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Nguồn</span>
                      <strong>
                        {passwordSourceLabel(
                          account.password_security?.last_change_source,
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Số lần reset</span>
                      <strong>{account.password_security?.reset_count ?? 0}</strong>
                    </div>
                  </div>

                  {renderActions(account)}
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <CreateAdminModal
        open={createAdminOpen}
        isSubmitting={submitting}
        onClose={() => setCreateAdminOpen(false)}
        onSubmit={handleCreateAdmin}
      />

      <EditAdminModal
        account={editAdminTarget}
        isSubmitting={submitting}
        onClose={() => setEditAdminTarget(null)}
        onSubmit={handleUpdateAdmin}
      />

      <PasswordResetModal
        key={passwordTarget?.id ?? "owner-reset-none"}
        target={passwordTarget}
        isSubmitting={submitting}
        onClose={() => setPasswordTarget(null)}
        onSubmit={handleResetPassword}
      />
    </div>
  );
}
