import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, HelpCircle, Lock, LogIn, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  extractFriendlyFirestoreError,
  normalizeUsername,
  translateAuthError,
  validateUsername,
} from '../lib/authHelpers';

type AuthMode = 'login' | 'setup' | 'developer';

// Pola batik kawung geometris halus dalam warna emas sangat transparan
const BATIK_PATTERN_STYLE = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Cg fill='none' stroke='%23F5C563' stroke-width='0.9' stroke-opacity='0.14'%3E%3Ccircle cx='32' cy='32' r='11'/%3E%3Ccircle cx='0' cy='0' r='11'/%3E%3Ccircle cx='64' cy='0' r='11'/%3E%3Ccircle cx='0' cy='64' r='11'/%3E%3Ccircle cx='64' cy='64' r='11'/%3E%3Cpath d='M32 10 Q39 25 54 32 Q39 39 32 54 Q25 39 10 32 Q25 25 32 10 Z'/%3E%3Ccircle cx='32' cy='32' r='2' fill='%23F5C563' fill-opacity='0.18'/%3E%3C/g%3E%3C/svg%3E")`,
  backgroundSize: '64px 64px',
};

export function LoginPage() {
  const {
    authReady,
    user,
    member,
    role,
    isSuperAdmin,
    availableEvents,
    needsEventSetup,
    loginWithUsername,
    registerDeveloperAccount,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Field pendaftaran satu kali akun Developer
  const [displayName, setDisplayName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const requestedFrom = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (!authReady || !user || !member || needsEventSetup) return;

    if (isSuperAdmin) {
      if (availableEvents.length === 0 || availableEvents.length > 1) {
        navigate('/pilih-acara', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
      return;
    }

    if (role === 'admin') {
      navigate(requestedFrom && requestedFrom !== '/login' ? requestedFrom : '/dashboard', {
        replace: true,
      });
      return;
    }

    navigate('/input', { replace: true });
  }, [authReady, user, member, role, isSuperAdmin, availableEvents.length, needsEventSetup, navigate, requestedFrom]);

  useEffect(() => {
    if (authReady && user && needsEventSetup) {
      setMode('setup');
    }
  }, [authReady, user, needsEventSetup]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const usernameError = validateUsername(username);
    if (usernameError) {
      setErrorMessage(usernameError);
      return;
    }
    if (!password) {
      setErrorMessage('Password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithUsername(username, password);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code) {
        setErrorMessage(translateAuthError(err));
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Gagal masuk. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeveloperSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (password.length < 6) {
      setErrorMessage('Password minimal 6 karakter.');
      return;
    }
    if (!displayName.trim()) {
      setErrorMessage('Nama tampilan developer wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      await registerDeveloperAccount({
        password,
        displayName: displayName.trim(),
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code) {
        setErrorMessage(translateAuthError(err));
      } else {
        setErrorMessage(extractFriendlyFirestoreError(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[linear-gradient(155deg,#4A0E17_0%,#34070F_55%,#2B050B_100%)] px-4 gap-3">
        <img
          src="/logo.png"
          alt="Logo BuwuhanKu"
          referrerPolicy="no-referrer"
          width={64}
          height={64}
          className="w-16 h-16 rounded-2xl object-cover ring-1 ring-amber-400/30 shadow-xl"
        />
        <p className="text-sm text-amber-100/80">Menyiapkan aplikasi...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[linear-gradient(155deg,#4A0E17_0%,#34070F_55%,#2B050B_100%)] flex flex-col justify-between px-4 py-8 sm:py-10">
      {/* Lapisan pola batik kawung tradisional samar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-75"
        style={BATIK_PATTERN_STYLE}
      />
      {/* Pendar cahaya hangat halus di belakang logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-[-10%] left-1/2 -translate-x-1/2 w-[540px] h-[360px] rounded-full bg-amber-500/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-[-15%] right-[-10%] w-[420px] h-[420px] rounded-full bg-[#7A1826]/40 blur-3xl"
      />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center w-full">
        {/* Identitas Brand di Atas Kartu */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="relative mb-3">
            <img
              src="/logo.png"
              alt="Logo BuwuhanKu"
              referrerPolicy="no-referrer"
              width={96}
              height={96}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shadow-2xl ring-1 ring-amber-300/35"
            />
          </div>
          <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight text-amber-400 drop-shadow-sm">
            BuwuhanKu
          </h1>
          <p className="text-sm sm:text-[15px] font-medium text-amber-50/90 mt-0.5 tracking-wide">
            Buku Buwuhan Digital
          </p>
        </div>

        {/* Kartu Login Frosted Glass */}
        <section className="relative overflow-hidden backdrop-blur-md bg-white/10 border border-white/20 shadow-2xl rounded-2xl p-6 md:p-8 max-w-md w-full mx-auto">
          {/* Watermark logo transparan halus di dalam kartu */}
          <img
            src="/logo.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none select-none absolute -bottom-10 -right-10 w-48 h-48 sm:w-56 sm:h-56 object-contain opacity-[0.07]"
          />

          <div className="relative z-10">
            <div className="mb-5 text-center sm:text-left">
              <h2 className="text-xl font-bold text-white tracking-tight">
                {mode === 'login'
                  ? 'Selamat Datang'
                  : mode === 'developer'
                    ? 'Setup Akun Developer'
                    : 'Akun Belum Terhubung'}
              </h2>
              <p className="text-sm text-amber-100/80 mt-1">
                {mode === 'login'
                  ? 'Masuk ke Buku Buwuhan'
                  : mode === 'developer'
                    ? 'Pendaftaran satu kali Super Admin untuk membuat & mengelola semua Buku Buwuhan.'
                    : 'Akun Anda belum terdaftar pada Buku Buwuhan mana pun.'}
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 px-3.5 py-3 bg-red-950/65 border border-red-400/40 rounded-xl text-sm text-red-100"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-sm font-medium text-amber-50 mb-1.5"
                  >
                    Username
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-amber-200/75 absolute left-3.5 pointer-events-none" />
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="Contoh: admin_budi"
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="username"
                      spellCheck={false}
                      className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 bg-white/10 border border-white/25 focus:border-amber-400 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/30 rounded-xl text-base text-white placeholder:text-white/45 transition-colors"
                    />
                  </div>
                  <p className="text-xs text-amber-100/65 mt-1.5">
                    Huruf kecil dan angka tanpa spasi.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-amber-50 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-amber-200/75 absolute left-3.5 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      autoComplete="current-password"
                      className="w-full min-h-[48px] pl-10 pr-12 py-2.5 bg-white/10 border border-white/25 focus:border-amber-400 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/30 rounded-xl text-base text-white placeholder:text-white/45 transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 text-amber-200/80 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[50px] px-4 py-3 mt-2 bg-[linear-gradient(90deg,#D97706_0%,#F59E0B_100%)] hover:from-[#B45309] hover:to-[#D97706] disabled:opacity-60 text-stone-950 text-base font-bold rounded-xl shadow-lg shadow-amber-950/40 transition-all cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
                  {!submitting && <LogIn className="w-4 h-4 shrink-0" />}
                </button>
              </form>
            )}

            {mode === 'developer' && (
              <form onSubmit={(e) => void handleDeveloperSubmit(e)} className="space-y-4" noValidate>
                <div>
                  <label className="block text-sm font-medium text-amber-50 mb-1.5">
                    Username
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-amber-200/60 absolute left-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value="developer"
                      readOnly
                      className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 bg-black/25 border border-white/15 rounded-xl text-base font-mono text-amber-200"
                    />
                  </div>
                  <p className="text-xs text-amber-100/65 mt-1.5">
                    Hanya dapat didaftarkan satu kali untuk membuat &amp; mengelola semua Buku Buwuhan klien.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="dev-displayname"
                    className="block text-sm font-medium text-amber-50 mb-1.5"
                  >
                    Nama Tampilan
                  </label>
                  <input
                    id="dev-displayname"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Developer Utama"
                    maxLength={80}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white/10 border border-white/25 focus:border-amber-400 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/30 rounded-xl text-base text-white placeholder:text-white/45 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dev-password"
                    className="block text-sm font-medium text-amber-50 mb-1.5"
                  >
                    Password Developer
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-amber-200/75 absolute left-3.5 pointer-events-none" />
                    <input
                      id="dev-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password yang Anda tetapkan"
                      autoComplete="new-password"
                      className="w-full min-h-[48px] pl-10 pr-12 py-2.5 bg-white/10 border border-white/25 focus:border-amber-400 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/30 rounded-xl text-base text-white placeholder:text-white/45 transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 text-amber-200/80 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-amber-100/65 mt-1.5">
                    Password tidak disimpan di kode sumber dan langsung dikirim ke Firebase Auth.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[50px] px-4 py-3 mt-2 bg-[linear-gradient(90deg,#D97706_0%,#F59E0B_100%)] hover:from-[#B45309] hover:to-[#D97706] disabled:opacity-60 text-stone-950 text-base font-bold rounded-xl shadow-lg shadow-amber-950/40 transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting ? 'Mendaftarkan...' : 'Aktifkan Akun Developer'}
                </button>
              </form>
            )}

            {mode === 'setup' && (
              <div className="space-y-4">
                <p className="text-sm text-amber-50/90 leading-relaxed">
                  Pembuatan <strong className="text-amber-300">Buku Buwuhan</strong> baru hanya
                  dilakukan oleh akun <strong className="text-amber-300">Developer</strong>. Silakan
                  hubungi Developer untuk membuatkan buku dan menambahkan akun Anda sebagai Member
                  Buku.
                </p>
                {needsEventSetup && (
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="w-full min-h-[46px] px-4 py-2 text-sm font-semibold border border-white/25 bg-white/10 hover:bg-white/20 rounded-xl text-white cursor-pointer transition-colors"
                  >
                    Keluar &amp; Ganti Akun
                  </button>
                )}
              </div>
            )}

            {/* Tautan Bantuan di Bawah Form */}
            {mode === 'login' && (
              <div className="mt-5 pt-4 border-t border-white/15 text-center">
                <Link
                  to="/bantuan"
                  className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm text-amber-100/85 hover:text-amber-300 transition-colors min-h-[36px] px-2"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>Butuh bantuan? Buka Panduan / Hubungi Admin</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Tautan Mode Tambahan (Developer Setup / Kembali ke Login) */}
        {!needsEventSetup && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm">
            {mode !== 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setMode('login');
                }}
                className="text-amber-100/85 hover:text-amber-300 underline underline-offset-4 cursor-pointer min-h-[40px] px-2"
              >
                Kembali ke halaman masuk
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-amber-100/60">
                <span>Buku Buwuhan baru dibuatkan oleh Developer.</span>
                <span aria-hidden="true" className="text-amber-200/35">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setMode('developer');
                  }}
                  className="text-amber-200/85 hover:text-amber-300 underline underline-offset-4 cursor-pointer min-h-[36px] px-1"
                >
                  Setup Developer
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 mt-8 text-center">
        <p className="text-xs text-amber-100/60 tracking-wide">
          &copy; BuwuhanKu — Catat Rapi, Mudah Balekake
        </p>
      </footer>
    </div>
  );
}
