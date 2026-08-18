import { useState, type FormEvent } from "react";
import { changeOwnPassword } from "./security-api";

type SelfPasswordFormProps = {
  title?: string;
  description?: string;
};

export function SelfPasswordForm({
  title = "Đổi mật khẩu",
  description = "Mật khẩu mới được cập nhật trực tiếp trong Supabase Auth và không được lưu dạng có thể xem lại trong cơ sở dữ liệu ứng dụng.",
}: SelfPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (password.length < 6) {
      setErrorMessage("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSubmitting(true);

    try {
      await changeOwnPassword(password);
      setPassword("");
      setConfirmPassword("");
      setSuccessMessage("Đã đổi mật khẩu thành công.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể đổi mật khẩu.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="security-self-password-card">
      <div className="security-section-header">
        <div>
          <span className="security-eyebrow">Bảo mật</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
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

      <form className="security-form-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="self-new-password">Mật khẩu mới</label>
          <input
            id="self-new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={6}
            disabled={submitting}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="self-confirm-password">Xác nhận mật khẩu</label>
          <input
            id="self-confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={6}
            disabled={submitting}
            required
          />
        </div>

        <div className="security-form-actions field-span-2">
          <button
            type="submit"
            className="primary-button"
            disabled={submitting || !password || !confirmPassword}
          >
            {submitting ? "Đang đổi..." : "Đổi mật khẩu"}
          </button>
        </div>
      </form>
    </section>
  );
}
