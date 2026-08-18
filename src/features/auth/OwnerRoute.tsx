import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./useAuth";

export function OwnerRoute({ children }: { children: ReactNode }) {
  const { loading, role, user } = useAuth();

  if (loading) {
    return (
      <div className="app-shell">
        <div className="status-screen">
          <div className="status-card">
            <div className="loading-copy">
              <h1>Đang kiểm tra quyền Owner</h1>
              <p>Vui lòng chờ hệ thống xác minh cấp tài khoản.</p>
              <div className="loading-bar" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (role !== "OWNER") {
    return <Navigate to="/admin" replace />;
  }

  return <>{children}</>;
}
