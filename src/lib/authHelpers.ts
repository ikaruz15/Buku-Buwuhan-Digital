export const USERNAME_REGEX = /^[a-z0-9]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return 'Username wajib diisi.';
  }
  if (/\s/.test(raw.trim())) {
    return 'Username tidak boleh mengandung spasi.';
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return 'Username harus 3–32 karakter, hanya huruf kecil dan angka tanpa spasi.';
  }
  return null;
}

export function usernameToEmail(username: string, domain: string): string {
  const normalized = normalizeUsername(username);
  return `${normalized}@${domain}`;
}

export function emailToUsername(email: string | null | undefined): string {
  if (!email) return '';
  const atIndex = email.indexOf('@');
  if (atIndex === -1) return email.toLowerCase();
  return email.slice(0, atIndex).toLowerCase();
}

export function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Username atau password salah. Periksa kembali lalu coba lagi.';
    case 'auth/invalid-email':
      return 'Format username tidak valid. Gunakan hanya huruf kecil dan angka tanpa spasi.';
    case 'auth/email-already-in-use':
      return 'Username sudah terdaftar. Silakan langsung masuk dengan username tersebut.';
    case 'auth/weak-password':
      return 'Password minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan oleh Admin.';
    default:
      return 'Gagal memproses login. Silakan coba beberapa saat lagi.';
  }
}

export function extractFriendlyFirestoreError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'Terjadi kesalahan saat menyimpan data. Silakan coba lagi.';
  }

  try {
    const parsed = JSON.parse(error.message) as { error?: string };
    const inner = parsed?.error || error.message;
    if (inner.includes('permission-denied') || inner.includes('Missing or insufficient permissions')) {
      return 'Akses ditolak. Pastikan akun Anda terdaftar dan aktif pada acara ini.';
    }
    if (inner.includes('Quota exceeded')) {
      return 'Kuota harian database tercapai. Silakan hubungi pengelola acara.';
    }
    return 'Gagal terhubung ke database. Periksa koneksi internet Anda.';
  } catch {
    if (error.message.includes('permission-denied') || error.message.includes('Missing or insufficient permissions')) {
      return 'Akses ditolak. Pastikan akun Anda memiliki izin yang sesuai.';
    }
    return error.message || 'Terjadi kesalahan. Silakan coba lagi.';
  }
}
