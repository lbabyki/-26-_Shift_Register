import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

export type PasswordResetTarget = {
  id: string;
  email: string;
  full_name: string | null;
  role: "OWNER" | "ADMIN" | "USER";
};

type PasswordResetModalProps = {
  target: PasswordResetTarget | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (password: string) => Promise<void>;
};

export function PasswordResetModal({
  target,
  isSubmitting,
  onClose,
  onSubmit,
}: PasswordResetModalProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!target) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (password.length < 6) {
      setValidationError("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Mật khẩu xác nhận không khớp.");
      return;
    }

    await onSubmit(password);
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
        aria-labelledby="reset-password-title"
      >
        <div className="security-modal-header">
          <div>
            <span className="security-eyebrow">Bảo mật tài khoản</span>
            <h2 id="reset-password-title">Đặt lại mật khẩu</h2>
            <p>
              {target.full_name?.trim() || target.email} · {target.email}
            </p>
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

        <div className="security-warning-note">
          Mật khẩu hiện tại không thể xem lại. Thao tác này chỉ đặt một mật khẩu
          mới và không lưu mật khẩu vào bảng dữ liệu ứng dụng.
        </div>

        <form className="security-form-grid" onSubmit={handleSubmit}>
          <div className="field field-span-2">
            <label htmlFor="managed-new-password">Mật khẩu mới</label>
            <input
              id="managed-new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
              minLength={6}
              required
            />
          </div>

          <div className="field field-span-2">
            <label htmlFor="managed-confirm-password">Xác nhận mật khẩu</label>
            <input
              id="managed-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              disabled={isSubmitting}
              minLength={6}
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
              {isSubmitting ? "Đang cập nhật..." : "Đặt mật khẩu mới"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
