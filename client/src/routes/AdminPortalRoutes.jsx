import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminAuthProvider } from '../context/AdminAuthContext.jsx';
import AdminLayout from '../components/admin/AdminLayout.jsx';
import AdminProtectedRoute from '../components/admin/AdminProtectedRoute.jsx';
import AdminAccessDeniedPage from '../pages/admin/AdminAccessDeniedPage.jsx';
import AdminAccountSecurityPage from '../pages/admin/AdminAccountSecurityPage.jsx';
import AdminActivityLogsPage from '../pages/admin/AdminActivityLogsPage.jsx';
import AdminDashboardPage from '../pages/admin/AdminDashboardPage.jsx';
import AdminForgotPasswordPage from '../pages/admin/AdminForgotPasswordPage.jsx';
import AdminInquiriesPage from '../pages/admin/AdminInquiriesPage.jsx';
import AdminLoginPage from '../pages/admin/AdminLoginPage.jsx';
import {
  AdminAppointmentsRoutePage,
  AdminBlogRoutePage,
  AdminDoctorsRoutePage,
  AdminGalleryRoutePage,
  AdminPatientsRoutePage,
  AdminReportsRoutePage,
  AdminServicesRoutePage,
  AdminSiteContentRoutePage,
} from '../pages/admin/AdminOperationsPages.jsx';
import AdminResetPasswordPage from '../pages/admin/AdminResetPasswordPage.jsx';
import AdminRolesPage from '../pages/admin/AdminRolesPage.jsx';
import AdminStaffPage from '../pages/admin/AdminStaffPage.jsx';

export default function AdminPortalRoutes() {
  return (
    <AdminAuthProvider>
      <Routes>
        {/* Dedicated Admin Authentication Entry Points */}
        <Route path="login" element={<AdminLoginPage />} />
        <Route path="forgot-password" element={<AdminForgotPasswordPage />} />
        <Route path="reset-password" element={<AdminResetPasswordPage />} />
        <Route
          path="access-denied"
          element={
            <AdminProtectedRoute>
              <AdminAccessDeniedPage />
            </AdminProtectedRoute>
          }
        />

        {/* Protected Admin Portal Application Shell */}
        <Route
          element={
            <AdminProtectedRoute>
              <AdminLayout />
            </AdminProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />

          <Route
            path="dashboard"
            element={
              <AdminProtectedRoute requiredPermissions={['dashboard.view']}>
                <AdminDashboardPage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="doctors"
            element={
              <AdminProtectedRoute requiredPermissions={['doctors.view']}>
                <AdminDoctorsRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route path="schedules" element={<Navigate to="../doctors" replace />} />

          <Route
            path="departments"
            element={
              <AdminProtectedRoute requiredPermissions={['departments.view']}>
                <AdminServicesRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="services"
            element={
              <AdminProtectedRoute requiredPermissions={['services.view']}>
                <AdminServicesRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="packages"
            element={
              <AdminProtectedRoute requiredPermissions={['services.view']}>
                <AdminServicesRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="appointments"
            element={
              <AdminProtectedRoute
                requiredPermissions={[
                  'appointments.view',
                  'appointments.view_own',
                  'appointments.view_department',
                ]}
              >
                <AdminAppointmentsRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="messages"
            element={
              <AdminProtectedRoute requiredPermissions={['appointments.view']}>
                <AdminInquiriesPage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="patients"
            element={
              <AdminProtectedRoute requiredPermissions={['patients.view']}>
                <AdminPatientsRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="content"
            element={
              <AdminProtectedRoute requiredPermissions={['content.view']}>
                <AdminSiteContentRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="posts"
            element={
              <AdminProtectedRoute requiredPermissions={['content.view']}>
                <AdminBlogRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="gallery"
            element={
              <AdminProtectedRoute requiredPermissions={['media.manage', 'content.view']}>
                <AdminGalleryRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="staff"
            element={
              <AdminProtectedRoute requiredPermissions={['staff.view']}>
                <AdminStaffPage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="roles"
            element={
              <AdminProtectedRoute requiredPermissions={['roles.manage']}>
                <AdminRolesPage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="reports"
            element={
              <AdminProtectedRoute requiredPermissions={['reports.view']}>
                <AdminReportsRoutePage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="activity-logs"
            element={
              <AdminProtectedRoute requiredPermissions={['audit_logs.view']}>
                <AdminActivityLogsPage />
              </AdminProtectedRoute>
            }
          />

          <Route
            path="settings"
            element={
              <AdminProtectedRoute requiredPermissions={['settings.manage']}>
                <AdminAccountSecurityPage showSystemSettings />
              </AdminProtectedRoute>
            }
          />

          <Route path="account" element={<AdminAccountSecurityPage />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  );
}
