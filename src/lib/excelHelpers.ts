import * as XLSX from 'xlsx';
import type {
  AttendanceStatus,
  BuwuhanEntry,
  EventSideLabels,
  GiftType,
  GuestCategory,
  GuestSide,
} from '../types/buwuhan';
import { getLocalDateKey } from './formatters';

export interface ParsedGuestRow {
  rowNumber: number;
  fullName: string;
  alias: string;
  address: string;
  attendanceStatus: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  errors: string[];
}

export interface ParsedBuwuhanRow {
  rowNumber: number;
  donorName: string;
  donorAlias: string;
  donorAddress: string;
  attendanceStatus: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  giftType: GiftType;
  amount: number;
  itemName: string;
  itemQty: number;
  itemUnit: string;
  estimatedValue: number;
  notes: string;
  isReturned: boolean;
  returnedAt: string;
  returnEvent: string;
  returnNotes: string;
  entryDateKey: string;
  errors: string[];
}

/**
 * Mencegah formula injection saat membuka CSV/Excel di spreadsheet.
 */
function safeCellText(value: string): string {
  if (!value) return '';
  const trimmed = String(value);
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function normalizeHeader(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, '');
}

function pickCell(row: Record<string, unknown>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const found = entries.find(([k]) => normalizeHeader(k) === normalizeHeader(alias));
    if (found && found[1] !== undefined && found[1] !== null) {
      return String(found[1]).trim();
    }
  }
  return '';
}

function parseSideValue(raw: string): GuestSide | null {
  const cleaned = raw.toLowerCase().trim();
  if (!cleaned) return null;
  if (
    cleaned === 'anak' ||
    cleaned === 'mempelai' ||
    cleaned === 'pihak anak' ||
    cleaned === 'pihak_anak' ||
    cleaned.includes('anak') ||
    cleaned.includes('mempelai')
  ) {
    return 'pihak_anak';
  }
  if (
    cleaned === 'orang tua' ||
    cleaned === 'ortu' ||
    cleaned === 'pihak orang tua' ||
    cleaned === 'pihak_orang_tua' ||
    cleaned.includes('orang tua') ||
    cleaned.includes('ortu')
  ) {
    return 'pihak_orang_tua';
  }
  return null;
}

function parseGiftTypeValue(raw: string): GiftType | null {
  const cleaned = raw.toLowerCase().trim();
  if (!cleaned) return null;
  if (cleaned === 'uang' || cleaned === 'amplop' || cleaned === 'cash' || cleaned.includes('uang')) {
    return 'uang';
  }
  if (cleaned === 'barang' || cleaned === 'kado' || cleaned === 'hadiah' || cleaned.includes('barang')) {
    return 'barang';
  }
  return null;
}

function parseAttendanceStatus(raw: string): AttendanceStatus {
  const cleaned = raw.toLowerCase().trim();
  if (
    cleaned === 'sendiri' ||
    cleaned === 'bujang' ||
    cleaned === 'sendirian' ||
    cleaned === 'tunggal' ||
    cleaned.includes('sendiri') ||
    cleaned.includes('bujang')
  ) {
    return 'sendiri';
  }
  return 'sekalian';
}

function parseReturnedStatus(raw: string): boolean {
  const cleaned = raw.toLowerCase().trim();
  if (!cleaned) return false;
  if (cleaned.includes('belum') || cleaned === 'tidak' || cleaned === 'no' || cleaned === 'false' || cleaned === '0') {
    return false;
  }
  return (
    cleaned.includes('sudah') ||
    cleaned.includes('lunas') ||
    cleaned.includes('kembali') ||
    cleaned === 'ya' ||
    cleaned === 'yes' ||
    cleaned === 'true' ||
    cleaned === '1'
  );
}

function parseNumeric(raw: string): number {
  const cleaned = raw.replace(/[Rr][Pp]\.?|\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!cleaned) return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function parseDateKey(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Serial angka Excel
  if (/^\d{5}$/.test(trimmed)) {
    const parsed = XLSX.SSF.parse_date_code(Number(trimmed));
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  return '';
}

export async function parseUploadFile(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File tidak memiliki lembar data.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows.filter((row) =>
    Object.values(row).some((val) => String(val ?? '').trim() !== ''),
  );
}

export function validateGuestRows(
  rawRows: Record<string, unknown>[],
  categories: GuestCategory[],
): ParsedGuestRow[] {
  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const errors: string[] = [];

    const fullName = pickCell(row, ['Nama', 'Nama Tamu', 'Nama Lengkap', 'fullName']);
    const alias = pickCell(row, ['Alias', 'Alias / Sapaan', 'Sapaan', 'Panggilan', 'Nama Panggilan', 'alias']);
    const address = pickCell(row, ['Alamat', 'Instansi', 'Asal', 'Alamat / Instansi', 'Dusun', 'address']);
    const rawAttendance = pickCell(row, [
      'Status (Sekalian/Sendiri)',
      'Status Kehadiran',
      'Kehadiran',
      'Status',
      'attendanceStatus',
    ]);
    const rawSide = pickCell(row, ['Pihak', 'Kategori', 'Kategori Tamu', 'side']);
    const rawSubLabel = pickCell(row, ['Sub-label', 'Sub Label', 'Sublabel', 'Lingkungan', 'categoryName']);

    if (!fullName) {
      errors.push('Nama wajib diisi');
    } else if (fullName.length > 100) {
      errors.push('Nama maksimal 100 karakter');
    }

    if (alias.length > 80) {
      errors.push('Alias/sapaan maksimal 80 karakter');
    }

    if (address.length > 160) {
      errors.push('Alamat maksimal 160 karakter');
    }

    const parsedSide = parseSideValue(rawSide);
    if (!parsedSide) {
      errors.push('Pihak wajib "Anak" atau "Orang Tua"');
    }

    const matchedCategory = rawSubLabel
      ? categories.find((c) => c.name.toLowerCase() === rawSubLabel.toLowerCase())
      : undefined;

    return {
      rowNumber,
      fullName: fullName.slice(0, 100),
      alias: alias.slice(0, 80),
      address: address.slice(0, 160),
      attendanceStatus: parseAttendanceStatus(rawAttendance),
      side: parsedSide ?? 'pihak_anak',
      categoryId: matchedCategory?.id ?? '',
      categoryName: (matchedCategory?.name ?? rawSubLabel).slice(0, 60),
      errors,
    };
  });
}

export function validateBuwuhanRows(
  rawRows: Record<string, unknown>[],
  categories: GuestCategory[],
  defaultDateKey: string,
): ParsedBuwuhanRow[] {
  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const errors: string[] = [];

    const donorName = pickCell(row, ['Nama', 'Nama Pemberi', 'Nama Tamu', 'Nama Lengkap', 'donorName']);
    const donorAlias = pickCell(row, ['Alias', 'Alias / Sapaan', 'Sapaan', 'Panggilan', 'Nama Panggilan', 'donorAlias']);
    const donorAddress = pickCell(row, ['Alamat', 'Alamat / Instansi', 'Instansi', 'Asal', 'Dusun', 'donorAddress']);
    const rawAttendance = pickCell(row, [
      'Status (Sekalian/Sendiri)',
      'Status Kehadiran',
      'Kehadiran',
      'attendanceStatus',
    ]);
    const rawSide = pickCell(row, ['Pihak', 'Kategori', 'Kategori Tamu', 'side']);
    const rawSubLabel = pickCell(row, ['Sub-label', 'Sub Label', 'Sublabel', 'categoryName']);
    const rawType = pickCell(row, ['Jenis', 'Jenis Buwuhan', 'Tipe', 'giftType']);
    const rawAmount = pickCell(row, ['Nominal', 'Nominal Uang', 'Uang', 'Jumlah Uang', 'amount']);
    const itemName = pickCell(row, ['Nama Barang', 'Barang', 'itemName']);
    const rawQty = pickCell(row, ['Qty', 'Jumlah', 'Jumlah Barang', 'itemQty']);
    const itemUnit = pickCell(row, ['Satuan', 'itemUnit']);
    const rawEstimate = pickCell(row, ['Perkiraan Nilai', 'Estimasi Nilai', 'estimatedValue']);
    const notes = pickCell(row, ['Catatan', 'Keterangan', 'notes']);
    const rawDate = pickCell(row, ['Tanggal', 'entryDateKey']);
    const rawReturned = pickCell(row, ['Status Pengembalian', 'Dikembalikan', 'Sudah Kembali', 'isReturned']);
    const rawReturnedAt = pickCell(row, [
      'Tanggal Balekake',
      'Tanggal Kembali',
      'Tgl Kembali',
      'Tanggal Pengembalian',
      'returnedAt',
    ]);
    const returnEvent = pickCell(row, [
      'Acara Pengembalian',
      'Acara Balekake',
      'Untuk Acara',
      'returnEvent',
    ]);
    const returnNotes = pickCell(row, [
      'Catatan Balekake',
      'Catatan Pengembalian',
      'Ket Pengembalian',
      'returnNotes',
    ]);

    if (!donorName) {
      errors.push('Nama pemberi wajib diisi');
    } else if (donorName.length > 100) {
      errors.push('Nama maksimal 100 karakter');
    }

    if (donorAlias.length > 80) {
      errors.push('Alias/sapaan maksimal 80 karakter');
    }

    const parsedSide = parseSideValue(rawSide);
    if (!parsedSide) {
      errors.push('Pihak wajib "Anak" atau "Orang Tua"');
    }

    let parsedType = parseGiftTypeValue(rawType);
    if (!parsedType) {
      if (rawAmount && !itemName) parsedType = 'uang';
      else if (itemName) parsedType = 'barang';
    }
    if (!parsedType) {
      errors.push('Jenis wajib "Uang" atau "Barang"');
    }

    const amount = parsedType === 'uang' ? parseNumeric(rawAmount) : 0;
    const itemQty = parsedType === 'barang' ? (rawQty ? parseNumeric(rawQty) : 1) : 0;
    const estimatedValue = parsedType === 'barang' ? parseNumeric(rawEstimate) : 0;

    if (parsedType === 'uang') {
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.push('Nominal uang harus angka > 0');
      }
    } else if (parsedType === 'barang') {
      if (!itemName) errors.push('Nama barang wajib diisi');
      if (!Number.isFinite(itemQty) || itemQty <= 0) errors.push('Qty barang harus > 0');
      if (!itemUnit) errors.push('Satuan barang wajib diisi');
      if (!Number.isFinite(estimatedValue) || estimatedValue < 0) errors.push('Perkiraan nilai tidak valid');
    }

    const parsedDate = parseDateKey(rawDate, defaultDateKey || getLocalDateKey());
    if (!parsedDate) {
      errors.push('Format tanggal gunakan YYYY-MM-DD');
    }

    const isReturned = parseReturnedStatus(rawReturned);
    const parsedReturnedAt = rawReturnedAt ? parseDateKey(rawReturnedAt, '') : '';
    if (rawReturnedAt && !parsedReturnedAt) {
      errors.push('Format tanggal kembali gunakan YYYY-MM-DD');
    }

    const matchedCategory = rawSubLabel
      ? categories.find((c) => c.name.toLowerCase() === rawSubLabel.toLowerCase())
      : undefined;

    return {
      rowNumber,
      donorName: donorName.slice(0, 100),
      donorAlias: donorAlias.slice(0, 80),
      donorAddress: donorAddress.slice(0, 160),
      attendanceStatus: parseAttendanceStatus(rawAttendance),
      side: parsedSide ?? 'pihak_anak',
      categoryId: matchedCategory?.id ?? '',
      categoryName: (matchedCategory?.name ?? rawSubLabel).slice(0, 60),
      giftType: parsedType ?? 'uang',
      amount: Number.isFinite(amount) ? Math.round(amount) : 0,
      itemName: itemName.slice(0, 120),
      itemQty: Number.isFinite(itemQty) ? itemQty : 0,
      itemUnit: itemUnit.slice(0, 40),
      estimatedValue: Number.isFinite(estimatedValue) ? Math.round(estimatedValue) : 0,
      notes: notes.slice(0, 240),
      isReturned,
      returnedAt: isReturned ? parsedReturnedAt : '',
      returnEvent: isReturned ? returnEvent.slice(0, 120) : '',
      returnNotes: returnNotes.slice(0, 240),
      entryDateKey: parsedDate || defaultDateKey || getLocalDateKey(),
      errors,
    };
  });
}

export function downloadGuestTemplate(): void {
  const rows = [
    {
      Nama: 'Bpk. Ahmad Santoso',
      'Alias / Sapaan': 'Pak To',
      Alamat: 'RT 03 / RW 01',
      'Status (Sekalian/Sendiri)': 'Sekalian',
      Pihak: 'Orang Tua',
      'Sub-label': 'Tetangga / RT-RW',
    },
    {
      Nama: 'Siti Rahmawati',
      'Alias / Sapaan': 'Siti',
      Alamat: 'PT Maju Bersama',
      'Status (Sekalian/Sendiri)': 'Sendiri',
      Pihak: 'Anak',
      'Sub-label': 'Rekan Kerja / Kantor',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 24 }, { wch: 22 }, { wch: 14 }, { wch: 24 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Tamu');
  XLSX.writeFile(workbook, 'template-daftar-tamu.xlsx');
}

export function downloadBuwuhanTemplate(): void {
  const today = getLocalDateKey();
  const rows = [
    {
      Tanggal: today,
      Nama: 'Bpk. Joko Susilo',
      'Alias / Sapaan': 'Pak Joko',
      Alamat: 'Desa Melati RT 02',
      'Status (Sekalian/Sendiri)': 'Sekalian',
      Pihak: 'Orang Tua',
      'Sub-label': 'Tetangga / RT-RW',
      Jenis: 'Uang',
      Nominal: 200000,
      'Nama Barang': '',
      Qty: '',
      Satuan: '',
      'Perkiraan Nilai': '',
      Catatan: '',
      'Status Pengembalian': 'Belum Dikembalikan',
      'Tanggal Balekake': '',
      'Acara Pengembalian': '',
      'Catatan Balekake': '',
    },
    {
      Tanggal: today,
      Nama: 'Rina Kurnia',
      'Alias / Sapaan': 'Rina',
      Alamat: 'Divisi Keuangan',
      'Status (Sekalian/Sendiri)': 'Sendiri',
      Pihak: 'Anak',
      'Sub-label': 'Rekan Kerja / Kantor',
      Jenis: 'Barang',
      Nominal: '',
      'Nama Barang': 'Rice Cooker',
      Qty: 1,
      Satuan: 'Box',
      'Perkiraan Nilai': 350000,
      Catatan: 'Titipan rekan',
      'Status Pengembalian': 'Sudah Dikembalikan',
      'Tanggal Balekake': today,
      'Acara Pengembalian': 'Nikahan',
      'Catatan Balekake': 'Sudah dikembalikan saat resepsi Rina',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    { wch: 20 },
    { wch: 22 },
    { wch: 14 },
    { wch: 22 },
    { wch: 10 },
    { wch: 14 },
    { wch: 20 },
    { wch: 8 },
    { wch: 10 },
    { wch: 16 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 22 },
    { wch: 28 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Buwuhan');
  XLSX.writeFile(workbook, 'template-riwayat-buwuhan.xlsx');
}

function buildExportRows(entries: BuwuhanEntry[], sideLabels: EventSideLabels) {
  return entries.map((e, index) => ({
    No: index + 1,
    Tanggal: e.entryDateKey,
    'Nama Pemberi': safeCellText(e.donorName),
    'Alias / Sapaan': safeCellText(e.donorAlias || ''),
    'Alamat / Instansi': safeCellText(e.donorAddress),
    'Status (Sekalian/Sendiri)':
      e.attendanceStatus === 'sendiri'
        ? 'Sendiri'
        : e.attendanceStatus === 'sekalian'
          ? 'Sekalian'
          : '',
    'Kategori Tamu': safeCellText(sideLabels[e.side] || e.side),
    'Pihak Anak (Rp)': e.giftType === 'uang' && e.side === 'pihak_anak' ? e.amount : 0,
    'Pihak Orang Tua (Rp)': e.giftType === 'uang' && e.side === 'pihak_orang_tua' ? e.amount : 0,
    'Sub-label': safeCellText(e.categoryName),
    Jenis: e.giftType === 'uang' ? 'Uang' : 'Barang',
    'Nominal Uang (Rp)': e.giftType === 'uang' ? e.amount : 0,
    'Nama Barang': safeCellText(e.itemName),
    Qty: e.giftType === 'barang' ? e.itemQty : '',
    Satuan: safeCellText(e.itemUnit),
    'Perkiraan Nilai Barang (Rp)': e.giftType === 'barang' ? e.estimatedValue : 0,
    Catatan: safeCellText(e.notes),
    'Status Pengembalian': e.isReturned ? 'Sudah Dikembalikan' : 'Belum Dikembalikan',
    'Tanggal Balekake': e.isReturned ? e.returnedAt || '' : '',
    'Acara Pengembalian': e.isReturned ? safeCellText(e.returnEvent || '') : '',
    'Catatan Balekake': safeCellText(e.returnNotes || ''),
    Petugas: safeCellText(e.recordedByUsername),
    Sumber: e.source === 'import_excel' ? 'Import Excel' : 'Input Langsung',
  }));
}

export function exportBuwuhanToExcel(
  entries: BuwuhanEntry[],
  sideLabels: EventSideLabels,
  fileLabel = 'buku-buwuhan',
): void {
  const rows = buildExportRows(entries, sideLabels);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 10 },
    { wch: 16 },
    { wch: 22 },
    { wch: 8 },
    { wch: 10 },
    { wch: 22 },
    { wch: 24 },
    { wch: 20 },
    { wch: 16 },
    { wch: 22 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Buku Buwuhan');
  const dateStamp = getLocalDateKey();
  const safeName = fileLabel.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 40) || 'buku-buwuhan';
  XLSX.writeFile(workbook, `${safeName}-${dateStamp}.xlsx`);
}

export function exportBuwuhanToCsv(
  entries: BuwuhanEntry[],
  sideLabels: EventSideLabels,
  fileLabel = 'buku-buwuhan',
): void {
  const rows = buildExportRows(entries, sideLabels);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateStamp = getLocalDateKey();
  const safeName = fileLabel.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 40) || 'buku-buwuhan';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}-${dateStamp}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
