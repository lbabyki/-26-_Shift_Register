import { useState, type FormEvent } from "react";

import { Link } from "react-router-dom";

import { requestPasswordReset } from "../features/auth/auth-api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await requestPasswordReset(email);

      // Cố ý dùng thông báo chung.
      setSuccessMessage(
        "Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.",
      );
    } catch (error) {
      console.error(error);

      setErrorMessage("Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-shell">
      <div className="auth-screen">
        <div className="auth-single-card">
          <div className="form-panel-header">
            <span className="eyebrow">Shift Scheduler</span>

            <h2>Quên mật khẩu</h2>

            <p>
              Nhập email tài khoản. Hệ thống sẽ gửi liên kết đặt lại mật khẩu.
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="forgot-email">Email</label>

              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            {errorMessage && (
              <p className="auth-message error" role="alert">
                {errorMessage}
              </p>
            )}

            {successMessage && (
              <p className="auth-message success" role="status">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Đang gửi..." : "Gửi liên kết đặt lại"}
            </button>
          </form>

          <div className="auth-footer">
            <Link to="/login" className="auth-text-link">
              ← Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
