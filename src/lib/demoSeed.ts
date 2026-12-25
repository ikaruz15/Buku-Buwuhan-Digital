import type { AttendanceStatus, GiftType, GuestSide } from '../types/buwuhan';

export interface DemoGuestSeed {
  fullName: string;
  alias: string;
  address: string;
  attendanceStatus: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  hasGivenGift: boolean;
}

export interface DemoBuwuhanSeed {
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
  returnNotes: string;
}

export const DEMO_EVENT_NAME = '[DEMO] Resepsi Raka & Citra';
export const DEMO_COUPLE_NAMES = 'Raka & Citra';
export const DEMO_LOCATION = 'Pendopo Graha Asri (Simulasi)';

export const DEMO_GUESTS: DemoGuestSeed[] = [
  { fullName: 'Bpk. H. Darmawan', alias: 'Pak Dar', address: 'Jl. Melati No. 12', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', hasGivenGift: true },
  { fullName: 'Ibu Sri Wahyuni', alias: 'Bu De Sri', address: 'RT 03 / RW 02', attendanceStatus: 'sendiri', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', hasGivenGift: true },
  { fullName: 'Drs. Hendro Kusuma', alias: 'Pak Hendro', address: 'Dinas Pendidikan', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'instansi-ortu', categoryName: 'Rekan / Instansi Orang Tua', hasGivenGift: false },
  { fullName: 'Keluarga Besar H. Slamet', alias: 'Mbah Slamet', address: 'Surabaya Barat', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'keluarga-besar-ortu', categoryName: 'Keluarga Besar Orang Tua', hasGivenGift: false },
  { fullName: 'Bpk. Bambang Sutrisno', alias: 'Pak To', address: 'Komplek Griya Indah', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', hasGivenGift: false },
  { fullName: 'Nadia Putri Lestari', alias: 'Nadia', address: 'PT Nusantara Digital', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', hasGivenGift: true },
  { fullName: 'Fajar Nugroho', alias: 'Mas Fajar', address: 'Divisi Produk', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', hasGivenGift: true },
  { fullName: 'Aulia Rahman', alias: 'Lia', address: 'Alumni Angkatan 2018', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'teman-sekolah-kuliah', categoryName: 'Teman Sekolah / Kuliah', hasGivenGift: false },
  { fullName: 'Tania Kartika', alias: 'Mba Tania', address: 'Jakarta Selatan', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'keluarga-mempelai', categoryName: 'Keluarga Mempelai', hasGivenGift: false },
  { fullName: 'Rizky Pratama', alias: 'Kiki', address: 'Bandung', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'teman-sekolah-kuliah', categoryName: 'Teman Sekolah / Kuliah', hasGivenGift: false },
];

export const DEMO_BUWUHAN_ENTRIES: DemoBuwuhanSeed[] = [
  // Pihak Anak - Uang
  { donorName: 'Nadia Putri Lestari', donorAlias: 'Nadia', donorAddress: 'PT Nusantara Digital', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', giftType: 'uang', amount: 300000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Fajar Nugroho', donorAlias: 'Mas Fajar', donorAddress: 'Divisi Produk', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', giftType: 'uang', amount: 250000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: true, returnedAt: '2026-08-17', returnNotes: 'Sudah dikembalikan saat resepsi Fajar, Rp 250.000' },
  { donorName: 'Dimas Arya Wibowo', donorAlias: 'Mas Dimas', donorAddress: 'Kantor Cabang Timur', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', giftType: 'uang', amount: 500000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: 'Titipan tim desain', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Dewi Anggraini', donorAlias: 'Dewi', donorAddress: 'Alumni SMA 2', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'teman-sekolah-kuliah', categoryName: 'Teman Sekolah / Kuliah', giftType: 'uang', amount: 150000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: true, returnedAt: '2026-10-05', returnNotes: 'Sudah dikembalikan saat pernikahan Dewi, Rp 150.000' },
  { donorName: 'Kevin Saputra', donorAlias: 'Kevin', donorAddress: 'Komunitas Lari', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'teman-sekolah-kuliah', categoryName: 'Teman Sekolah / Kuliah', giftType: 'uang', amount: 200000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Mba Rika & Suami', donorAlias: 'Mba Rika', donorAddress: 'Yogyakarta', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'keluarga-mempelai', categoryName: 'Keluarga Mempelai', giftType: 'uang', amount: 1000000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Siti Aisyah', donorAlias: 'Bu Aisyah', donorAddress: 'Tim Keuangan', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', giftType: 'uang', amount: 200000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },

  // Pihak Orang Tua - Uang
  { donorName: 'Bpk. H. Darmawan', donorAlias: 'Pak Dar', donorAddress: 'Jl. Melati No. 12', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'uang', amount: 500000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: true, returnedAt: '2026-09-12', returnNotes: 'Sudah dikembalikan saat mantu anaknya, Rp 500.000' },
  { donorName: 'Ibu Sri Wahyuni', donorAlias: 'Bu De Sri', donorAddress: 'RT 03 / RW 02', attendanceStatus: 'sendiri', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'uang', amount: 150000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Bpk. Ir. Sugiyanto', donorAlias: 'Pak Gi', donorAddress: 'Dinas PU', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'instansi-ortu', categoryName: 'Rekan / Instansi Orang Tua', giftType: 'uang', amount: 400000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Ibu Hj. Fatimah', donorAlias: 'Bu Hj. Imah', donorAddress: 'Pengajian Al-Ikhlas', attendanceStatus: 'sendiri', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'uang', amount: 100000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: true, returnedAt: '2026-11-01', returnNotes: 'Sudah dikembalikan saat syukuran cucu, Rp 100.000' },
  { donorName: 'Bpk. Suryono', donorAlias: 'Pak De Yono', donorAddress: 'Keluarga Semarang', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'keluarga-besar-ortu', categoryName: 'Keluarga Besar Orang Tua', giftType: 'uang', amount: 750000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Ibu Endah Purnama', donorAlias: 'Bu Marni', donorAddress: 'RT 02 / RW 02', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'uang', amount: 100000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Bpk. Widodo', donorAlias: 'Pak Dodo', donorAddress: 'Koperasi Sejahtera', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'instansi-ortu', categoryName: 'Rekan / Instansi Orang Tua', giftType: 'uang', amount: 300000, itemName: '', itemQty: 0, itemUnit: '', estimatedValue: 0, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },

  // Campuran Barang (Pihak Anak & Orang Tua)
  { donorName: 'Grup Kuliah Teknik 18', donorAlias: 'Anak Teknik 18', donorAddress: 'Alumni Kampus', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'teman-sekolah-kuliah', categoryName: 'Teman Sekolah / Kuliah', giftType: 'barang', amount: 0, itemName: 'Rice Cooker Digital', itemQty: 1, itemUnit: 'Box', estimatedValue: 450000, notes: 'Patungan angkatan', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Maya & Reza', donorAlias: 'Maya', donorAddress: 'Jakarta Pusat', attendanceStatus: 'sekalian', side: 'pihak_anak', categoryId: 'keluarga-mempelai', categoryName: 'Keluarga Mempelai', giftType: 'barang', amount: 0, itemName: 'Bed Cover King Size', itemQty: 1, itemUnit: 'Set', estimatedValue: 650000, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Ibu Ratna Sari', donorAlias: 'Bu Ratna', donorAddress: 'RT 04 / RW 02', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'barang', amount: 0, itemName: 'Beras Premium 10 Kg', itemQty: 2, itemUnit: 'Karung', estimatedValue: 300000, notes: '', isReturned: true, returnedAt: '2026-11-20', returnNotes: 'Sudah dikembalikan beras 2 karung saat khitanan' },
  { donorName: 'Bpk. Agus Santoso', donorAlias: 'Pak Agus', donorAddress: 'Perumahan Asri', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'tetangga-rt-rw', categoryName: 'Tetangga / RT-RW', giftType: 'barang', amount: 0, itemName: 'Gula Pasir Kemasan', itemQty: 1, itemUnit: 'Dus', estimatedValue: 220000, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'Seksi Konsumsi Kantor', donorAlias: 'Tim Konsumsi', donorAddress: 'PT Maju Bersama', attendanceStatus: 'sendiri', side: 'pihak_anak', categoryId: 'rekan-kerja-anak', categoryName: 'Rekan Kerja / Kantor', giftType: 'barang', amount: 0, itemName: 'Set Gelas Kaca', itemQty: 2, itemUnit: 'Box', estimatedValue: 280000, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
  { donorName: 'H. Muchtar & Keluarga', donorAlias: 'Pak Haji Tar', donorAddress: 'Kel. Suka Maju', attendanceStatus: 'sekalian', side: 'pihak_orang_tua', categoryId: 'keluarga-besar-ortu', categoryName: 'Keluarga Besar Orang Tua', giftType: 'barang', amount: 0, itemName: 'Minyak Goreng 2L', itemQty: 1, itemUnit: 'Paket', estimatedValue: 240000, notes: '', isReturned: false, returnedAt: '', returnNotes: '' },
];
