import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import {
  GuestOnly,
  RequireAdmin,
  RequireApproved,
  RequireStatusGate,
} from './components/RouteGuards';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AccountStatusPage } from './pages/AccountStatusPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { DashboardPage } from './pages/DashboardPage';
import { ReportsPage } from './pages/ReportsPage';
import { SparksAndBadgesPage } from './pages/SparksAndBadgesPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { GuidePage } from './pages/GuidePage';
import { ProfilePage } from './pages/ProfilePage';

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            <Route
              path="/login"
              element={
                <GuestOnly>
                  <LoginPage />
                </GuestOnly>
              }
            />
            <Route
              path="/register"
              element={
                <GuestOnly>
                  <RegisterPage />
                </GuestOnly>
              }
            />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/status"
              element={
                <RequireStatusGate>
                  <AccountStatusPage />
                </RequireStatusGate>
              }
            />

            <Route
              path="/leaderboard"
              element={
                <RequireApproved>
                  <LeaderboardPage />
                </RequireApproved>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RequireApproved>
                  <DashboardPage />
                </RequireApproved>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireApproved>
                  <ReportsPage />
                </RequireApproved>
              }
            />
            <Route
              path="/sparks"
              element={
                <RequireApproved>
                  <SparksAndBadgesPage />
                </RequireApproved>
              }
            />
            <Route
              path="/guide"
              element={
                <RequireApproved>
                  <GuidePage />
                </RequireApproved>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireApproved>
                  <ProfilePage />
                </RequireApproved>
              }
            />
            <Route
              path="/students/:userId"
              element={
                <RequireApproved>
                  <PublicProfilePage />
                </RequireApproved>
              }
            />
            <Route
              path="/admin"
              element={
                <RequireApproved>
                  <RequireAdmin>
                    <AdminDashboardPage />
                  </RequireAdmin>
                </RequireApproved>
              }
            />

            <Route path="*" element={<Navigate to="/leaderboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
