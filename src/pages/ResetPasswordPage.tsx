import { useEffect, useState, type FormEvent } from "react";

import { Link, useNavigate } from "react-router-dom";

import { updatePassword } from "../features/auth/auth-api";

import { supabase } from "../lib/supabase";

export function ResetPasswordPage() {
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [recoveryReady, setRecoveryReady] = useState(false);

  const [isChecking, setIsChecking] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;

      if (data.session) {
        setRecoveryReady(true);
      }

      setIsChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        setRecoveryReady(true);
        setIsChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setErrorMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage("Mật khẩu phải có ít nhất 6 ký tự.");

      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận không khớp.");

      return;
    }

    setIsSubmitting(true);

    try {
      await updatePassword(newPassword);

      // Buộc đăng nhập lại
      // bằng mật khẩu mới.
      await supabase.auth.signOut();

      navigate("/login?passwordUpdated=1", {
        replace: true,
      });
    } catch (error) {
      console.error(error);

      setErrorMessage(
        "Không thể cập nhật mật khẩu. Liên kết có thể đã hết hạn.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isChecking) {
    return (
      <div className="auth-screen">
        <div className="auth-single-card">Đang xác minh liên kết...</div>
      </div>
    );
  }

  if (!recoveryReady) {
    return (
      <div className="auth-screen">
        <div className="auth-single-card">
          <div className="form-panel-header">
            <h2>Liên kết không hợp lệ</h2>

            <p>Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.</p>
          </div>

          <Link
            to="/forgot-password"
            className="primary-button auth-button-link"
          >
            Yêu cầu liên kết mới
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-single-card">
        <div className="form-panel-header">
          <span className="eyebrow">Shift Scheduler</span>

          <h2>Đặt mật khẩu mới</h2>

          <p>Nhập mật khẩu mới cho tài khoản của bạn.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="new-password">Mật khẩu mới</label>

            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={6}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="confirm-new-password">Xác nhận mật khẩu</label>

            <input
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={6}
              required
            />
          </div>

          {errorMessage && (
            <p className="auth-message error" role="alert">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            className="primary-button"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Đang cập nhật..." : "Đổi mật khẩu"}
          </button>
        </form>
      </div>
    </div>
  );
}
