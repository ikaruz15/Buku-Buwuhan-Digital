import type { CategorySide } from '../types/buwuhan';

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const dateIndoFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dateShortIndoFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const timeShortFormatter = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Mengambil hanya digit angka dari string input nominal.
 */
export function parseRupiahDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Memformat input nominal saat mengetik menjadi "150.000" (tanpa prefix Rp agar nyaman di field).
 */
export function formatRupiahInput(raw: string): string {
  const numeric = parseRupiahDigits(raw);
  if (numeric === 0) return '';
  return rupiahFormatter.format(numeric);
}

/**
 * Memformat angka menjadi teks Rupiah lengkap: "Rp 150.000".
 */
export function formatRupiah(amount: number): string {
  return `Rp ${rupiahFormatter.format(Math.max(0, Math.round(amount || 0)))}`;
}

/**
 * Menghasilkan kunci tanggal lokal YYYY-MM-DD (sesuai zona waktu perangkat HP/tablet).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateIndo(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  return dateIndoFormatter.format(new Date(y, m - 1, d));
}

export function formatDateShortIndo(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  return dateShortIndoFormatter.format(new Date(y, m - 1, d));
}

export const RETURN_EVENT_PRESETS = [
  'Nikahan',
  'Khitanan',
  'Tahlilan / 40-100 hari',
  'Bangun Rumah',
] as const;

export function formatTimeShort(date: Date | null | undefined): string {
  if (!date) return '--.--';
  return timeShortFormatter.format(date).replace(':', '.');
}

export const DEFAULT_SIDE_LABELS = {
  pihak_anak: 'Pihak Anak / Mempelai',
  pihak_orang_tua: 'Pihak Orang Tua',
} as const;

export const DEFAULT_ITEM_UNITS = [
  'Pcs',
  'Box',
  'Dus',
  'Paket',
  'Karung',
  'Kg',
  'Set',
  'Amplop Emas',
];

export const DEFAULT_CATEGORIES: Array<{
  id: string;
  side: CategorySide;
  name: string;
  sortOrder: number;
}> = [
  { id: 'keluarga-mempelai', side: 'pihak_anak', name: 'Keluarga Mempelai', sortOrder: 10 },
  { id: 'rekan-kerja-anak', side: 'pihak_anak', name: 'Rekan Kerja / Kantor', sortOrder: 20 },
  { id: 'teman-sekolah-kuliah', side: 'pihak_anak', name: 'Teman Sekolah / Kuliah', sortOrder: 30 },
  { id: 'keluarga-besar-ortu', side: 'pihak_orang_tua', name: 'Keluarga Besar Orang Tua', sortOrder: 40 },
  { id: 'tetangga-rt-rw', side: 'pihak_orang_tua', name: 'Tetangga / RT-RW', sortOrder: 50 },
  { id: 'instansi-ortu', side: 'pihak_orang_tua', name: 'Rekan / Instansi Orang Tua', sortOrder: 60 },
  { id: 'tamu-umum', side: 'umum', name: 'Umum / Lainnya', sortOrder: 70 },
];
