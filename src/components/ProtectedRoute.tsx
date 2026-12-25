import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../types/buwuhan';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  allowWithoutEvent?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  allowWithoutEvent = false,
}: ProtectedRouteProps) {
  const { authReady, user, member, role, isSuperAdmin, eventConfig, needsEventSetup, accessError, logout } =
    useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] px-4">
        <p className="text-sm text-stone-600">Memuat sesi...</p>
      </div>
    );
  }

  if (!user || needsEventSetup) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (accessError || !member || !role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] px-4 py-12">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <h1 className="text-lg font-semibold text-stone-900">Akses Tidak Tersedia</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {accessError || 'Akun Anda belum memiliki akses aktif pada acara ini.'}
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[44px] px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
          >
            Keluar & Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/input" replace />;
  }

  // Jika Developer belum memiliki acara sama sekali, arahkan ke /pilih-acara untuk membuat acara pertama
  if (isSuperAdmin && !eventConfig && !allowWithoutEvent) {
    return <Navigate to="/pilih-acara" replace />;
  }

  return <>{children}</>;
}
