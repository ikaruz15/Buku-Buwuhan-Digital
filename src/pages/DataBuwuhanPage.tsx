import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import {
  deleteBuwuhanEntry,
  loadAllBuwuhanEntries,
  loadEventCategories,
  updateBuwuhanEntry,
  updateBuwuhanReturnStatus,
} from '../lib/buwuhanService';
import { exportBuwuhanToCsv, exportBuwuhanToExcel } from '../lib/excelHelpers';
import {
  DEFAULT_ITEM_UNITS,
  DEFAULT_SIDE_LABELS,
  RETURN_EVENT_PRESETS,
  formatDateShortIndo,
  formatRupiah,
  formatRupiahInput,
  getLocalDateKey,
  parseRupiahDigits,
} from '../lib/formatters';
import type {
  AttendanceStatus,
  BuwuhanEntry,
  GiftType,
  GuestCategory,
  GuestSide,
} from '../types/buwuhan';

type ReturnFilter = 'all' | 'pending' | 'returned';

export function DataBuwuhanPage() {
  const { eventId, eventConfig, member, role } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const isAdmin = role === 'admin';
  const sideLabels = eventConfig?.sideLabels ?? DEFAULT_SIDE_LABELS;
  const itemUnits = eventConfig?.itemUnits?.length ? eventConfig.itemUnits : DEFAULT_ITEM_UNITS;

  const [entries, setEntries] = useState<BuwuhanEntry[]>([]);
  const [categories, setCategories] = useState<GuestCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filter & Pencarian
  const [searchQuery, setSearchQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | GuestSide>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | GiftType>('all');
  const [returnFilter, setReturnFilter] = useState<ReturnFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Konfirmasi hapus inline
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // State modal Edit
  const [editingEntry, setEditingEntry] = useState<BuwuhanEntry | null>(null);
  const [editDonorName, setEditDonorName] = useState('');
  const [editDonorAlias, setEditDonorAlias] = useState('');
  const [editDonorAddress, setEditDonorAddress] = useState('');
  const [editAttendanceStatus, setEditAttendanceStatus] = useState<AttendanceStatus>('sekalian');
  const [editSide, setEditSide] = useState<GuestSide>('pihak_anak');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editGiftType, setEditGiftType] = useState<GiftType>('uang');
  const [editAmountDisplay, setEditAmountDisplay] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editItemQty, setEditItemQty] = useState('1');
  const [editItemUnit, setEditItemUnit] = useState(itemUnits[0] || 'Pcs');
  const [editEstimatedDisplay, setEditEstimatedDisplay] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDateKey, setEditDateKey] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // State modal Tandai Sudah Balekake
  const [returningEntry, setReturningEntry] = useState<BuwuhanEntry | null>(null);
  const [returnDate, setReturnDate] = useState(getLocalDateKey());
  const [returnEvent, setReturnEvent] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [savingReturn, setSavingReturn] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rows, cats] = await Promise.all([
        loadAllBuwuhanEntries(eventId),
        loadEventCategories(eventId, true),
      ]);
      setEntries(rows);
      setCategories(cats);
    } catch (err) {
      setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const filteredEntries = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return entries.filter((row) => {
      if (keyword) {
        const hitName = (row.donorNameLower || row.donorName.toLowerCase()).includes(keyword);
        const hitAlias = (row.donorAliasLower || row.donorAlias?.toLowerCase() || '').includes(keyword);
        const hitAddress = row.donorAddress.toLowerCase().includes(keyword);
        const hitItem = row.itemName.toLowerCase().includes(keyword);
        if (!hitName && !hitAlias && !hitAddress && !hitItem) return false;
      }
      if (sideFilter !== 'all' && row.side !== sideFilter) return false;
      if (categoryFilter !== 'all') {
        if (categoryFilter === '__empty__') {
          if (row.categoryName) return false;
        } else if (row.categoryId !== categoryFilter && row.categoryName !== categoryFilter) {
          return false;
        }
      }
      if (typeFilter !== 'all' && row.giftType !== typeFilter) return false;
      if (returnFilter === 'returned' && !row.isReturned) return false;
      if (returnFilter === 'pending' && row.isReturned) return false;
      if (dateFrom && row.entryDateKey < dateFrom) return false;
      if (dateTo && row.entryDateKey > dateTo) return false;
      return true;
    });
  }, [entries, searchQuery, sideFilter, categoryFilter, typeFilter, returnFilter, dateFrom, dateTo]);

  const summary = useMemo(() => {
    let totalCash = 0;
    let anakCash = 0;
    let ortuCash = 0;
    let goodsCount = 0;
    let returnedCount = 0;
    let pendingCount = 0;
    for (const r of filteredEntries) {
      if (r.giftType === 'uang') {
        totalCash += r.amount;
        if (r.side === 'pihak_anak') anakCash += r.amount;
        else ortuCash += r.amount;
      } else {
        goodsCount += 1;
      }
      if (r.isReturned) returnedCount += 1;
      else pendingCount += 1;
    }
    return {
      totalCash,
      anakCash,
      ortuCash,
      goodsCount,
      returnedCount,
      pendingCount,
      totalRows: filteredEntries.length,
    };
  }, [filteredEntries]);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    sideFilter !== 'all' ||
    categoryFilter !== 'all' ||
    typeFilter !== 'all' ||
    returnFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setSearchQuery('');
    setSideFilter('all');
    setCategoryFilter('all');
    setTypeFilter('all');
    setReturnFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const openEditModal = (entry: BuwuhanEntry) => {
    setEditingEntry(entry);
    setEditDonorName(entry.donorName);
    setEditDonorAlias(entry.donorAlias || '');
    setEditDonorAddress(entry.donorAddress);
    setEditAttendanceStatus(entry.attendanceStatus || 'sekalian');
    setEditSide(entry.side);
    setEditCategoryId(entry.categoryId || '');
    setEditGiftType(entry.giftType);
    setEditAmountDisplay(entry.amount > 0 ? formatRupiahInput(String(entry.amount)) : '');
    setEditItemName(entry.itemName);
    setEditItemQty(entry.itemQty > 0 ? String(entry.itemQty) : '1');
    setEditItemUnit(entry.itemUnit || itemUnits[0] || 'Pcs');
    setEditEstimatedDisplay(entry.estimatedValue > 0 ? formatRupiahInput(String(entry.estimatedValue)) : '');
    setEditNotes(entry.notes);
    setEditDateKey(entry.entryDateKey);
    setFeedback(null);
  };

  const openReturnModal = (entry: BuwuhanEntry) => {
    setReturningEntry(entry);
    setReturnDate(entry.isReturned && entry.returnedAt ? entry.returnedAt : getLocalDateKey());
    setReturnEvent(entry.returnEvent || '');
    setReturnNotes(entry.returnNotes || '');
    setFeedback(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !member) return;

    const chosenCat = categories.find((c) => c.id === editCategoryId);
    const numericAmount = parseRupiahDigits(editAmountDisplay);
    const numericQty = Number.parseFloat(editItemQty);
    const numericEstimate = parseRupiahDigits(editEstimatedDisplay);

    setSavingEdit(true);
    markSaving();
    try {
      await updateBuwuhanEntry(
        eventId,
        editingEntry,
        {
          donorName: editDonorName.trim(),
          donorAlias: editDonorAlias.trim(),
          donorAddress: editDonorAddress.trim(),
          attendanceStatus: editAttendanceStatus,
          side: editSide,
          categoryId: chosenCat?.id ?? '',
          categoryName: chosenCat?.name ?? '',
          giftType: editGiftType,
          amount: editGiftType === 'uang' ? numericAmount : 0,
          itemName: editGiftType === 'barang' ? editItemName.trim() : '',
          itemQty: editGiftType === 'barang' ? numericQty : 0,
          itemUnit: editGiftType === 'barang' ? editItemUnit.trim() : '',
          estimatedValue: editGiftType === 'barang' ? numericEstimate : 0,
          notes: editNotes.trim(),
          entryDateKey: editDateKey,
        },
        member,
      );

      markSaved();
      setEntries((prev) =>
        prev.map((row) =>
          row.id === editingEntry.id
            ? {
                ...row,
                donorName: editDonorName.trim(),
                donorNameLower: editDonorName.trim().toLowerCase(),
                donorAlias: editDonorAlias.trim(),
                donorAliasLower: editDonorAlias.trim().toLowerCase(),
                donorAddress: editDonorAddress.trim(),
                attendanceStatus: editAttendanceStatus,
                side: editSide,
                categoryId: chosenCat?.id ?? '',
                categoryName: chosenCat?.name ?? '',
                giftType: editGiftType,
                amount: editGiftType === 'uang' ? numericAmount : 0,
                itemName: editGiftType === 'barang' ? editItemName.trim() : '',
                itemQty: editGiftType === 'barang' ? numericQty : 0,
                itemUnit: editGiftType === 'barang' ? editItemUnit.trim() : '',
                estimatedValue: editGiftType === 'barang' ? numericEstimate : 0,
                notes: editNotes.trim(),
                entryDateKey: editDateKey,
              }
            : row,
        ),
      );
      setEditingEntry(null);
      setFeedback({ type: 'success', text: `Perubahan catatan ${editDonorName.trim()} tersimpan dan tercatat di log.` });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveReturnStatus = async (isReturned: boolean) => {
    if (!returningEntry || !member || !isAdmin) return;
    const normalizedDate = isReturned ? returnDate || getLocalDateKey() : '';
    const normalizedEvent = isReturned ? returnEvent.trim() : '';
    const normalizedNotes = isReturned ? returnNotes.trim() : '';

    setSavingReturn(true);
    markSaving();
    try {
      await updateBuwuhanReturnStatus(
        eventId,
        returningEntry,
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
          row.id === returningEntry.id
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
          ? `Buwuhan dari ${returningEntry.donorName} ditandai Sudah Balekake (${formatDateShortIndo(normalizedDate)}${normalizedEvent ? ` — ${normalizedEvent}` : ''}).`
          : `Status pengembalian ${returningEntry.donorName} dikembalikan menjadi Belum Dikembalikan.`,
      });
      setReturningEntry(null);
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setSavingReturn(false);
    }
  };

  const handleConfirmDelete = async (entry: BuwuhanEntry) => {
    if (!member) return;
    try {
      await deleteBuwuhanEntry(eventId, entry, member);
      setEntries((prev) => prev.filter((row) => row.id !== entry.id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: `Catatan ${entry.donorName} dihapus dan tercatat di log aktivitas.` });
    } catch (err) {
      setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
    }
  };

  const handleExportExcel = () => {
    exportBuwuhanToExcel(filteredEntries, sideLabels, eventConfig?.coupleNames || 'buku-buwuhan');
    setFeedback({ type: 'success', text: `${filteredEntries.length} baris berhasil diekspor ke Excel (.xlsx).` });
  };

  const handleExportCsv = () => {
    exportBuwuhanToCsv(filteredEntries, sideLabels, eventConfig?.coupleNames || 'buku-buwuhan');
    setFeedback({ type: 'success', text: `${filteredEntries.length} baris berhasil diekspor ke CSV.` });
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-14">
      <AppHeader />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Header & Export */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">Data Buku Buwuhan</h1>
            <p className="text-sm text-stone-600 mt-0.5">
              {eventConfig?.name || 'Acara'} · Riwayat lengkap, pencarian nama/alias/alamat, buku pengembalian, dan export laporan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white hover:bg-stone-50 disabled:bg-stone-100 border border-stone-300 text-stone-800 text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 px-4 py-3 rounded-lg text-sm border ${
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

        {/* Filter Bar */}
        <section className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative flex items-center">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, alias/sapaan, alamat, barang..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={sideFilter}
                onChange={(e) => setSideFilter(e.target.value as 'all' | GuestSide)}
                aria-label="Filter pihak"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
              >
                <option value="all">Semua Pihak</option>
                <option value="pihak_anak">{sideLabels.pihak_anak}</option>
                <option value="pihak_orang_tua">{sideLabels.pihak_orang_tua}</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter sub-label"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
              >
                <option value="all">Semua Sub-label</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
                <option value="__empty__">Tanpa Sub-label</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | GiftType)}
                aria-label="Filter jenis buwuhan"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
              >
                <option value="all">Semua Jenis</option>
                <option value="uang">Uang (Amplop)</option>
                <option value="barang">Barang</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={returnFilter}
                onChange={(e) => setReturnFilter(e.target.value as ReturnFilter)}
                aria-label="Filter status pengembalian"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
              >
                <option value="all">Semua Pengembalian</option>
                <option value="pending">Belum Dikembalikan</option>
                <option value="returned">Sudah Dikembalikan</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-stone-600">
              <span className="shrink-0">Dari</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="min-h-[40px] px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs text-stone-900"
              />
              <span className="shrink-0">s.d.</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="min-h-[40px] px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs text-stone-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
              <span className="text-xs text-stone-600 tabular-nums">
                Menampilkan <strong className="text-stone-900">{summary.totalRows}</strong> dari {entries.length} data
                {' · '}
                <span className="text-amber-800 font-medium">{summary.pendingCount} belum kembali</span>
                {' · '}
                <span className="text-emerald-800 font-medium">{summary.returnedCount} sudah kembali</span>
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[36px] px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 border border-stone-200 rounded-lg cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Ringkasan Angka Terfilter */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="text-xs text-stone-500">Total Uang</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-900 mt-1">
              {formatRupiah(summary.totalCash)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="text-xs text-stone-500 truncate">{sideLabels.pihak_anak}</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {formatRupiah(summary.anakCash)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="text-xs text-stone-500 truncate">{sideLabels.pihak_orang_tua}</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {formatRupiah(summary.ortuCash)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="text-xs text-stone-500">Barang Masuk</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {summary.goodsCount} item
            </div>
          </div>
        </section>

        {/* Tabel Desktop & Daftar Mobile */}
        <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Memuat seluruh data buwuhan...</div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500">
              Tidak ada data buwuhan yang cocok dengan filter.
            </div>
          ) : (
            <>
              {/* Tabel untuk Tablet / Desktop */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Nama, Alias & Alamat</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Uang / Barang</th>
                      <th className="py-3 px-4">Pengembalian</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-stone-50/70 align-top">
                        <td className="py-3 px-4 font-mono text-xs text-stone-600 whitespace-nowrap tabular-nums">
                          <div>{entry.entryDateKey}</div>
                          <div className="font-sans text-[11px] text-stone-400 mt-0.5">
                            {entry.recordedByUsername}
                            {entry.source === 'import_excel' ? ' · Excel' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-stone-900">{entry.donorName}</span>
                            {entry.donorAlias && (
                              <span className="text-xs text-stone-500">({entry.donorAlias})</span>
                            )}
                            {entry.attendanceStatus && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-stone-200 bg-stone-50 text-[11px] font-medium text-stone-700 leading-none">
                                {entry.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}
                              </span>
                            )}
                          </div>
                          {(entry.donorAddress || entry.notes) && (
                            <div className="text-xs text-stone-500 mt-0.5 max-w-xs truncate">
                              {[entry.donorAddress, entry.notes].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-stone-600 whitespace-nowrap">
                          <div className="font-medium text-stone-800">
                            {entry.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua'}
                          </div>
                          {entry.categoryName && (
                            <div className="text-stone-500 mt-0.5">{entry.categoryName}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {entry.giftType === 'uang' ? (
                            <span className="font-mono font-semibold tabular-nums text-emerald-900">
                              {formatRupiah(entry.amount)}
                            </span>
                          ) : (
                            <div>
                              <div className="font-medium text-stone-900">{entry.itemName}</div>
                              <div className="text-xs font-mono tabular-nums text-stone-500">
                                {entry.itemQty} {entry.itemUnit}
                                {entry.estimatedValue > 0 ? ` · est. ${formatRupiah(entry.estimatedValue)}` : ''}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium leading-none whitespace-nowrap ${
                                entry.isReturned
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              {entry.isReturned ? 'Sudah Kembali' : 'Belum Kembali'}
                            </span>
                          </div>
                          {entry.isReturned && (entry.returnedAt || entry.returnEvent || entry.returnNotes) && (
                            <div className="text-[11px] text-stone-600 mt-1 max-w-[220px] leading-snug">
                              <div>
                                {[
                                  entry.returnedAt ? formatDateShortIndo(entry.returnedAt) : '',
                                  entry.returnEvent?.trim() || '',
                                ]
                                  .filter(Boolean)
                                  .join(' — ')}
                              </div>
                              {entry.returnNotes && (
                                <div className="text-stone-500">{entry.returnNotes}</div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {confirmDeleteId === entry.id ? (
                            <div className="inline-flex items-center gap-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDelete(entry)}
                                className="px-2.5 py-1.5 bg-red-700 text-white font-medium rounded cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 text-stone-600 hover:text-stone-900 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openReturnModal(entry)}
                                  aria-label={
                                    entry.isReturned
                                      ? `Ubah status pengembalian ${entry.donorName}`
                                      : `Tandai sudah dikembalikan ${entry.donorName}`
                                  }
                                  title={entry.isReturned ? 'Ubah status pengembalian' : 'Tandai Sudah Dikembalikan'}
                                  className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                                    entry.isReturned
                                      ? 'border-stone-200 text-stone-600 hover:bg-stone-100'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{entry.isReturned ? 'Ubah' : 'Kembalikan'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(entry)}
                                aria-label={`Edit ${entry.donorName}`}
                                className="p-2 text-stone-500 hover:text-emerald-900 rounded cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                aria-label={`Hapus ${entry.donorName}`}
                                className="p-2 text-stone-500 hover:text-red-700 rounded cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Daftar Ringkas untuk HP */}
              <ul className="md:hidden divide-y divide-stone-100">
                {filteredEntries.map((entry) => (
                  <li key={entry.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-stone-900">
                          {entry.donorName}
                          {entry.donorAlias && (
                            <span className="ml-1.5 text-xs font-normal text-stone-500">
                              ({entry.donorAlias})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {entry.attendanceStatus && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-stone-200 bg-stone-50 text-[11px] font-medium text-stone-700 leading-none">
                              {entry.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] font-medium leading-none ${
                              entry.isReturned
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                            }`}
                          >
                            {entry.isReturned ? 'Sudah Kembali' : 'Belum Kembali'}
                          </span>
                        </div>
                        <div className="text-xs text-stone-500 mt-1">
                          {entry.entryDateKey} · {entry.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua'}
                          {entry.categoryName ? ` · ${entry.categoryName}` : ''}
                        </div>
                        {(entry.donorAddress || entry.notes) && (
                          <div className="text-xs text-stone-500 mt-0.5 truncate">
                            {[entry.donorAddress, entry.notes].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {entry.isReturned && (entry.returnedAt || entry.returnEvent || entry.returnNotes) && (
                          <div className="text-xs text-emerald-950 mt-1 bg-emerald-50/70 border border-emerald-100 rounded px-2 py-1 leading-snug">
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
                              <div className="text-emerald-900/80">{entry.returnNotes}</div>
                            )}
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
                            <div className="text-sm font-medium text-stone-900">{entry.itemName}</div>
                            <div className="text-xs font-mono tabular-nums text-stone-500">
                              {entry.itemQty} {entry.itemUnit}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-stone-400">
                        {entry.recordedByUsername}
                        {entry.source === 'import_excel' ? ' · Import Excel' : ''}
                      </span>

                      {confirmDeleteId === entry.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(entry)}
                            className="px-3 py-1.5 bg-red-700 text-white font-medium rounded cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-stone-600 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openReturnModal(entry)}
                              className="text-emerald-900 py-1 cursor-pointer"
                            >
                              {entry.isReturned ? 'Ubah Kembali' : 'Tandai Kembali'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(entry)}
                            className="text-stone-700 py-1 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="text-red-700 py-1 cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>

      {/* Modal Edit Data */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border border-stone-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200">
              <h2 className="text-base font-semibold text-stone-900">Edit Catatan Buwuhan</h2>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                aria-label="Tutup modal edit"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEditGiftType('uang')}
                  className={`min-h-[42px] text-sm font-semibold rounded-md cursor-pointer ${
                    editGiftType === 'uang' ? 'bg-white text-emerald-900 border border-stone-200' : 'text-stone-600'
                  }`}
                >
                  Uang
                </button>
                <button
                  type="button"
                  onClick={() => setEditGiftType('barang')}
                  className={`min-h-[42px] text-sm font-semibold rounded-md cursor-pointer ${
                    editGiftType === 'barang' ? 'bg-white text-emerald-900 border border-stone-200' : 'text-stone-600'
                  }`}
                >
                  Barang
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1">Nama Pemberi</label>
                <input
                  type="text"
                  value={editDonorName}
                  onChange={(e) => setEditDonorName(e.target.value)}
                  required
                  maxLength={100}
                  className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-base"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Alias / Sapaan</label>
                  <input
                    type="text"
                    value={editDonorAlias}
                    onChange={(e) => setEditDonorAlias(e.target.value)}
                    placeholder='mis. "Pak To"'
                    maxLength={80}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <span className="block text-sm font-medium text-stone-800 mb-1">Status Kehadiran</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setEditAttendanceStatus('sekalian')}
                      className={`min-h-[36px] text-xs font-semibold rounded-md cursor-pointer ${
                        editAttendanceStatus === 'sekalian'
                          ? 'bg-white text-emerald-900 border border-stone-200'
                          : 'text-stone-600'
                      }`}
                    >
                      Sekalian
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditAttendanceStatus('sendiri')}
                      className={`min-h-[36px] text-xs font-semibold rounded-md cursor-pointer ${
                        editAttendanceStatus === 'sendiri'
                          ? 'bg-white text-emerald-900 border border-stone-200'
                          : 'text-stone-600'
                      }`}
                    >
                      Sendiri
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Pihak</label>
                  <select
                    value={editSide}
                    onChange={(e) => setEditSide(e.target.value as GuestSide)}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    <option value="pihak_anak">{sideLabels.pihak_anak}</option>
                    <option value="pihak_orang_tua">{sideLabels.pihak_orang_tua}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Sub-label</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">Tanpa sub-label</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Alamat / Instansi</label>
                  <input
                    type="text"
                    value={editDonorAddress}
                    onChange={(e) => setEditDonorAddress(e.target.value)}
                    maxLength={160}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={editDateKey}
                    onChange={(e) => setEditDateKey(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {editGiftType === 'uang' ? (
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Nominal (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editAmountDisplay}
                    onChange={(e) => setEditAmountDisplay(formatRupiahInput(e.target.value))}
                    className="w-full min-h-[48px] px-3 py-2 border border-stone-300 rounded-lg text-lg font-mono font-semibold tabular-nums"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-stone-800 mb-1">Nama Barang</label>
                    <input
                      type="text"
                      value={editItemName}
                      onChange={(e) => setEditItemName(e.target.value)}
                      maxLength={120}
                      className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Qty</label>
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        value={editItemQty}
                        onChange={(e) => setEditItemQty(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Satuan</label>
                      <select
                        value={editItemUnit}
                        onChange={(e) => setEditItemUnit(e.target.value)}
                        className="w-full min-h-[44px] px-2 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                      >
                        {itemUnits.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Estimasi (Rp)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editEstimatedDisplay}
                        onChange={(e) => setEditEstimatedDisplay(formatRupiahInput(e.target.value))}
                        className="w-full min-h-[44px] px-2.5 py-2 border border-stone-300 rounded-lg text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1">Catatan</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  maxLength={240}
                  className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] px-5 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tandai Sudah Dikembalikan */}
      {returningEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border border-stone-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200">
              <h2 className="text-base font-semibold text-stone-900">
                {returningEntry.isReturned ? 'Ubah Catatan Balekake' : 'Tandai Sudah Balekake'}
              </h2>
              <button
                type="button"
                onClick={() => setReturningEntry(null)}
                aria-label="Tutup modal pengembalian"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveReturnStatus(true);
              }}
              className="p-5 space-y-4"
            >
              <div className="bg-stone-50 border border-stone-200 rounded-lg px-3.5 py-2.5 text-sm">
                <div className="font-semibold text-stone-900">
                  {returningEntry.donorName}
                  {returningEntry.donorAlias && (
                    <span className="ml-1.5 text-xs font-normal text-stone-500">
                      ({returningEntry.donorAlias})
                    </span>
                  )}
                </div>
                <div className="text-xs text-stone-600 mt-0.5 font-mono tabular-nums">
                  {returningEntry.giftType === 'uang'
                    ? formatRupiah(returningEntry.amount)
                    : `${returningEntry.itemName} (${returningEntry.itemQty} ${returningEntry.itemUnit})`}
                </div>
              </div>

              <div>
                <label htmlFor="returnDate" className="block text-sm font-medium text-stone-800 mb-1">
                  Tanggal Balekake
                </label>
                <input
                  id="returnDate"
                  type="date"
                  required
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="returnEvent" className="block text-sm font-medium text-stone-800 mb-1.5">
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
                  id="returnEvent"
                  type="text"
                  value={returnEvent}
                  onChange={(e) => setReturnEvent(e.target.value)}
                  maxLength={120}
                  placeholder="mis. Mantu anak pertamanya"
                  className="w-full min-h-[44px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="returnNotes" className="block text-sm font-medium text-stone-800 mb-1">
                  Catatan Tambahan <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <textarea
                  id="returnNotes"
                  rows={2}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  maxLength={240}
                  placeholder="mis. Nominal/barang balasan Rp 150.000"
                  className="w-full px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm resize-none"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-stone-100">
                {returningEntry.isReturned ? (
                  <button
                    type="button"
                    disabled={savingReturn}
                    onClick={() => void handleSaveReturnStatus(false)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-50 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Batalkan Status</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReturningEntry(null)}
                    className="min-h-[42px] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                )}

                <button
                  type="submit"
                  disabled={savingReturn}
                  className="min-h-[42px] px-5 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {savingReturn ? 'Menyimpan...' : 'Simpan Sudah Balekake'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
