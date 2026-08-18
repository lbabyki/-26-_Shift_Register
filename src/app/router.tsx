import "../features/schedules/schedules.css";
import "../features/shift-cover/shift-cover.css";
import "../features/profile/profile.css";
import "../features/dashboard/dashboard.css";
import "../features/security/security.css";
import { Navigate, Route, Routes } from "react-router-dom";

import { AdminRoute } from "../features/auth/AdminRoute";
import { OwnerRoute } from "../features/auth/OwnerRoute";
import { UserRoute } from "../features/auth/UserRoute";
import { useAuth } from "../features/auth/useAuth";

import { AdminLayout } from "../components/layout/AdminLayout";
import { UserLayout } from "../components/layout/UserLayout";

import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { ForgotPasswordPage } from "../pages/ForgotPasswordPage";
import { ResetPasswordPage } from "../pages/ResetPasswordPage";

import { AdminDashboardPage } from "../pages/AdminDashboardPage";
import { UserDashboardPage } from "../pages/UserDashboardPage";

import { UsersPage } from "../pages/admin/UsersPage";
import { PeriodsPage } from "../pages/admin/PeriodsPage";
import { ShiftsPage } from "../pages/admin/ShiftsPage";
import { AuditLogsPage } from "../pages/admin/AuditLogsPage";
import { SchedulesPage } from "../pages/admin/SchedulesPage";
import { ShiftCoverPage as AdminShiftCoverPage } from "../pages/admin/ShiftCoverPage";
import { OwnerAccountsPage } from "../pages/admin/OwnerAccountsPage";

import { AvailabilityPage } from "../pages/user/AvailabilityPage";
import { SchedulePage } from "../pages/user/SchedulePage";
import { ShiftCoverPage as UserShiftCoverPage } from "../pages/user/ShiftCoverPage";
import { ProfilePage } from "../pages/user/ProfilePage";

function RoleRedirect() {
  const { loading, role, user } = useAuth();

  if (loading) {
    return <div>Đang tải...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={role === "ADMIN" || role === "OWNER" ? "/admin" : "/user"}
      replace
    />
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<RoleRedirect />} />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="periods" element={<PeriodsPage />} />
        <Route path="shifts" element={<ShiftsPage />} />
        <Route path="schedules" element={<SchedulesPage />} />
        <Route path="shift-cover" element={<AdminShiftCoverPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route
          path="accounts"
          element={
            <OwnerRoute>
              <OwnerAccountsPage />
            </OwnerRoute>
          }
        />
      </Route>

      <Route
        path="/user"
        element={
          <UserRoute>
            <UserLayout />
          </UserRoute>
        }
      >
        <Route index element={<UserDashboardPage />} />
        <Route path="availability" element={<AvailabilityPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="shift-cover" element={<UserShiftCoverPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<RoleRedirect />} />
    </Routes>
  );
}
