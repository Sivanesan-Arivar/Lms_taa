import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AssessmentsPage, AttemptPage, ResultsPage } from './pages/assessments';
import { CoursePage, CoursesPage } from './pages/courses';
import { DashboardPage } from './pages/DashboardPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ProfilePage } from './pages/ProfilePage';
import { AssignmentsPage, AttendancePage, CalendarPage } from './pages/school-life';
import { GoToLogin } from './pages/session/GoToLogin';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/session/PasswordPages';
import { MaterialsPage } from './pages/library';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { PracticePage } from './pages/practice';
import { TimetablePage } from './pages/timetable';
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
            <Route index element={<DashboardPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="courses/:id" element={<CoursePage />} />
            <Route path="assessments" element={<AssessmentsPage />} />
            <Route path="assessments/attempt/:id" element={<AttemptPage />} />
            <Route path="results" element={<ResultsPage />} />
            <Route path="practice" element={<PracticePage />} />
            <Route path="assignments" element={<AssignmentsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="timetable" element={<TimetablePage />} />
            <Route path="materials" element={<MaterialsPage />} />
            <Route path="connect" element={<NotificationsPage />} />
            {/* The old address of Connect. */}
            <Route path="notifications" element={<Navigate to="/connect" replace />} />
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
