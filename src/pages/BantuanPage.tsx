import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';

type AudienceFilter = 'all' | 'petugas' | 'admin';

interface FaqItem {
  id: string;
  categoryId: string;
  question: string;
  answer: string;
  audience: 'all' | 'petugas' | 'admin';
  isTip?: boolean;
}

interface FaqCategory {
  id: string;
  title: string;
}

const QUICK_RULES = [
  {
    title: 'Salah ketik nominal atau salah pilih pihak?',
    body: 'Jangan panik. Catat di kolom keterangan, lalu minta Admin memperbaikinya.',
    icon: ShieldCheck,
  },
  {
    title: 'Bingung nama KTP vs panggilan?',
    body: 'Tulis nama yang paling dikenal di form, lalu isi panggilan kampung di kolom Alias / Sapaan.',
    icon: Sparkles,
  },
  {
    title: 'Sinyal gedung lemot?',
    body: 'Tunggu sampai muncul tanda tersimpan; jangan tekan tombol simpan berkali-kali agar tidak double.',
    icon: Wifi,
  },
];

const FAQ_CATEGORIES: FaqCategory[] = [
  { id: 'login-akun', title: '1. Login & Akun' },
  { id: 'input-hari-h', title: '2. Input Hari H' },
  { id: 'cari-balekake', title: '3. Cari & Balekake' },
  { id: 'excel-laporan', title: '4. Excel & Laporan' },
  { id: 'gangguan-keamanan', title: '5. Gangguan & Keamanan Data' },
];

const FAQ_ITEMS: FaqItem[] = [
  // 1. Login & Akun
  {
    id: 'login-1',
    categoryId: 'login-akun',
    audience: 'all',
    question: 'Apa bedanya akun Admin dan Petugas?',
    answer:
      'Admin bisa lihat rekap, edit/hapus, import/export, dan atur panitia; Petugas fokus input dan lihat daftar hari ini saja.',
  },
  {
    id: 'login-2',
    categoryId: 'login-akun',
    audience: 'all',
    question: 'Kenapa saya tidak bisa masuk saat mengetik username?',
    answer:
      'Pastikan tanpa spasi, huruf kecil sesuai akun, dan status aktif.',
  },
  {
    id: 'login-3',
    categoryId: 'login-akun',
    audience: 'admin',
    question: 'Setelah acara selesai, apakah akun petugas bisa dimatikan?',
    answer:
      'Bisa, lewat menu pengaturan agar akses tertutup tanpa menghapus data.',
  },
  {
    id: 'login-4',
    categoryId: 'login-akun',
    audience: 'all',
    isTip: true,
    question: 'Bagaimana jika petugas lupa password saat hari H?',
    answer:
      'Hubungi Admin / Pemilik Buku untuk mengecek username yang benar atau membuat akun petugas pengganti dari menu Pengaturan → Member Buku. Semua data yang sudah diinput sebelumnya tetap aman.',
  },

  // 2. Input Hari H
  {
    id: 'input-1',
    categoryId: 'input-hari-h',
    audience: 'all',
    question: 'Bagaimana cara mencatat Amplop / Uang?',
    answer:
      'Pilih Uang (Amplop), ketik angka saja (titik ribuan otomatis).',
  },
  {
    id: 'input-2',
    categoryId: 'input-hari-h',
    audience: 'all',
    question: 'Bagaimana cara mencatat Barang?',
    answer:
      'Pilih Barang, isi Nama Barang, Jumlah, dan Satuan.',
  },
  {
    id: 'input-3',
    categoryId: 'input-hari-h',
    audience: 'all',
    question: 'Apa maksud Pihak Anak dan Pihak Orang Tua?',
    answer:
      'Pihak Anak untuk tamu jalur mempelai; Pihak Orang Tua untuk relasi/tetangga/kenalan orang tua.',
  },
  {
    id: 'input-4',
    categoryId: 'input-hari-h',
    audience: 'all',
    question: 'Untuk apa kolom Alias / Sapaan?',
    answer:
      'Menyimpan panggilan kampung (misal: Pak To, Bu De Marni) agar mudah dicari bertahun-tahun kemudian.',
  },
  {
    id: 'input-5',
    categoryId: 'input-hari-h',
    audience: 'all',
    question: 'Apa bedanya Sekalian dan Sendiri?',
    answer:
      'Sekalian = berpasangan/suami-istri/keluarga; Sendiri = bujang/sendirian.',
  },
  {
    id: 'input-6',
    categoryId: 'input-hari-h',
    audience: 'all',
    isTip: true,
    question: 'Bagaimana jika ada amplop tanpa nama atau titipan beberapa orang sekaligus?',
    answer:
      'Untuk tanpa nama, tulis "Hamba Allah" atau ciri amplop (misal: "Amplop biru meja barat"). Untuk titipan bersama, tulis nama pengirim di kolom Nama dan daftar nama lain di kolom Catatan agar tidak ada yang terlewat saat balekake.',
  },
  {
    id: 'input-7',
    categoryId: 'input-hari-h',
    audience: 'all',
    isTip: true,
    question: 'Apakah kolom Perkiraan Nilai untuk barang wajib diisi?',
    answer:
      'Tidak wajib. Isi perkiraan nilainya bila perlu sebagai patokan di kemudian hari saat ingin mengembalikan barang atau nilai yang setara.',
  },
  {
    id: 'input-8',
    categoryId: 'input-hari-h',
    audience: 'admin',
    isTip: true,
    question: 'Apa gunanya memilih Sub-label sejak hari H?',
    answer:
      'Memudahkan rekap per kelompok tamu (misal Tetangga/RT-RW, Kantor, atau Alumni) tanpa perlu memilah ulang data setelah acara selesai.',
  },

  // 3. Cari & Balekake
  {
    id: 'balekake-1',
    categoryId: 'cari-balekake',
    audience: 'admin',
    question: 'Bagaimana cara mengecek buwuhan tamu dari 1–5 tahun lalu?',
    answer:
      'Buka Cari & Balekake, ketik Nama, Alias/Sapaan, atau Alamat.',
  },
  {
    id: 'balekake-2',
    categoryId: 'cari-balekake',
    audience: 'admin',
    question: 'Apa arti Belum Balekake dan Sudah Balekake?',
    answer:
      'Belum Balekake = belum dikembalikan; Sudah Balekake = sudah dibalas (isi tanggal & catatan singkat).',
  },
  {
    id: 'balekake-3',
    categoryId: 'cari-balekake',
    audience: 'admin',
    question: 'Kalau dulu tamu datang Sekalian, apakah wajib diingat saat mengembalikan?',
    answer:
      'Sangat disarankan agar pantes-pantesnya balasan sesuai.',
  },
  {
    id: 'balekake-4',
    categoryId: 'cari-balekake',
    audience: 'admin',
    isTip: true,
    question: 'Bagaimana jika tidak sengaja menandai Sudah Balekake pada tamu yang salah?',
    answer:
      'Buka kartu tamu tersebut di Cari & Balekake (atau di halaman Data), tekan tombol Ubah, lalu pilih Batalkan Status agar kembali menjadi Belum Balekake.',
  },
  {
    id: 'balekake-5',
    categoryId: 'cari-balekake',
    audience: 'admin',
    isTip: true,
    question: 'Sebaiknya apa yang ditulis di Catatan Pengembalian?',
    answer:
      'Tulis acara dan nominal/barang yang dibalaskan, misalnya: "Sudah balekake saat mantu anaknya, Rp 150.000", agar tercatat rapi sebagai arsip keluarga.',
  },

  // 4. Excel & Laporan
  {
    id: 'excel-1',
    categoryId: 'excel-laporan',
    audience: 'admin',
    question: 'Bagaimana cara memasukkan daftar tamu lama dari Excel?',
    answer:
      'Unduh Template Excel dulu, isi data, lalu cek pratinjau sebelum disimpan.',
  },
  {
    id: 'excel-2',
    categoryId: 'excel-laporan',
    audience: 'admin',
    question: 'Bagaimana cara mencetak atau mengarsipkan buku buwuhan?',
    answer:
      'Atur filter di rekap lalu klik Download Excel / CSV.',
  },
  {
    id: 'excel-3',
    categoryId: 'excel-laporan',
    audience: 'admin',
    isTip: true,
    question: 'Bagaimana kalau salah mengunggah file Excel ke database?',
    answer:
      'Buka menu Import, cek bagian Riwayat Batch Import, lalu klik Rollback pada batch tersebut untuk menghapus seluruh baris dari file yang keliru secara otomatis.',
  },
  {
    id: 'excel-4',
    categoryId: 'excel-laporan',
    audience: 'admin',
    isTip: true,
    question: 'Kapan waktu terbaik mengunduh arsip cadangan (backup)?',
    answer:
      'Setelah seluruh data hari H selesai diperiksa, unduh file Excel (.xlsx) dari menu Data dan simpan salinannya di Google Drive atau penyimpanan pribadi sebagai cadangan jangka panjang.',
  },

  // 5. Gangguan & Keamanan Data
  {
    id: 'aman-1',
    categoryId: 'gangguan-keamanan',
    audience: 'all',
    question: 'Bagaimana kalau salah input dan sudah tersimpan?',
    answer:
      'Petugas lapor ke Admin untuk diedit/dihapus (riwayat tercatat).',
  },
  {
    id: 'aman-2',
    categoryId: 'gangguan-keamanan',
    audience: 'all',
    question: 'Apakah data aman kalau HP petugas hilang atau rusak?',
    answer:
      'Aman, data tersimpan di cloud dan bisa dibuka lagi dari perangkat lain.',
  },
  {
    id: 'aman-3',
    categoryId: 'gangguan-keamanan',
    audience: 'all',
    question: 'Siapa yang harus dihubungi jika error?',
    answer:
      'Admin / Pemilik Buku untuk data/akun, atau Pendamping Teknis / Developer melalui tombol bantuan di bawah halaman.',
  },
  {
    id: 'aman-4',
    categoryId: 'gangguan-keamanan',
    audience: 'all',
    isTip: true,
    question: 'Apa arti status Online, Menyimpan…, Offline, dan Gagal simpan di header?',
    answer:
      'Online = terhubung ke server. Menyimpan… = proses sedang berjalan, tunggu sebentar dan jangan tekan simpan lagi. Offline = sinyal terputus. Gagal simpan = coba lagi saat sinyal stabil atau hubungi Admin.',
  },
  {
    id: 'aman-5',
    categoryId: 'gangguan-keamanan',
    audience: 'admin',
    isTip: true,
    question: 'Bagaimana cara mengecek siapa yang mengubah atau menghapus data?',
    answer:
      'Buka Pengaturan → Log Aktivitas. Setiap edit, hapus, perubahan status balekake, import, dan rollback tercatat otomatis lengkap dengan nama pengguna dan waktunya.',
  },
];

function getWhatsappLink(): string | null {
  const digits = String(import.meta.env.VITE_SUPPORT_WHATSAPP || '').replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const text = encodeURIComponent(
    'Halo, saya membutuhkan bantuan teknis terkait aplikasi BuwuhanKu.',
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export function BantuanPage() {
  const { member, role, eventConfig } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>(
    member && role === 'petugas' ? 'petugas' : 'all',
  );
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(['login-1', 'input-1']));

  const whatsappUrl = getWhatsappLink();

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const keyword = searchQuery.trim().toLowerCase();

  const groupedCategories = useMemo(() => {
    return FAQ_CATEGORIES.map((category) => {
      const items = FAQ_ITEMS.filter((item) => {
        if (item.categoryId !== category.id) return false;
        if (audienceFilter === 'petugas' && item.audience === 'admin') return false;
        if (audienceFilter === 'admin' && item.audience === 'petugas') return false;
        if (keyword) {
          const hitQuestion = item.question.toLowerCase().includes(keyword);
          const hitAnswer = item.answer.toLowerCase().includes(keyword);
          const hitCategory = category.title.toLowerCase().includes(keyword);
          if (!hitQuestion && !hitAnswer && !hitCategory) return false;
        }
        return true;
      });
      return { ...category, items };
    }).filter((cat) => cat.items.length > 0);
  }, [audienceFilter, keyword]);

  const totalMatches = useMemo(
    () => groupedCategories.reduce((sum, cat) => sum + cat.items.length, 0),
    [groupedCategories],
  );

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-16">
      {member ? (
        <AppHeader />
      ) : (
        <header className="sticky top-0 z-30 bg-[#4A0E17] border-b border-amber-400/20 text-white">
          <div className="max-w-4xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
            <Link to="/login" className="inline-flex items-center gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="Logo BuwuhanKu"
                referrerPolicy="no-referrer"
                width={32}
                height={32}
                className="w-8 h-8 rounded-lg object-cover shrink-0 ring-1 ring-amber-400/30"
              />
              <div className="leading-tight min-w-0">
                <div className="text-sm font-bold text-amber-400 tracking-tight truncate">
                  BuwuhanKu
                </div>
                <div className="text-[11px] text-amber-100/80 truncate">
                  Buku Buwuhan Digital
                </div>
              </div>
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-semibold text-amber-50 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Kembali ke Login</span>
            </Link>
          </div>
        </header>
      )}

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {/* Judul */}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
            Panduan Cepat &amp; Q&amp;A
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {eventConfig?.name ? `${eventConfig.name} · ` : ''}
            Jawaban singkat untuk panitia hari H dan Admin acara.
          </p>
        </div>

        {/* Aturan Main 30 Detik */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-stone-900">Aturan Main 30 Detik</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {QUICK_RULES.map((rule) => {
              const Icon = rule.icon;
              return (
                <div
                  key={rule.title}
                  className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-1.5"
                >
                  <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                    <Icon className="w-4 h-4 shrink-0 text-emerald-800" />
                    <span>{rule.title}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-emerald-950/85 leading-relaxed">
                    {rule.body}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Pencarian & Filter Peran */}
        <section className="space-y-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pertanyaan (mis. alias, balekake, salah input, excel)..."
              className="w-full min-h-[48px] pl-10 pr-10 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-xl text-sm sm:text-base text-stone-900 placeholder:text-stone-400"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian panduan"
                onClick={() => setSearchQuery('')}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center absolute right-1 text-stone-400 hover:text-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200/70 rounded-lg w-full sm:w-auto">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'petugas', label: 'Petugas' },
                  { key: 'admin', label: 'Admin' },
                ] as const
              ).map((tab) => {
                const active = audienceFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAudienceFilter(tab.key)}
                    className={`min-h-[38px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-emerald-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs text-stone-500 tabular-nums">
              {totalMatches} pertanyaan ditampilkan
            </span>
          </div>
        </section>

        {/* Daftar Q&A per Kategori */}
        {groupedCategories.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm text-stone-600">
              Tidak ditemukan panduan yang cocok dengan &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setAudienceFilter('all');
              }}
              className="min-h-[38px] px-4 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer"
            >
              Reset Pencarian
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedCategories.map((category) => (
              <section
                key={category.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden"
              >
                <div className="px-4 sm:px-5 py-3.5 bg-stone-50 border-b border-stone-200">
                  <h2 className="text-sm sm:text-base font-semibold text-stone-900">
                    {category.title}
                  </h2>
                </div>

                <ul className="divide-y divide-stone-100">
                  {category.items.map((item) => {
                    const isOpen = Boolean(keyword) || openIds.has(item.id);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleItem(item.id)}
                          className="w-full px-4 sm:px-5 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-stone-50/80 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="text-sm font-semibold text-stone-900 leading-snug">
                              {item.question}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.audience === 'admin' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 leading-none">
                                  Khusus Admin
                                </span>
                              )}
                              {item.isTip && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-900 leading-none">
                                  Tips Lapangan
                                </span>
                              )}
                            </div>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 text-stone-400 mt-0.5 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="px-4 sm:px-5 pb-4 pt-0.5 text-sm text-stone-700 leading-relaxed">
                            {item.answer}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        {/* Kontak Bantuan di Bawah Halaman */}
        <section className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm sm:text-base font-semibold text-stone-900">
              Butuh Bantuan Lebih Lanjut?
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 mt-1 leading-relaxed">
              Untuk koreksi data atau akun Member Buku, hubungi <strong>Admin / Pemilik Buku</strong>.
              Untuk kendala teknis aplikasi, hubungi <strong>Pendamping Teknis / Developer</strong>.
            </p>
          </div>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full md:w-auto min-h-[44px] px-4 py-2.5 bg-emerald-900 hover:bg-emerald-950 text-white text-sm font-semibold rounded-lg transition-colors md:shrink-0 md:whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Hubungi Pendamping Teknis via WhatsApp</span>
            </a>
          ) : (
            <div className="w-full md:w-auto md:max-w-xs text-xs text-stone-600 bg-stone-50 border border-stone-200 rounded-lg px-4 py-3 leading-relaxed md:shrink-0">
              Untuk bantuan lebih lanjut, silakan hubungi <strong>Admin / Pemilik Buku</strong> Anda.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
