import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AdmissionFormEditor, AdmissionPage, AdmissionsPage } from './pages/admissions';
import {
  AssessmentEditorPage,
  AssessmentsPage,
  AttemptGradingPage,
  GradingPage,
  QuestionBankPage,
} from './pages/assessments';
import { CourseEditorPage, CoursesPage } from './pages/courses';
import { DashboardPage } from './pages/DashboardPage';
import { AcademicSetupPage, AcademiesPage, ClassesPage, UsersPage } from './pages/management';
import { AuditLogPage } from './pages/audit';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportsPage } from './pages/reports';
import { AssignmentPage, AssignmentsPage, AttendancePage, CalendarPage } from './pages/school-life';
import { LoginPage } from './pages/session/LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/session/PasswordPages';
import { DoubtsPage, MaterialsPage } from './pages/library';
import { NotificationsPage } from './pages/notifications';
import { TimetablePage } from './pages/timetable';
import { WebsitePage } from './pages/website';
import { RequireSession } from './session/RequireSession';
import { SessionProvider, useSession } from './session/SessionProvider';

/** The dashboard for academy members; a system administrator outside any academy goes to Academies. */
function HomePage() {
  const session = useSession();
  if (session.user.isSystemAdmin && !session.activeMembershipId) return <Navigate to="/academies" replace />;
  return <DashboardPage />;
}

export function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />

        <Route element={<RequireSession />}>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="admissions" element={<AdmissionsPage />} />
            <Route path="admissions/form" element={<AdmissionFormEditor />} />
            <Route path="admissions/:id" element={<AdmissionPage />} />
            <Route path="academies" element={<AcademiesPage />} />
            <Route path="website" element={<WebsitePage />} />
            <Route path="academics" element={<AcademicSetupPage />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="courses/:id" element={<CourseEditorPage />} />
            <Route path="question-bank" element={<QuestionBankPage />} />
            <Route path="assessments" element={<AssessmentsPage />} />
            <Route path="assessments/:id" element={<AssessmentEditorPage />} />
            <Route path="grading" element={<GradingPage />} />
            <Route path="attempts/:id" element={<AttemptGradingPage />} />
            <Route path="assignments" element={<AssignmentsPage />} />
            <Route path="assignments/:id" element={<AssignmentPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="timetable" element={<TimetablePage />} />
            <Route path="materials" element={<MaterialsPage />} />
            <Route path="doubts" element={<DoubtsPage />} />
            <Route path="connect" element={<NotificationsPage />} />
            {/* The old address of Connect. */}
            <Route path="notifications" element={<Navigate to="/connect" replace />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<ProfilePage />} />
            <Route path="audit-log" element={<AuditLogPage />} />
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
