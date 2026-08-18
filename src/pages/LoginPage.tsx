import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../features/auth/useAuth.ts";

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loading, role, signIn, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!loading && user && role) {
    return (
      <Navigate
        to={role === "ADMIN" || role === "OWNER" ? "/admin" : "/user"}
        replace
      />
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const resolvedRole = await signIn(email.trim(), password);

      navigate(
        resolvedRole === "ADMIN" || resolvedRole === "OWNER"
          ? "/admin"
          : "/user",
        {
          replace: true,
        },
      );
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "ACCOUNT_PENDING") {
          setErrorMessage(
            "Tài khoản đang chờ Admin duyệt. Bạn chưa thể truy cập hệ thống. " +
              "Tài khoản chờ quá 2 ngày sẽ tự động bị xóa.",
          );
          return;
        }

        if (error.message === "ACCOUNT_INACTIVE") {
          setErrorMessage("Tài khoản đã bị khóa. Vui lòng liên hệ Admin.");
          return;
        }

        if (error.message === "ACCESS_CHECK_FAILED") {
          setErrorMessage(
            "Đăng nhập thành công nhưng không thể xác minh trạng thái tài khoản. Vui lòng thử lại.",
          );
          return;
        }
      }

      setErrorMessage("Email hoặc mật khẩu không chính xác.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-shell">
      <div className="auth-screen">
        <div className="auth-layout">
          <section className="hero-panel">
            <div>
              <span className="eyebrow">Shift Scheduler</span>
              <h1>Quản lý lịch làm việc đơn giản và hiệu quả.</h1>
              <p>
                Đăng ký lịch có thể làm, xem lịch được phân và quản lý các yêu
                cầu đổi ca trong một hệ thống duy nhất.
              </p>
            </div>

            <div className="hero-points">
              <div className="hero-point">
                <div className="hero-point-marker" aria-hidden="true" />
                <div>
                  <strong>Đăng ký lịch hàng tuần</strong>
                  <p>Chọn những ca bạn có thể làm cho tuần tiếp theo.</p>
                </div>
              </div>

              <div className="hero-point">
                <div className="hero-point-marker" aria-hidden="true" />
                <div>
                  <strong>Tự động xếp ca</strong>
                  <p>Hệ thống hỗ trợ phân ca dựa trên lịch đăng ký.</p>
                </div>
              </div>

              <div className="hero-point">
                <div className="hero-point-marker" aria-hidden="true" />
                <div>
                  <strong>Theo dõi lịch làm</strong>
                  <p>Xem lịch đã công bố và quản lý yêu cầu đổi ca.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="form-panel">
            <div className="form-panel-header">
              <span className="eyebrow">Shift Scheduler</span>
              <h2>Đăng nhập</h2>
              <p>Đăng nhập để tiếp tục sử dụng hệ thống.</p>
            </div>

            {searchParams.get("passwordUpdated") === "1" && (
              <p className="auth-message success" role="status">
                Đổi mật khẩu thành công. Hãy đăng nhập lại.
              </p>
            )}

            {searchParams.get("verified") === "1" && (
              <p className="auth-message success" role="status">
                Email đã được xác nhận. Nếu đây là tài khoản tự đăng ký, bạn vẫn
                cần chờ Admin duyệt trước khi truy cập hệ thống.
              </p>
            )}

            <form className="auth-form" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isSubmitting || loading}
                  required
                />
              </div>

              <div className="field">
                <div className="auth-label-row">
                  <label htmlFor="password">Mật khẩu</label>
                  <Link to="/forgot-password" className="auth-text-link">
                    Quên mật khẩu?
                  </Link>
                </div>

                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting || loading}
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
                disabled={isSubmitting || loading}
              >
                {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
              </button>
            </form>

            <div className="auth-footer">
              <span>Chưa có tài khoản?</span>
              <Link to="/register" className="auth-text-link strong">
                Đăng ký
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
