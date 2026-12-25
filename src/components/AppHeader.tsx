import { AlertTriangle, HelpCircle, LogOut, SearchCheck, Wifi, WifiOff } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';

export function AppHeader() {
  const { member, role, isSuperAdmin, availableEvents, eventConfig, logout } = useAuth();
  const { isOnline, syncState, lastError, clearError } = useSyncStatus();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
      isActive
        ? 'border-emerald-900 text-emerald-900 font-semibold'
        : 'border-transparent text-stone-600 hover:text-stone-900'
    }`;

  const balekakeClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[34px] px-3 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-emerald-900 border-emerald-900 text-white'
        : 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-5">
        {/* Zone 1: Wordmark + Active Buku Buwuhan + optional [DEMO] marker */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <NavLink
            to={role === 'admin' ? '/dashboard' : '/input'}
            className="text-base font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <img
              src="/logo.png"
              alt="Logo BuwuhanKu"
              referrerPolicy="no-referrer"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md object-cover shrink-0 border border-amber-500/25"
            />
            <span>BuwuhanKu</span>
          </NavLink>
          {eventConfig?.name && (
            <div className="hidden md:flex items-center gap-1.5 min-w-0 pl-2 border-l border-stone-200">
              <span
                title={eventConfig.name}
                className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded max-w-[200px] lg:max-w-[240px] truncate"
              >
                {eventConfig.name}
              </span>
              {eventConfig.isDemoEvent && (
                <span className="text-[11px] font-mono font-semibold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded leading-none shrink-0">
                  [DEMO]
                </span>
              )}
            </div>
          )}
        </div>

        {/* Zone 2 (Desktop): 2 clear modes separated by divider */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-5 text-sm font-medium overflow-x-auto py-1"
        >
          {/* Mode 1: Pencatatan & Manajemen */}
          <div className="flex items-center gap-5">
            {role === 'admin' && (
              <NavLink to="/dashboard" className={navLinkClass}>
                Ringkasan
              </NavLink>
            )}
            <NavLink to="/input" className={navLinkClass}>
              Input
            </NavLink>
            {role === 'admin' && (
              <>
                <NavLink to="/data-buwuhan" className={navLinkClass}>
                  Data
                </NavLink>
                <NavLink to="/tamu-import" className={navLinkClass}>
                  Import
                </NavLink>
                <NavLink to="/pengaturan" className={navLinkClass}>
                  Pengaturan
                </NavLink>
              </>
            )}
            {(isSuperAdmin || availableEvents.length > 1) && (
              <NavLink to="/pilih-acara" className={navLinkClass}>
                Buku
              </NavLink>
            )}
          </div>

          {/* Pemisah visual ke Mode 2: Cari & Balekake (Admin) */}
          {role === 'admin' && (
            <>
              <span className="h-5 w-px bg-stone-200 shrink-0" aria-hidden="true" />
              <NavLink to="/balekake" className={balekakeClass}>
                <SearchCheck className="w-4 h-4 shrink-0" />
                <span>Cari &amp; Balekake</span>
              </NavLink>
            </>
          )}
        </nav>

        {/* Zone 3: Connection/sync indicator + exit action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isOnline ? (
            <span
              title="Tidak ada koneksi internet"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-md whitespace-nowrap"
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          ) : syncState === 'error' ? (
            <button
              type="button"
              onClick={clearError}
              title={lastError || 'Gagal menyimpan data — klik untuk menutup'}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-900 bg-red-50 border border-red-200 rounded-md whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Gagal simpan</span>
            </button>
          ) : syncState === 'saving' ? (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-stone-500 whitespace-nowrap">
              Menyimpan…
            </span>
          ) : (
            <span
              title="Terhubung ke server"
              className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-emerald-900 whitespace-nowrap"
            >
              <Wifi className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Online</span>
            </span>
          )}

          <NavLink
            to="/bantuan"
            title="Panduan Cepat & Q&A"
            aria-label="Panduan Cepat & Q&A"
            className={({ isActive }) =>
              `inline-flex items-center gap-1 min-h-[40px] px-2 sm:px-2.5 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100'
              }`
            }
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Panduan</span>
          </NavLink>

          <button
            type="button"
            onClick={() => void handleLogout()}
            title={member ? `Keluar (${member.username})` : 'Keluar'}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 text-sm font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Bar Konteks Buku Aktif Mobile (agar panitia multi-buku tidak salah input) */}
      {eventConfig?.name && (
        <div className="md:hidden border-t border-emerald-100 bg-emerald-50/70 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-emerald-800/80 shrink-0">Buku aktif:</span>
            <span className="font-semibold text-emerald-950 truncate">{eventConfig.name}</span>
            {eventConfig.isDemoEvent && (
              <span className="text-[10px] font-mono font-semibold text-amber-900 bg-amber-100 border border-amber-300 px-1 py-0.5 rounded leading-none shrink-0">
                [DEMO]
              </span>
            )}
          </div>
          {(isSuperAdmin || availableEvents.length > 1) && (
            <NavLink
              to="/pilih-acara"
              className="font-semibold text-emerald-900 underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              Ganti Buku
            </NavLink>
          )}
        </div>
      )}

      {/* Bar Navigasi Mobile (2 mode langsung terlihat satu tap) */}
      {role === 'admin' && (
        <nav
          aria-label="Navigasi mobile"
          className="md:hidden border-t border-stone-100 px-3 py-2 flex items-center gap-3 overflow-x-auto bg-stone-50/70 text-xs font-medium"
        >
          <NavLink to="/balekake" className={balekakeClass}>
            <SearchCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Balekake</span>
          </NavLink>
          <span className="h-4 w-px bg-stone-300 shrink-0" aria-hidden="true" />
          <NavLink to="/input" className={navLinkClass}>
            Input
          </NavLink>
          <NavLink to="/dashboard" className={navLinkClass}>
            Ringkasan
          </NavLink>
          <NavLink to="/data-buwuhan" className={navLinkClass}>
            Data
          </NavLink>
          <NavLink to="/tamu-import" className={navLinkClass}>
            Import
          </NavLink>
          <NavLink to="/pengaturan" className={navLinkClass}>
            Pengaturan
          </NavLink>
          {(isSuperAdmin || availableEvents.length > 1) && (
            <NavLink to="/pilih-acara" className={navLinkClass}>
              Buku
            </NavLink>
          )}
        </nav>
      )}
    </header>
  );
}
