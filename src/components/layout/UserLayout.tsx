import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../../features/auth/useAuth";

export function UserLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  const handleLogout = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `nav-item ${isActive ? "active" : ""}`;

  return (
    <div className={`workspace ${mobileNavOpen ? "mobile-nav-open" : ""}`}>
      <aside className={`sidebar ${mobileNavOpen ? "is-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">S</div>

          <div>
            <strong>Shift Scheduler</strong>
            <span>Nhân viên</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <p className="nav-label">LÀM VIỆC</p>

          <NavLink to="/user" end className={navClass}>
            <span className="nav-icon">⌂</span>
            Tổng quan
          </NavLink>

          <NavLink to="/user/availability" className={navClass}>
            <span className="nav-icon">✓</span>
            Đăng ký ca
          </NavLink>

          <NavLink to="/user/schedule" className={navClass}>
            <span className="nav-icon">▦</span>
            Lịch làm
          </NavLink>

          <NavLink to="/user/shift-cover" className={navClass}>
            <span className="nav-icon">⇄</span>
            Thay ca
          </NavLink>

          <p className="nav-label">TÀI KHOẢN</p>

          <NavLink to="/user/profile" className={navClass}>
            <span className="nav-icon">◎</span>
            Hồ sơ cá nhân
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">
              {(user?.email?.[0] ?? "U").toUpperCase()}
            </div>

            <div className="sidebar-user-info">
              <strong>Nhân viên</strong>
              <span>{user?.email}</span>
            </div>
          </div>

          <button
            type="button"
            className="logout-button"
            onClick={handleLogout}
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      <button
        type="button"
        className={`sidebar-overlay ${mobileNavOpen ? "visible" : ""}`}
        aria-label="Đóng menu"
        onClick={() => setMobileNavOpen(false)}
      />

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="sidebar-toggle-button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileNavOpen((current) => !current)}
            >
              ☰
            </button>

            <strong>Lịch làm việc</strong>
          </div>

          <div className="topbar-user">
            <span className="online-dot" />
            {user?.email}
          </div>
        </header>

        <main className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
