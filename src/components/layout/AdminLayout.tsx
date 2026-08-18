import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { getPendingShiftCoverRequestCount } from "../../features/shift-cover/shift-cover-api";
import { useAuth } from "../../features/auth/useAuth";
import { supabase } from "../../lib/supabase";

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, signOut } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pendingCoverCount, setPendingCoverCount] = useState(0);
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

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

  const refreshPendingCoverCount = useCallback(async () => {
    try {
      setPendingCoverCount(await getPendingShiftCoverRequestCount());
    } catch (error) {
      console.warn("Unable to load pending shift cover count:", error);
    }
  }, []);

  useEffect(() => {
    void refreshPendingCoverCount();

    const channel = supabase
      .channel("admin-shift-cover-notifications")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shift_cover_requests",
        },
        (payload: { eventType: string }) => {
          void refreshPendingCoverCount();

          if (payload.eventType === "INSERT") {
            setCoverNotice("Có yêu cầu thay ca mới cần Admin duyệt.");

            if (noticeTimerRef.current !== null) {
              window.clearTimeout(noticeTimerRef.current);
            }

            noticeTimerRef.current = window.setTimeout(() => {
              setCoverNotice(null);
              noticeTimerRef.current = null;
            }, 6000);
          }
        },
      )
      .subscribe();

    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [refreshPendingCoverCount]);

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
            <span>{role === "OWNER" ? "Owner" : "Admin"}</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <p className="nav-label">TỔNG QUAN</p>

          <NavLink to="/admin" end className={navClass}>
            <span className="nav-icon">⌂</span>
            Dashboard
          </NavLink>

          <p className="nav-label">QUẢN LÝ</p>

          <NavLink to="/admin/users" className={navClass}>
            <span className="nav-icon">♙</span>
            Thành viên
          </NavLink>

          <NavLink to="/admin/periods" className={navClass}>
            <span className="nav-icon">◫</span>
            Kỳ xếp ca
          </NavLink>

          <NavLink to="/admin/shifts" className={navClass}>
            <span className="nav-icon">◷</span>
            Ca làm
          </NavLink>

          <p className="nav-label">LỊCH LÀM</p>

          <NavLink to="/admin/schedules" className={navClass}>
            <span className="nav-icon">▦</span>
            Xếp lịch
          </NavLink>

          <NavLink to="/admin/shift-cover" className={navClass}>
            <span className="nav-icon">⇄</span>
            <span className="nav-item-label">Yêu cầu thay ca</span>
            {pendingCoverCount > 0 && (
              <span
                className="nav-notification-badge"
                aria-label={`${pendingCoverCount} yêu cầu chờ duyệt`}
              >
                {pendingCoverCount > 99 ? "99+" : pendingCoverCount}
              </span>
            )}
          </NavLink>

          <p className="nav-label">HỆ THỐNG</p>

          <NavLink to="/admin/audit-logs" className={navClass}>
            <span className="nav-icon">≡</span>
            Nhật ký Admin
          </NavLink>

          {role === "OWNER" && (
            <NavLink to="/admin/accounts" className={navClass}>
              <span className="nav-icon">★</span>
              Tài khoản & bảo mật
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">
              {(user?.email?.[0] ?? "A").toUpperCase()}
            </div>

            <div className="sidebar-user-info">
              <strong>{role === "OWNER" ? "Owner" : "Admin"}</strong>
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

            <strong>
              {role === "OWNER" ? "Quản trị Owner" : "Quản trị hệ thống"}
            </strong>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="topbar-notification-button"
              aria-label={`Yêu cầu thay ca chờ duyệt: ${pendingCoverCount}`}
              onClick={() => navigate("/admin/shift-cover")}
            >
              <span aria-hidden="true">🔔</span>
              {pendingCoverCount > 0 && (
                <span className="topbar-notification-badge">
                  {pendingCoverCount > 99 ? "99+" : pendingCoverCount}
                </span>
              )}
            </button>

            <div className="topbar-user">
              <span className="online-dot" />
              {user?.email}
            </div>
          </div>
        </header>

        {coverNotice && (
          <button
            type="button"
            className="admin-realtime-toast"
            onClick={() => {
              setCoverNotice(null);
              navigate("/admin/shift-cover");
            }}
          >
            <span>🔔</span>
            <div>
              <strong>Yêu cầu thay ca mới</strong>
              <small>{coverNotice}</small>
            </div>
          </button>
        )}

        <main className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
