import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import { getDisplayEventDate, loadAllBuwuhanEntries } from '../lib/buwuhanService';
import { DEFAULT_SIDE_LABELS, formatDateIndo, formatRupiah } from '../lib/formatters';
import type { BuwuhanEntry } from '../types/buwuhan';

export function DashboardPage() {
  const { eventId, eventConfig, isSuperAdmin } = useAuth();
  const activeDateKey = getDisplayEventDate(eventConfig);
  const sideLabels = eventConfig?.sideLabels ?? DEFAULT_SIDE_LABELS;

  const [entries, setEntries] = useState<BuwuhanEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    let active = true;
    const fetchAll = async () => {
      setLoading(true);
      setErrorText('');
      try {
        const rows = await loadAllBuwuhanEntries(eventId);
        if (active) setEntries(rows);
      } catch (err) {
        if (active) setErrorText(extractFriendlyFirestoreError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchAll();
    return () => {
      active = false;
    };
  }, [eventId]);

  const stats = useMemo(() => {
    let totalCash = 0;
    let todayCash = 0;
    let anakCash = 0;
    let ortuCash = 0;
    let anakCount = 0;
    let ortuCount = 0;
    let goodsCount = 0;
    let estimatedGoodsTotal = 0;
    const categoryTotals = new Map<string, { label: string; count: number; cash: number }>();

    for (const entry of entries) {
      if (entry.side === 'pihak_anak') {
        anakCount += 1;
        if (entry.giftType === 'uang') anakCash += entry.amount;
      } else {
        ortuCount += 1;
        if (entry.giftType === 'uang') ortuCash += entry.amount;
      }

      if (entry.giftType === 'uang') {
        totalCash += entry.amount;
        if (entry.entryDateKey === activeDateKey) todayCash += entry.amount;
      } else {
        goodsCount += 1;
        estimatedGoodsTotal += entry.estimatedValue || 0;
      }

      const key = entry.categoryName || 'Tanpa sub-label';
      const prev = categoryTotals.get(key) ?? { label: key, count: 0, cash: 0 };
      prev.count += 1;
      if (entry.giftType === 'uang') prev.cash += entry.amount;
      categoryTotals.set(key, prev);
    }

    const topCategories = Array.from(categoryTotals.values())
      .sort((a, b) => b.cash - a.cash || b.count - a.count)
      .slice(0, 6);

    return {
      totalCount: entries.length,
      totalCash,
      todayCash,
      anakCash,
      ortuCash,
      anakCount,
      ortuCount,
      goodsCount,
      estimatedGoodsTotal,
      topCategories,
    };
  }, [entries, activeDateKey]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-14">
      <AppHeader />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-900">
                Buku Buwuhan Aktif
              </span>
              {eventConfig?.isDemoEvent && (
                <span className="text-[10px] font-mono font-semibold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded leading-none">
                  [DEMO]
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              {eventConfig?.name || 'Ringkasan Buku Buwuhan'}
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              {eventConfig?.coupleNames ? `${eventConfig.coupleNames} · ` : ''}
              {formatDateIndo(activeDateKey)}
              {isSuperAdmin ? ' · Mode Developer' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/input"
              className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 bg-emerald-900 hover:bg-emerald-950 text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0"
            >
              Input Buwuhan
            </Link>
            <Link
              to="/data-buwuhan"
              className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 bg-white hover:bg-stone-50 border border-stone-300 text-stone-800 text-sm font-medium rounded-lg whitespace-nowrap shrink-0"
            >
              Rekap & Export
            </Link>
            <Link
              to="/balekake"
              className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0"
            >
              Cari &amp; Balekake
            </Link>
          </div>
        </div>

        {errorText && (
          <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900">
            {errorText}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-sm text-stone-500">
            Memuat ringkasan...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <div className="text-xs font-medium text-stone-500">Total Uang Masuk</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-emerald-900 mt-1.5">
                  {formatRupiah(stats.totalCash)}
                </div>
                <div className="text-xs text-stone-500 mt-1 tabular-nums">
                  Hari ini: {formatRupiah(stats.todayCash)}
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <div className="text-xs font-medium text-stone-500 truncate">{sideLabels.pihak_anak}</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1.5">
                  {formatRupiah(stats.anakCash)}
                </div>
                <div className="text-xs text-stone-500 mt-1 tabular-nums">
                  {stats.anakCount} tamu tercatat
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <div className="text-xs font-medium text-stone-500 truncate">{sideLabels.pihak_orang_tua}</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1.5">
                  {formatRupiah(stats.ortuCash)}
                </div>
                <div className="text-xs text-stone-500 mt-1 tabular-nums">
                  {stats.ortuCount} tamu tercatat
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl p-5">
                <div className="text-xs font-medium text-stone-500">Barang Masuk</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1.5">
                  {stats.goodsCount} item
                </div>
                <div className="text-xs text-stone-500 mt-1 tabular-nums">
                  {stats.estimatedGoodsTotal > 0
                    ? `Est. ${formatRupiah(stats.estimatedGoodsTotal)}`
                    : `${stats.totalCount} total catatan`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Ringkasan per Sub-label</h2>
                </div>
                {stats.topCategories.length === 0 ? (
                  <div className="p-6 text-center text-sm text-stone-500">
                    Belum ada catatan buwuhan masuk.
                  </div>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {stats.topCategories.map((cat) => (
                      <li key={cat.label} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-stone-900 truncate">{cat.label}</div>
                          <div className="text-xs text-stone-500 tabular-nums">{cat.count} catatan</div>
                        </div>
                        <div className="text-sm font-mono font-semibold tabular-nums text-stone-900 shrink-0">
                          {formatRupiah(cat.cash)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-2.5">
                <h2 className="text-base font-semibold text-stone-900 mb-3">Menu Cepat Admin</h2>
                <Link
                  to="/balekake"
                  className="block px-4 py-3 border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 rounded-lg text-sm font-semibold text-emerald-950"
                >
                  Cari &amp; Balekake (Mode Pengembalian)
                </Link>
                <Link
                  to="/tamu-import"
                  className="block px-4 py-3 border border-stone-200 hover:bg-stone-50 rounded-lg text-sm font-medium text-stone-900"
                >
                  Import Excel / CSV & Daftar Tamu
                </Link>
                <Link
                  to="/pengaturan"
                  className="block px-4 py-3 border border-stone-200 hover:bg-stone-50 rounded-lg text-sm font-medium text-stone-900"
                >
                  Kelola Member Buku &amp; Pengaturan
                </Link>
                {isSuperAdmin && (
                  <Link
                    to="/pilih-acara"
                    className="block px-4 py-3 border border-stone-200 hover:bg-stone-50 rounded-lg text-sm font-medium text-stone-900"
                  >
                    Kelola Semua Buku Buwuhan (Developer)
                  </Link>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
