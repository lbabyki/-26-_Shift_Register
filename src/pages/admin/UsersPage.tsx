import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { UserForm } from "../../features/users/UserForm.tsx";
import { UsersTable } from "../../features/users/UsersTable.tsx";
import { PasswordResetModal } from "../../features/security/PasswordResetModal";
import { resetManagedAccountPassword } from "../../features/security/security-api";
import {
  approveUser,
  createUser,
  listUsers,
  rejectUser,
  updateUser,
} from "../../features/users/users-api.ts";
import type {
  AdminUser,
  CreateUserInput,
  UpdateUserInput,
} from "../../features/users/types.ts";

export function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<AdminUser | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadUsers = async () => {
      try {
        const data = await listUsers();

        if (!isMounted) return;

        setUsers(data);
        setErrorMessage(null);
      } catch (error) {
        if (!isMounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách thành viên.",
        );
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadUsers();

    return () => {
      isMounted = false;
    };
  }, []);

  const closeModal = () => {
    if (isSubmitting) return;

    setIsCreateOpen(false);
    setSelectedUser(null);
  };

  const handleCreate = async (input: CreateUserInput) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const createdUser = await createUser(input);

      setUsers((currentUsers) => [createdUser, ...currentUsers]);
      setSuccessMessage("Đã tạo thành viên thành công.");
      setIsCreateOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo thành viên.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (input: UpdateUserInput) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updatedUser = await updateUser(input);

      setUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.id === updatedUser.id ? updatedUser : user,
        ),
      );

      setSuccessMessage("Đã cập nhật thành viên.");
      setSelectedUser(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật thành viên.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (user: AdminUser) => {
    if (user.status === "PENDING") return;

    setPendingUserId(user.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updatedUser = await updateUser({
        id: user.id,
        full_name: user.full_name ?? "",
        gender: user.gender ?? "MALE",
        phone_number: user.phone_number ?? "",
        status: user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
        max_shifts_per_week: user.max_shifts_per_week,
        max_shifts_per_day: user.max_shifts_per_day,
      });

      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === updatedUser.id ? updatedUser : currentUser,
        ),
      );

      setSuccessMessage(
        updatedUser.status === "ACTIVE"
          ? "Đã mở khóa thành viên."
          : "Đã khóa thành viên.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật trạng thái.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleApprove = async (user: AdminUser) => {
    setPendingUserId(user.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updatedUser = await approveUser(user.id);

      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === updatedUser.id ? updatedUser : currentUser,
        ),
      );

      setSuccessMessage(`Đã duyệt tài khoản "${user.email}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể duyệt tài khoản.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleReject = async (user: AdminUser) => {
    const confirmed = window.confirm(
      `Từ chối tài khoản "${user.email}"?\n\nTài khoản Auth và hồ sơ người dùng sẽ bị xóa.`,
    );

    if (!confirmed) return;

    setPendingUserId(user.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await rejectUser(user.id);

      setUsers((currentUsers) =>
        currentUsers.filter((currentUser) => currentUser.id !== user.id),
      );

      setSuccessMessage(`Đã từ chối và xóa tài khoản "${user.email}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể từ chối tài khoản.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleResetPassword = async (password: string) => {
    if (!passwordTarget) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const email = passwordTarget.email;
      await resetManagedAccountPassword(passwordTarget.id, password);
      setPasswordTarget(null);
      setSuccessMessage(`Đã đặt lại mật khẩu cho "${email}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể đặt lại mật khẩu thành viên.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isModalOpen = isCreateOpen || selectedUser !== null;

  return (
    <div className="page">
      <div className="page-header users-page-header">
        <div>
          <p className="page-kicker">Quản lý</p>
          <h1>Thành viên</h1>
          <p>
            Duyệt tài khoản đăng ký, quản lý trạng thái và giới hạn ca làm của
            nhân viên.
          </p>
        </div>

        <button
          type="button"
          className="primary-button add-user-button"
          onClick={() => {
            setSelectedUser(null);
            setErrorMessage(null);
            setSuccessMessage(null);
            setIsCreateOpen(true);
          }}
        >
          <span className="button-plus">+</span>
          Thêm thành viên
        </button>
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

      {isLoading ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải thành viên</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : (
        <UsersTable
          users={users}
          activeUserId={selectedUser?.id ?? null}
          pendingUserId={pendingUserId}
          onEdit={(user) => {
            if (user.status === "PENDING") return;

            setIsCreateOpen(false);
            setErrorMessage(null);
            setSuccessMessage(null);
            setSelectedUser(user);
          }}
          onToggleStatus={handleToggleStatus}
          onApprove={handleApprove}
          onReject={handleReject}
          onResetPassword={(user) => {
            setErrorMessage(null);
            setSuccessMessage(null);
            setPasswordTarget(user);
          }}
        />
      )}

      {isModalOpen &&
        createPortal(
          <div
            className="user-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div
              className="user-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="user-modal-title"
            >
              <div className="user-modal-top">
                <div>
                  <h2 id="user-modal-title">
                    {selectedUser ? "Chỉnh sửa thành viên" : "Thêm thành viên"}
                  </h2>

                  <p>
                    {selectedUser
                      ? "Cập nhật thông tin và giới hạn ca làm của thành viên."
                      : "Tài khoản do Admin tạo sẽ được kích hoạt ngay."}
                  </p>
                </div>

                <button
                  type="button"
                  className="user-modal-close"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  aria-label="Đóng"
                >
                  ×
                </button>
              </div>

              {errorMessage && (
                <div className="user-modal-error" role="alert">
                  {errorMessage}
                </div>
              )}

              <UserForm
                key={selectedUser?.id ?? "create-user"}
                mode={selectedUser ? "edit" : "create"}
                initialUser={selectedUser}
                isSubmitting={isSubmitting}
                onCreate={handleCreate}
                onUpdate={handleUpdate}
                onCancel={closeModal}
              />
            </div>
          </div>,
          document.body,
        )}

      <PasswordResetModal
        key={passwordTarget?.id ?? "admin-user-reset-none"}
        target={passwordTarget}
        isSubmitting={isSubmitting}
        onClose={() => setPasswordTarget(null)}
        onSubmit={handleResetPassword}
      />
    </div>
  );
}
