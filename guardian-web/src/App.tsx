import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ChildLayout } from './components/ChildContext';
import { AttendancePage, CalendarPage, CourseworkPage, DashboardPage, ResultsPage } from './pages/child';
import { AdmissionPage } from './pages/admission/AdmissionPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ProfilePage } from './pages/ProfilePage';
import { GoToLogin } from './pages/session/GoToLogin';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/session/PasswordPages';
import { RequireSession } from './session/RequireSession';
import { SessionProvider } from './session/SessionProvider';

export function App() {
  return (
    <SessionProvider>
      <Routes>
        {/* No sign-in form here: the old address leads to the welcome website's login page. */}
        <Route path="login" element={<GoToLogin />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />

        <Route element={<RequireSession />}>
          <Route element={<AppShell />}>
            {/* Pages about the linked child share one choice of which child. */}
            <Route path="admission" element={<AdmissionPage />} />
            <Route path="connect" element={<NotificationsPage />} />
            {/* The old address of Connect. */}
            <Route path="notifications" element={<Navigate to="/connect" replace />} />
            <Route element={<ChildLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="results" element={<ResultsPage />} />
              <Route path="coursework" element={<CourseworkPage />} />
              <Route path="calendar" element={<CalendarPage />} />
            </Route>
            <Route path="profile" element={<ProfilePage />} />
            <Route
              path="*"
              element={
                <PlaceholderPage
                  title="Page not found"
                  message="That address does not exist in this portal."
                />
              }
            />
          </Route>
        </Route>
      </Routes>
    </SessionProvider>
  );
}
