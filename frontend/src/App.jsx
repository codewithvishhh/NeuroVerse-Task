import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout.jsx";
import { AuthLayout } from "./layouts/AuthLayout.jsx";
import { AccessDeniedPage } from "./pages/AccessDeniedPage.jsx";
import { DashboardPage } from "./pages/DashboardPage.jsx";
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from "./pages/AuthPages.jsx";
import { PermissionsPage } from "./pages/PermissionsPage.jsx";
import { ProfilePage } from "./pages/ProfilePage.jsx";
import { RolesPage } from "./pages/RolesPage.jsx";
import { UsersPage } from "./pages/UsersPage.jsx";
import { PermissionRoute } from "./routes/PermissionRoute.jsx";
import { ProtectedRoute } from "./routes/ProtectedRoute.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<PermissionRoute permission="dashboard:read"><DashboardPage /></PermissionRoute>} />
          <Route path="/users" element={<PermissionRoute permission="user:read"><UsersPage /></PermissionRoute>} />
          <Route path="/roles" element={<PermissionRoute permission="role:read"><RolesPage /></PermissionRoute>} />
          <Route path="/permissions" element={<PermissionRoute permission="permission:read"><PermissionsPage /></PermissionRoute>} />
          <Route path="/profile" element={<PermissionRoute permission="profile:read"><ProfilePage /></PermissionRoute>} />
          <Route path="/403" element={<AccessDeniedPage />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
