import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { registerUser } from "../features/auth/auth-api";
import { useAuth } from "../features/auth/useAuth";

export function RegisterPage() {
  const { loading, role, user } = useAuth();
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
    setErrorMessage(null);
    setSuccessMessage(null);

    if (password.length < 6) {
      setErrorMessage("Mật khẩu phải có ít nhất 6 ký tự.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận không khớp.");
      return;
    }

    setIsSubmitting(true);

    try {
      await registerUser({
        email,
        password,
        fullName,
        gender,
      });

      setSuccessMessage(
        "Đăng ký thành công. Tài khoản đang chờ Admin duyệt. " +
          "Nếu không được duyệt trong vòng 2 ngày, tài khoản sẽ tự động bị xóa.",
      );

      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Register failed", error);
      }

      setErrorMessage(
        "Không thể đăng ký tài khoản. Email có thể đã được sử dụng hoặc thông tin chưa hợp lệ.",
      );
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
              <h1>Tham gia hệ thống xếp ca làm việc.</h1>
              <p>
                Tạo tài khoản nhân viên để đăng ký lịch có thể làm và theo dõi
                lịch làm hàng tuần.
              </p>
            </div>

            <div className="hero-points">
              <div className="hero-point">
                <div className="hero-point-marker" aria-hidden="true" />
                <div>
                  <strong>Đăng ký tài khoản</strong>
                  <p>Tài khoản mới sẽ ở trạng thái chờ Admin duyệt.</p>
                </div>
              </div>
              <div className="hero-point">
                <div className="hero-point-marker" aria-hidden="true" />
                <div>
                  <strong>Sau khi được duyệt</strong>
                  <p>
                    Bạn có thể đăng nhập và sử dụng các chức năng nhân viên.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="form-panel">
            <div className="form-panel-header">
              <span className="eyebrow">Tài khoản mới</span>
              <h2>Đăng ký</h2>
              <p>Điền thông tin để gửi yêu cầu tạo tài khoản.</p>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="full-name">Họ và tên</label>
                <input
                  id="full-name"
                  type="text"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="gender">Giới tính</label>
                <select
                  id="gender"
                  value={gender}
                  onChange={(event) =>
                    setGender(event.target.value as "MALE" | "FEMALE")
                  }
                  disabled={isSubmitting}
                >
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="register-email">Email</label>
                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="register-password">Mật khẩu</label>
                <input
                  id="register-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting}
                  minLength={6}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="confirm-password">Xác nhận mật khẩu</label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={isSubmitting}
                  minLength={6}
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
                {isSubmitting ? "Đang đăng ký..." : "Gửi yêu cầu đăng ký"}
              </button>
            </form>

            <div className="auth-footer">
              <span>Đã có tài khoản?</span>
              <Link to="/login" className="auth-text-link strong">
                Đăng nhập
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
