import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { GuestAutocomplete } from '../components/GuestAutocomplete';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import {
  createBuwuhanEntry,
  deleteBuwuhanEntry,
  getDisplayEventDate,
  loadEventCategories,
  loadGuestsForAutocomplete,
  subscribeTodayBuwuhan,
} from '../lib/buwuhanService';
import {
  DEFAULT_ITEM_UNITS,
  DEFAULT_SIDE_LABELS,
  formatDateIndo,
  formatRupiah,
  formatRupiahInput,
  formatTimeShort,
  parseRupiahDigits,
} from '../lib/formatters';
import type {
  AttendanceStatus,
  BuwuhanEntry,
  GiftType,
  Guest,
  GuestCategory,
  GuestSide,
} from '../types/buwuhan';

const QUICK_AMOUNTS = [
  { label: '50rb', value: 50_000 },
  { label: '100rb', value: 100_000 },
  { label: '200rb', value: 200_000 },
  { label: '500rb', value: 500_000 },
  { label: '1jt', value: 1_000_000 },
];

type ListFilter = 'all' | 'uang' | 'barang';

export function InputPage() {
  const { eventId, eventConfig, member, role } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const activeDateKey = getDisplayEventDate(eventConfig);
  const sideLabels = eventConfig?.sideLabels ?? DEFAULT_SIDE_LABELS;
  const itemUnits = eventConfig?.itemUnits?.length ? eventConfig.itemUnits : DEFAULT_ITEM_UNITS;

  const donorInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Data pendukung & daftar hari ini
  const [categories, setCategories] = useState<GuestCategory[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [entries, setEntries] = useState<BuwuhanEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [listError, setListError] = useState('');
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // State formulir input cepat
  const [giftType, setGiftType] = useState<GiftType>('uang');
  const [donorName, setDonorName] = useState('');
  const [donorAlias, setDonorAlias] = useState('');
  const [selectedGuestId, setSelectedGuestId] = useState('');
  const [donorAddress, setDonorAddress] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('sekalian');
  const [side, setSide] = useState<GuestSide | ''>('');
  const [categoryId, setCategoryId] = useState('');

  // Field Uang
  const [amountDisplay, setAmountDisplay] = useState('');

  // Field Barang
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState(itemUnits[0] || 'Pcs');
  const [estimatedDisplay, setEstimatedDisplay] = useState('');

  // Catatan opsional
  const [notes, setNotes] = useState('');

  // Umpan balik
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!itemUnits.includes(itemUnit) && itemUnits.length > 0) {
      setItemUnit(itemUnits[0]);
    }
  }, [itemUnits, itemUnit]);

  useEffect(() => {
    let active = true;
    const loadSupportData = async () => {
      try {
        const [cats, guestList] = await Promise.all([
          loadEventCategories(eventId),
          loadGuestsForAutocomplete(eventId),
        ]);
        if (!active) return;
        setCategories(cats);
        setGuests(guestList);
      } catch {
        // Jangan halangi form input jika daftar tamu opsional kosong/gagal
      }
    };
    void loadSupportData();
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (!member) return;
    setLoadingEntries(true);
    setListError('');

    const unsubscribe = subscribeTodayBuwuhan(
      eventId,
      activeDateKey,
      (rows) => {
        setEntries(rows);
        setLoadingEntries(false);
      },
      (err) => {
        setListError(extractFriendlyFirestoreError(err));
        setLoadingEntries(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [eventId, activeDateKey, member]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const filteredCategories = useMemo(() => {
    if (!side) return categories;
    return categories.filter((c) => c.side === side || c.side === 'umum');
  }, [categories, side]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setFeedback({ type, text });
    if (type === 'success') {
      toastTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 3500);
    }
  };

  const handleSelectGuest = (guest: Guest) => {
    setSelectedGuestId(guest.id);
    setDonorName(guest.fullName);
    setDonorAlias(guest.alias || '');
    setDonorAddress(guest.address);
    setAttendanceStatus(guest.attendanceStatus || 'sekalian');
    setSide(guest.side);
    setCategoryId(guest.categoryId || '');
  };

  const handleSideChange = (nextSide: GuestSide) => {
    setSide(nextSide);
    const currentCat = categories.find((c) => c.id === categoryId);
    if (currentCat && currentCat.side !== 'umum' && currentCat.side !== nextSide) {
      setCategoryId('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setFeedback(null);

    if (!donorName.trim()) {
      showFeedback('error', 'Nama pemberi wajib diisi.');
      donorInputRef.current?.focus();
      return;
    }

    if (!side) {
      showFeedback('error', 'Pilih kategori tamu: Pihak Anak atau Pihak Orang Tua.');
      return;
    }

    const numericAmount = parseRupiahDigits(amountDisplay);
    const numericQty = Number.parseFloat(itemQty);
    const numericEstimate = parseRupiahDigits(estimatedDisplay);

    if (giftType === 'uang' && numericAmount <= 0) {
      showFeedback('error', 'Masukkan nominal uang lebih dari Rp 0.');
      return;
    }

    if (giftType === 'barang') {
      if (!itemName.trim()) {
        showFeedback('error', 'Nama barang wajib diisi.');
        return;
      }
      if (!Number.isFinite(numericQty) || numericQty <= 0) {
        showFeedback('error', 'Jumlah barang harus lebih dari 0.');
        return;
      }
      if (!itemUnit.trim()) {
        showFeedback('error', 'Satuan barang wajib dipilih.');
        return;
      }
    }

    const chosenCategory = categories.find((c) => c.id === categoryId);

    setSubmitting(true);
    markSaving();
    try {
      await createBuwuhanEntry(eventId, member, {
        guestId: selectedGuestId,
        donorName: donorName.trim(),
        donorAlias: donorAlias.trim(),
        donorAddress: donorAddress.trim(),
        attendanceStatus,
        side,
        categoryId: chosenCategory?.id ?? '',
        categoryName: chosenCategory?.name ?? '',
        giftType,
        amount: giftType === 'uang' ? numericAmount : 0,
        itemName: giftType === 'barang' ? itemName.trim() : '',
        itemQty: giftType === 'barang' ? numericQty : 0,
        itemUnit: giftType === 'barang' ? itemUnit.trim() : '',
        estimatedValue: giftType === 'barang' ? numericEstimate : 0,
        notes: notes.trim(),
        entryDateKey: activeDateKey,
      });

      markSaved();
      // Tandai status di daftar autocomplete lokal
      if (selectedGuestId) {
        setGuests((prev) =>
          prev.map((g) => (g.id === selectedGuestId ? { ...g, hasGivenGift: true } : g)),
        );
      }

      const savedName = donorName.trim();
      const savedDetail =
        giftType === 'uang'
          ? formatRupiah(numericAmount)
          : `${numericQty} ${itemUnit.trim()} ${itemName.trim()}`;

      // Reset cepat untuk input berikutnya (pertahankan pilihan pihak & sub-label meja)
      setDonorName('');
      setDonorAlias('');
      setSelectedGuestId('');
      setDonorAddress('');
      setAmountDisplay('');
      setItemName('');
      setItemQty('1');
      setEstimatedDisplay('');
      setNotes('');

      showFeedback('success', `Tersimpan: ${savedName} (${savedDetail})`);
      window.setTimeout(() => donorInputRef.current?.focus(), 60);
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      showFeedback('error', friendly);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (entry: BuwuhanEntry) => {
    if (!member || role !== 'admin') return;
    try {
      await deleteBuwuhanEntry(eventId, entry, member);
      setConfirmDeleteId(null);
      showFeedback('success', `Catatan ${entry.donorName} dihapus.`);
    } catch (err) {
      showFeedback('error', extractFriendlyFirestoreError(err));
    }
  };

  const visibleEntries = useMemo(() => {
    if (listFilter === 'all') return entries;
    return entries.filter((entry) => entry.giftType === listFilter);
  }, [entries, listFilter]);

  const todaySummary = useMemo(() => {
    let totalCash = 0;
    let totalItems = 0;
    for (const row of entries) {
      if (row.giftType === 'uang') totalCash += row.amount;
      else totalItems += 1;
    }
    return {
      totalCount: entries.length,
      totalCash,
      totalItems,
    };
  }, [entries]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-12">
      <AppHeader />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        {/* Ringkasan konteks Buku Buwuhan aktif dalam teks bersih */}
        <div className="mb-5">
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
            {eventConfig?.name || 'Input Buwuhan'}
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
            {eventConfig?.coupleNames ? `${eventConfig.coupleNames} · ` : ''}
            {formatDateIndo(activeDateKey)}
            {member ? ` · Member: ${member.username}` : ''}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri: Formulir Input Cepat */}
          <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`mb-4 flex items-start gap-2.5 px-3.5 py-3 rounded-lg text-sm border ${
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
                <span className="font-medium leading-snug">{feedback.text}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
              {/* Toggle Uang vs Barang */}
              <div>
                <span className="block text-xs font-medium text-stone-600 mb-2">Jenis Buwuhan</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setGiftType('uang')}
                    className={`min-h-[46px] px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      giftType === 'uang'
                        ? 'bg-white text-emerald-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Uang (Amplop)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGiftType('barang')}
                    className={`min-h-[46px] px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      giftType === 'barang'
                        ? 'bg-white text-emerald-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Barang
                  </button>
                </div>
              </div>

              {/* Autocomplete Nama Pemberi */}
              <div>
                <label htmlFor="donorName" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Nama Pemberi <span className="text-red-700">*</span>
                </label>
                <GuestAutocomplete
                  value={donorName}
                  guests={guests}
                  sideLabels={sideLabels}
                  onChange={setDonorName}
                  onSelectGuest={handleSelectGuest}
                  selectedGuestId={selectedGuestId}
                  onClearSelection={() => setSelectedGuestId('')}
                  inputRef={donorInputRef}
                />
                {selectedGuestId && (
                  <p className="text-xs text-emerald-900 mt-1">
                    Terhubung ke daftar undangan ·{' '}
                    <button
                      type="button"
                      onClick={() => setSelectedGuestId('')}
                      className="underline cursor-pointer"
                    >
                      Lepas tautan
                    </button>
                  </p>
                )}
              </div>

              {/* Alias / Sapaan & Status Kehadiran */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="donorAlias" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Alias / Sapaan <span className="font-normal text-stone-500">(opsional)</span>
                  </label>
                  <input
                    id="donorAlias"
                    type="text"
                    value={donorAlias}
                    onChange={(e) => setDonorAlias(e.target.value)}
                    placeholder='mis. "Pak To", "Bu De Marni"'
                    maxLength={80}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                </div>

                <div>
                  <span className="block text-sm font-medium text-stone-800 mb-1.5">
                    Status Kehadiran
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
                    <button
                      type="button"
                      aria-pressed={attendanceStatus === 'sekalian'}
                      onClick={() => setAttendanceStatus('sekalian')}
                      className={`min-h-[40px] px-2.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        attendanceStatus === 'sekalian'
                          ? 'bg-white text-emerald-900 border border-stone-200 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Sekalian
                    </button>
                    <button
                      type="button"
                      aria-pressed={attendanceStatus === 'sendiri'}
                      onClick={() => setAttendanceStatus('sendiri')}
                      className={`min-h-[40px] px-2.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        attendanceStatus === 'sendiri'
                          ? 'bg-white text-emerald-900 border border-stone-200 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Sendiri
                    </button>
                  </div>
                </div>
              </div>

              {/* Pilihan Wajib Pihak Anak vs Orang Tua */}
              <div>
                <span className="block text-sm font-medium text-stone-800 mb-1.5">
                  Kategori Tamu <span className="text-red-700">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={side === 'pihak_anak'}
                    onClick={() => handleSideChange('pihak_anak')}
                    className={`min-h-[50px] px-3.5 py-2.5 rounded-lg border text-sm font-medium text-left transition-colors cursor-pointer ${
                      side === 'pihak_anak'
                        ? 'bg-emerald-50 border-emerald-800 text-emerald-950 font-semibold'
                        : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {sideLabels.pihak_anak}
                  </button>
                  <button
                    type="button"
                    aria-pressed={side === 'pihak_orang_tua'}
                    onClick={() => handleSideChange('pihak_orang_tua')}
                    className={`min-h-[50px] px-3.5 py-2.5 rounded-lg border text-sm font-medium text-left transition-colors cursor-pointer ${
                      side === 'pihak_orang_tua'
                        ? 'bg-slate-100 border-slate-700 text-slate-900 font-semibold'
                        : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {sideLabels.pihak_orang_tua}
                  </button>
                </div>
              </div>

              {/* Sub-label & Alamat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="categoryId" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Sub-label Asal <span className="font-normal text-stone-500">(opsional)</span>
                  </label>
                  <select
                    id="categoryId"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full min-h-[48px] px-3 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900"
                  >
                    <option value="">-- Pilih sub-label --</option>
                    {filteredCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="donorAddress" className="block text-sm font-medium text-stone-800 mb-1.5">
                    Alamat / Instansi <span className="font-normal text-stone-500">(opsional)</span>
                  </label>
                  <input
                    id="donorAddress"
                    type="text"
                    value={donorAddress}
                    onChange={(e) => setDonorAddress(e.target.value)}
                    placeholder="mis. RT 03 / Kantor"
                    maxLength={160}
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                  />
                </div>
              </div>

              {/* Detail Nominal Uang atau Barang */}
              {giftType === 'uang' ? (
                <div className="space-y-2.5">
                  <label htmlFor="amount" className="block text-sm font-medium text-stone-800">
                    Nominal Amplop <span className="text-red-700">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-base font-semibold text-stone-500 pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="amount"
                      type="text"
                      inputMode="numeric"
                      value={amountDisplay}
                      onChange={(e) => setAmountDisplay(formatRupiahInput(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[56px] pl-11 pr-4 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-2xl font-semibold font-mono tabular-nums text-stone-900 placeholder:text-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {QUICK_AMOUNTS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setAmountDisplay(formatRupiahInput(String(preset.value)))}
                        className="min-h-[40px] px-2 py-1.5 bg-stone-100 hover:bg-stone-200 active:bg-stone-300 text-stone-800 text-xs sm:text-sm font-medium tabular-nums rounded-md transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="itemName" className="block text-sm font-medium text-stone-800 mb-1.5">
                      Nama Barang <span className="text-red-700">*</span>
                    </label>
                    <input
                      id="itemName"
                      type="text"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="mis. Rice Cooker, Beras, Set Gelas"
                      maxLength={120}
                      className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="itemQty" className="block text-sm font-medium text-stone-800 mb-1.5">
                        Jumlah (Qty) <span className="text-red-700">*</span>
                      </label>
                      <input
                        id="itemQty"
                        type="number"
                        inputMode="decimal"
                        min="0.1"
                        step="any"
                        value={itemQty}
                        onChange={(e) => setItemQty(e.target.value)}
                        className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base font-mono tabular-nums text-stone-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="itemUnit" className="block text-sm font-medium text-stone-800 mb-1.5">
                        Satuan <span className="text-red-700">*</span>
                      </label>
                      <select
                        id="itemUnit"
                        value={itemUnit}
                        onChange={(e) => setItemUnit(e.target.value)}
                        className="w-full min-h-[48px] px-3 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900"
                      >
                        {itemUnits.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="estimatedValue" className="block text-sm font-medium text-stone-800 mb-1.5">
                      Perkiraan Nilai <span className="font-normal text-stone-500">(opsional)</span>
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-sm font-semibold text-stone-500 pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="estimatedValue"
                        type="text"
                        inputMode="numeric"
                        value={estimatedDisplay}
                        onChange={(e) => setEstimatedDisplay(formatRupiahInput(e.target.value))}
                        placeholder="0"
                        className="w-full min-h-[48px] pl-11 pr-4 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base font-mono tabular-nums text-stone-900 placeholder:text-stone-300"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Catatan opsional */}
              <div>
                <label htmlFor="notes" className="block text-sm font-medium text-stone-800 mb-1.5">
                  Catatan <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <input
                  id="notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="mis. Titipan dari tetangga sebelah"
                  maxLength={240}
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400"
                />
              </div>

              {/* Primary CTA */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[52px] px-5 py-3 bg-emerald-900 hover:bg-emerald-950 active:bg-emerald-950 disabled:bg-stone-300 text-white text-base font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting ? 'Menyimpan...' : 'Simpan & Input Lagi'}
              </button>
            </form>
          </section>

          {/* Kolom Kanan: Daftar Input Hari Ini */}
          <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-stone-200 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-stone-900">Input Hari Ini</h2>
                <span className="text-xs font-medium text-stone-500 tabular-nums">
                  {todaySummary.totalCount} catatan
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-sm pt-1">
                <div>
                  <div className="text-xs text-stone-500">Total Uang</div>
                  <div className="font-mono font-semibold tabular-nums text-stone-900">
                    {formatRupiah(todaySummary.totalCash)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-stone-500">Barang Masuk</div>
                  <div className="font-mono font-semibold tabular-nums text-stone-900">
                    {todaySummary.totalItems} item
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-lg">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'uang', label: 'Uang' },
                    { key: 'barang', label: 'Barang' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setListFilter(tab.key)}
                    className={`min-h-[38px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      listFilter === tab.key
                        ? 'bg-white text-stone-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {listError ? (
              <div className="p-5 text-sm text-red-800 bg-red-50">{listError}</div>
            ) : loadingEntries ? (
              <div className="p-6 text-center text-sm text-stone-500">Memuat catatan hari ini...</div>
            ) : visibleEntries.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Belum ada catatan {listFilter === 'all' ? 'hari ini' : listFilter === 'uang' ? 'uang hari ini' : 'barang hari ini'}.
              </div>
            ) : (
              <ul className="divide-y divide-stone-100 max-h-[600px] overflow-y-auto">
                {visibleEntries.map((entry) => (
                  <li key={entry.id} className="px-4 sm:px-5 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-stone-900 truncate">
                          {entry.donorName}
                          {entry.donorAlias && (
                            <span className="ml-1.5 text-xs font-normal text-stone-500">
                              ({entry.donorAlias})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                          {entry.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua'}
                          {entry.attendanceStatus
                            ? ` · ${entry.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}`
                            : ''}
                          {entry.categoryName ? ` · ${entry.categoryName}` : ''}
                          {' · '}
                          {formatTimeShort(entry.createdAt?.toDate())}
                          {' · '}
                          {entry.recordedByUsername}
                        </div>
                        {(entry.donorAddress || entry.notes) && (
                          <div className="text-xs text-stone-500 mt-0.5 truncate">
                            {[entry.donorAddress, entry.notes].filter(Boolean).join(' — ')}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        {entry.giftType === 'uang' ? (
                          <div className="text-sm font-semibold font-mono tabular-nums text-emerald-900">
                            {formatRupiah(entry.amount)}
                          </div>
                        ) : (
                          <div>
                            <div className="text-sm font-semibold text-stone-900">
                              {entry.itemName}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-stone-600">
                              {entry.itemQty} {entry.itemUnit}
                            </div>
                          </div>
                        )}

                        {role === 'admin' && (
                          <div className="mt-1.5 flex justify-end">
                            {confirmDeleteId === entry.id ? (
                              <div className="inline-flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDelete(entry)}
                                  className="px-2 py-1 bg-red-700 text-white font-medium rounded cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-stone-600 hover:text-stone-900 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Hapus catatan ${entry.donorName}`}
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-red-700 py-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
