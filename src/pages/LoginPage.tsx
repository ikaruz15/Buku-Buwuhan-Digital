import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  extractFriendlyFirestoreError,
  normalizeUsername,
  translateAuthError,
  validateUsername,
} from '../lib/authHelpers';

type AuthMode = 'login' | 'setup' | 'developer';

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
    registerFirstAdmin,
    registerDeveloperAccount,
    completeEventSetup,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Field pembuatan akun Admin pertama / Developer / inisialisasi acara
  const [displayName, setDisplayName] = useState('');
  const [eventName, setEventName] = useState('');
  const [coupleNames, setCoupleNames] = useState('');
  const [eventLocation, setEventLocation] = useState('');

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

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!needsEventSetup) {
      const usernameError = validateUsername(username);
      if (usernameError) {
        setErrorMessage(usernameError);
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password minimal 6 karakter.');
        return;
      }
    }

    if (!displayName.trim()) {
      setErrorMessage('Nama lengkap admin wajib diisi.');
      return;
    }
    if (!eventName.trim()) {
      setErrorMessage('Nama acara wajib diisi.');
      return;
    }
    if (!coupleNames.trim()) {
      setErrorMessage('Nama mempelai atau tuan rumah wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      if (needsEventSetup && user) {
        await completeEventSetup({
          displayName: displayName.trim(),
          eventName: eventName.trim(),
          coupleNames: coupleNames.trim(),
          location: eventLocation.trim(),
        });
      } else {
        await registerFirstAdmin({
          username,
          password,
          displayName: displayName.trim(),
          eventName: eventName.trim(),
          coupleNames: coupleNames.trim(),
          location: eventLocation.trim(),
        });
      }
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
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] px-4">
        <p className="text-sm text-stone-600">Menyiapkan aplikasi...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Buku Buwuhan Digital</h1>
          <p className="text-sm text-stone-600 mt-1">
            {mode === 'login'
              ? 'Masuk menggunakan username dan password panitia.'
              : mode === 'developer'
                ? 'Pendaftaran satu kali akun Developer (Super Admin) untuk akses semua acara.'
                : 'Buat akun admin pertama dan informasi awal acara.'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 px-3.5 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <span className="leading-snug">{errorMessage}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-username" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                  placeholder="contoh: panitia1"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  spellCheck={false}
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                />
                <p className="text-xs text-stone-500 mt-1">Huruf kecil dan angka tanpa spasi.</p>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    className="w-full min-h-[48px] pl-3.5 pr-12 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 text-stone-500 hover:text-stone-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-3 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed mt-2"
              >
                {submitting ? 'Memproses...' : 'Masuk'}
              </button>
            </form>
          )}

          {mode === 'developer' && (
            <form onSubmit={(e) => void handleDeveloperSubmit(e)} className="space-y-4" noValidate>
              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1.5">Username</label>
                <input
                  type="text"
                  value="developer"
                  readOnly
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-stone-100 border border-stone-200 rounded-lg text-base font-mono text-stone-700"
                />
                <p className="text-xs text-stone-500 mt-1">
                  Hanya dapat didaftarkan satu kali dengan akses penuh multi-acara.
                </p>
              </div>

              <div>
                <label htmlFor="dev-displayname" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Nama Tampilan
                </label>
                <input
                  id="dev-displayname"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="contoh: Developer Utama"
                  maxLength={80}
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                />
              </div>

              <div>
                <label htmlFor="dev-password" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Password Developer
                </label>
                <div className="relative flex items-center">
                  <input
                    id="dev-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password yang Anda tetapkan"
                    autoComplete="new-password"
                    className="w-full min-h-[48px] pl-3.5 pr-12 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 text-stone-500 hover:text-stone-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-stone-500 mt-1">
                  Password tidak disimpan di kode sumber dan langsung dikirim ke Firebase Auth.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-3 bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed mt-2"
              >
                {submitting ? 'Mendaftarkan...' : 'Aktifkan Akun Developer'}
              </button>
            </form>
          )}

          {mode === 'setup' && (
            <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-4" noValidate>
              {!needsEventSetup && (
                <>
                  <div>
                    <label htmlFor="setup-username" className="block text-sm font-medium text-stone-800 mb-1.5">
                      Username Admin
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="contoh: adminutama"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                    />
                    <p className="text-xs text-stone-500 mt-1">3–32 karakter, huruf kecil dan angka tanpa spasi.</p>
                  </div>

                  <div>
                    <label htmlFor="setup-password" className="block text-sm font-medium text-stone-800 mb-1.5">
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="setup-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className="w-full min-h-[48px] pl-3.5 pr-12 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 text-stone-500 hover:text-stone-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="setup-displayname" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Nama Lengkap Admin
                </label>
                <input
                  id="setup-displayname"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="contoh: Hendra Wijaya"
                  maxLength={80}
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                />
              </div>

              <div className="pt-2 border-t border-stone-100 space-y-4">
                <div>
                  <label htmlFor="setup-eventname" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Nama Acara
                  </label>
                  <input
                    id="setup-eventname"
                    type="text"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="contoh: Resepsi Pernikahan"
                    maxLength={120}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                </div>

                <div>
                  <label htmlFor="setup-couple" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Nama Mempelai / Tuan Rumah
                  </label>
                  <input
                    id="setup-couple"
                    type="text"
                    value={coupleNames}
                    onChange={(e) => setCoupleNames(e.target.value)}
                    placeholder="contoh: Budi & Ani"
                    maxLength={120}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                </div>

                <div>
                  <label htmlFor="setup-location" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Lokasi Acara <span className="font-normal text-stone-500">(opsional)</span>
                  </label>
                  <input
                    id="setup-location"
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="contoh: Gedung Serbaguna"
                    maxLength={160}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-3 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed mt-2"
              >
                {submitting ? 'Menyimpan Acara...' : 'Buat Acara & Masuk'}
              </button>

              {needsEventSetup && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full min-h-[44px] px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                >
                  Keluar & Ganti Akun
                </button>
              )}
            </form>
          )}
        </div>

        {!needsEventSetup && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
            {mode !== 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setMode('login');
                }}
                className="text-stone-600 hover:text-emerald-900 underline underline-offset-4 cursor-pointer min-h-[40px] px-2"
              >
                Kembali ke halaman masuk
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setMode('setup');
                  }}
                  className="text-stone-600 hover:text-emerald-900 underline underline-offset-4 cursor-pointer min-h-[40px] px-2"
                >
                  Siapkan akun admin pertama
                </button>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setMode('developer');
                  }}
                  className="text-stone-500 hover:text-stone-900 underline underline-offset-4 cursor-pointer min-h-[40px] px-2"
                >
                  Setup Developer
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
