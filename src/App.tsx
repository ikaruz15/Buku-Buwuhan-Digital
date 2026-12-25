import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { SyncStatusProvider } from './contexts/SyncStatusContext';
import { BalekakePage } from './pages/BalekakePage';
import { BantuanPage } from './pages/BantuanPage';
import { DashboardPage } from './pages/DashboardPage';
import { DataBuwuhanPage } from './pages/DataBuwuhanPage';
import { EventSelectorPage } from './pages/EventSelectorPage';
import { ImportPage } from './pages/ImportPage';
import { InputPage } from './pages/InputPage';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <SyncStatusProvider>
        <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/pilih-acara"
              element={
                <ProtectedRoute allowedRoles={['admin', 'petugas']} allowWithoutEvent>
                  <EventSelectorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/input"
              element={
                <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                  <InputPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/data-buwuhan"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <DataBuwuhanPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/balekake"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <BalekakePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tamu-import"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <ImportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pengaturan"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bantuan"
              element={
                <ProtectedRoute allowedRoles={['admin', 'petugas']} allowWithoutEvent>
                  <BantuanPage />
                </ProtectedRoute>
              }
            />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
        </AuthProvider>
      </SyncStatusProvider>
    </ErrorBoundary>
  );
}
