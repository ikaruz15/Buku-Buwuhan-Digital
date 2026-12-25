import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import { loadAllBuwuhanEntries, updateBuwuhanReturnStatus } from '../lib/buwuhanService';
import {
  DEFAULT_SIDE_LABELS,
  RETURN_EVENT_PRESETS,
  formatDateShortIndo,
  formatRupiah,
  getLocalDateKey,
} from '../lib/formatters';
import type { BuwuhanEntry } from '../types/buwuhan';

type BalekakeFilter = 'all' | 'pending' | 'returned';

export function BalekakePage() {
  const { eventId, eventConfig, member } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const sideLabels = eventConfig?.sideLabels ?? DEFAULT_SIDE_LABELS;
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [entries, setEntries] = useState<BuwuhanEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BalekakeFilter>('all');

  // Modal Tandai Sudah Balekake
  const [selectedEntry, setSelectedEntry] = useState<BuwuhanEntry | null>(null);
  const [returnDate, setReturnDate] = useState(getLocalDateKey());
  const [returnEvent, setReturnEvent] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchAll = async () => {
      setLoading(true);
      setFeedback(null);
      try {
        const rows = await loadAllBuwuhanEntries(eventId);
        if (active) setEntries(rows);
      } catch (err) {
        if (active) {
          setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchAll();
    return () => {
      active = false;
    };
  }, [eventId]);

  const counts = useMemo(() => {
    let returned = 0;
    for (const row of entries) {
      if (row.isReturned) returned += 1;
    }
    return {
      all: entries.length,
      pending: entries.length - returned,
      returned,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return entries.filter((row) => {
      if (statusFilter === 'pending' && row.isReturned) return false;
      if (statusFilter === 'returned' && !row.isReturned) return false;
      if (keyword) {
        const hitName = (row.donorNameLower || row.donorName.toLowerCase()).includes(keyword);
        const hitAlias = (row.donorAliasLower || row.donorAlias?.toLowerCase() || '').includes(keyword);
        const hitAddress = row.donorAddress.toLowerCase().includes(keyword);
        if (!hitName && !hitAlias && !hitAddress) return false;
      }
      return true;
    });
  }, [entries, searchQuery, statusFilter]);

  const openReturnModal = (entry: BuwuhanEntry) => {
    setSelectedEntry(entry);
    setReturnDate(entry.isReturned && entry.returnedAt ? entry.returnedAt : getLocalDateKey());
    setReturnEvent(entry.returnEvent || '');
    setReturnNotes(entry.returnNotes || '');
    setFeedback(null);
  };

  const handleSaveStatus = async (isReturned: boolean) => {
    if (!selectedEntry || !member) return;
    const normalizedDate = isReturned ? returnDate || getLocalDateKey() : '';
    const normalizedEvent = isReturned ? returnEvent.trim() : '';
    const normalizedNotes = isReturned ? returnNotes.trim() : '';

    setSaving(true);
    markSaving();
    try {
      await updateBuwuhanReturnStatus(
        eventId,
        selectedEntry,
        {
          isReturned,
          returnedAt: normalizedDate,
          returnEvent: normalizedEvent,
          returnNotes: normalizedNotes,
        },
        member,
      );
      markSaved();
      setEntries((prev) =>
        prev.map((row) =>
          row.id === selectedEntry.id
            ? {
                ...row,
                isReturned,
                returnedAt: normalizedDate,
                returnEvent: normalizedEvent,
                returnNotes: normalizedNotes,
              }
            : row,
        ),
      );
      setFeedback({
        type: 'success',
        text: isReturned
          ? `${selectedEntry.donorName} ditandai Sudah Balekake (${formatDateShortIndo(normalizedDate)}${normalizedEvent ? ` — ${normalizedEvent}` : ''}).`
          : `Status ${selectedEntry.donorName} diubah kembali menjadi Belum Balekake.`,
      });
      setSelectedEntry(null);
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-16">
      <AppHeader />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-5">
        {/* Judul & Konteks Singkat */}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
            Cari &amp; Balekake
          </h1>
          <p className="text-sm text-stone-600 mt-1 tabular-nums">
            {eventConfig?.name || 'Buku Buwuhan'}
            {' · '}
            <span className="text-amber-800 font-medium">{counts.pending} belum balekake</span>
            {' · '}
            <span className="text-emerald-800 font-medium">{counts.returned} sudah</span>
          </p>
        </div>

        {/* Kolom Pencarian Besar & Toggle Filter Cepat */}
        <section className="space-y-3">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-stone-400 absolute left-4 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lengkap, alias/sapaan, atau alamat..."
              autoComplete="off"
              className="w-full min-h-[56px] pl-12 pr-12 py-3 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-xl text-base sm:text-lg text-stone-900 placeholder:text-stone-400"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setSearchQuery('');
                  searchRef.current?.focus();
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1.5 text-stone-400 hover:text-stone-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-200/70 rounded-xl">
            {(
              [
                { key: 'all', label: 'Semua', count: counts.all },
                { key: 'pending', label: 'Belum Balekake', count: counts.pending },
                { key: 'returned', label: 'Sudah Balekake', count: counts.returned },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(item.key)}
                  className={`min-h-[44px] px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer leading-tight ${
                    active
                      ? 'bg-white text-emerald-900 border border-stone-200'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <span className="block sm:inline">{item.label}</span>
                  <span className="sm:ml-1.5 font-mono text-[11px] font-medium tabular-nums text-stone-500">
                    ({item.count})
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-800" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Hasil Kartu Ringkas */}
        {loading ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
            Memuat catatan buwuhan...
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-stone-700">
              {searchQuery.trim()
                ? `Tidak ditemukan tamu yang cocok dengan "${searchQuery.trim()}".`
                : 'Tidak ada catatan pada filter ini.'}
            </p>
            {(searchQuery.trim() || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="min-h-[40px] px-4 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredEntries.map((entry) => (
              <article
                key={entry.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 flex flex-col gap-3.5 ${
                  entry.isReturned ? 'border-emerald-200' : 'border-stone-200'
                }`}
              >
                {/* Identitas Tamu */}
                <div>
                  <div className="text-base font-bold text-stone-900 leading-snug">
                    {entry.donorName}
                    {entry.donorAlias && (
                      <span className="ml-1.5 text-sm font-medium text-stone-500">
                        ({entry.donorAlias})
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm text-stone-600 mt-0.5">
                    {entry.donorAddress || 'Alamat belum dicatat'}
                  </div>

                  {/* Badge Sekalian/Sendiri, Pihak & Status Balekake */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {entry.attendanceStatus && (
                      <span className="inline-flex items-center px-2 py-1 rounded-md border border-stone-200 bg-stone-50 text-xs font-medium text-stone-700 leading-none">
                        {entry.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2 py-1 rounded-md border text-xs font-medium leading-none ${
                        entry.side === 'pihak_anak'
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      {sideLabels[entry.side] || (entry.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua')}
                    </span>
                    {entry.isReturned && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-900 leading-none">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Sudah Balekake</span>
                      </span>
                    )}
                  </div>

                  {/* Info ringkas pengembalian tepat di bawah nama/badge */}
                  {entry.isReturned && (
                    <div className="mt-2.5 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-950 leading-snug">
                      <div className="font-medium">
                        Dikembalikan:{' '}
                        {[
                          entry.returnedAt ? formatDateShortIndo(entry.returnedAt) : '',
                          entry.returnEvent?.trim() || '',
                        ]
                          .filter(Boolean)
                          .join(' — ') || 'Tercatat'}
                      </div>
                      {entry.returnNotes && (
                        <div className="text-emerald-900/80 mt-0.5">{entry.returnNotes}</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Nominal Uang / Rincian Barang */}
                <div className="bg-stone-50 border border-stone-200/80 rounded-lg px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-stone-500">
                      {entry.giftType === 'uang' ? 'Buwuhan Uang' : 'Buwuhan Barang'}
                    </span>
                    <span className="text-xs font-mono text-stone-400 tabular-nums">
                      {entry.entryDateKey}
                    </span>
                  </div>

                  {entry.giftType === 'uang' ? (
                    <div className="text-xl font-bold font-mono tabular-nums text-emerald-900 mt-0.5">
                      {formatRupiah(entry.amount)}
                    </div>
                  ) : (
                    <div className="mt-0.5">
                      <div className="text-base font-bold text-stone-900">{entry.itemName}</div>
                      <div className="text-xs font-mono tabular-nums text-stone-600 mt-0.5">
                        {entry.itemQty} {entry.itemUnit}
                        {entry.estimatedValue > 0 ? ` · est. ${formatRupiah(entry.estimatedValue)}` : ''}
                      </div>
                    </div>
                  )}

                  {entry.notes && (
                    <div className="text-xs text-stone-500 mt-1.5 leading-snug">
                      Catatan: {entry.notes}
                    </div>
                  )}
                </div>

                {/* Tombol Aksi */}
                <div className="mt-auto">
                  {entry.isReturned ? (
                    <button
                      type="button"
                      onClick={() => openReturnModal(entry)}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      <span>Ubah Catatan Balekake</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openReturnModal(entry)}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 hover:bg-emerald-950 active:bg-emerald-950 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Tandai Sudah Balekake</span>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Modal Isi Tanggal & Catatan Balekake */}
      {selectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border border-stone-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200">
              <h2 className="text-base font-semibold text-stone-900">
                {selectedEntry.isReturned ? 'Ubah Catatan Balekake' : 'Tandai Sudah Balekake'}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Tutup modal balekake"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveStatus(true);
              }}
              className="p-5 space-y-4"
            >
              <div className="bg-stone-50 border border-stone-200 rounded-lg px-3.5 py-2.5">
                <div className="text-sm font-semibold text-stone-900">
                  {selectedEntry.donorName}
                  {selectedEntry.donorAlias && (
                    <span className="ml-1.5 text-xs font-normal text-stone-500">
                      ({selectedEntry.donorAlias})
                    </span>
                  )}
                </div>
                <div className="text-xs text-stone-600 mt-0.5 font-mono tabular-nums">
                  {selectedEntry.giftType === 'uang'
                    ? formatRupiah(selectedEntry.amount)
                    : `${selectedEntry.itemName} (${selectedEntry.itemQty} ${selectedEntry.itemUnit})`}
                </div>
              </div>

              <div>
                <label htmlFor="balekakeDate" className="block text-sm font-medium text-stone-800 mb-1">
                  Tanggal Balekake
                </label>
                <input
                  id="balekakeDate"
                  type="date"
                  required
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="balekakeEvent" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Acara Pengembalian <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {RETURN_EVENT_PRESETS.map((preset) => {
                    const active = returnEvent.trim().toLowerCase() === preset.toLowerCase();
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setReturnEvent(preset)}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-900 border-emerald-900 text-white'
                            : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="balekakeEvent"
                  type="text"
                  value={returnEvent}
                  onChange={(e) => setReturnEvent(e.target.value)}
                  maxLength={120}
                  placeholder='mis. Mantu anak pertamanya'
                  className="w-full min-h-[44px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="balekakeNotes" className="block text-sm font-medium text-stone-800 mb-1">
                  Catatan Tambahan <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <textarea
                  id="balekakeNotes"
                  rows={2}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  maxLength={240}
                  placeholder="mis. Nominal/barang balasan Rp 150.000"
                  className="w-full px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm resize-none"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-stone-100">
                {selectedEntry.isReturned ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveStatus(false)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-50 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Batalkan Status</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedEntry(null)}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[46px] px-5 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Sudah Balekake'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
