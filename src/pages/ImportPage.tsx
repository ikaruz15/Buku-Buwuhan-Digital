import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import {
  getDisplayEventDate,
  importBuwuhanBatch,
  importGuestsBatch,
  loadEventCategories,
  loadImportBatches,
  rollbackImportBatch,
} from '../lib/buwuhanService';
import {
  downloadBuwuhanTemplate,
  downloadGuestTemplate,
  parseUploadFile,
  validateBuwuhanRows,
  validateGuestRows,
  type ParsedBuwuhanRow,
  type ParsedGuestRow,
} from '../lib/excelHelpers';
import { formatRupiah, formatTimeShort } from '../lib/formatters';
import type { GuestCategory, ImportBatch, ImportTargetType } from '../types/buwuhan';

export function ImportPage() {
  const { eventId, eventConfig, member } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const activeDateKey = getDisplayEventDate(eventConfig);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [targetType, setTargetType] = useState<ImportTargetType>('guests');
  const [categories, setCategories] = useState<GuestCategory[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [selectedFileName, setSelectedFileName] = useState('');
  const [guestPreview, setGuestPreview] = useState<ParsedGuestRow[]>([]);
  const [buwuhanPreview, setBuwuhanPreview] = useState<ParsedBuwuhanRow[]>([]);
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [rollbackId, setRollbackId] = useState<string | null>(null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    setLoadingHistory(true);
    try {
      const [cats, history] = await Promise.all([
        loadEventCategories(eventId, true),
        loadImportBatches(eventId),
      ]);
      setCategories(cats);
      setBatches(history);
    } catch (err) {
      setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const clearPreview = () => {
    setSelectedFileName('');
    setGuestPreview([]);
    setBuwuhanPreview([]);
    setShowErrorsOnly(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTargetChange = (next: ImportTargetType) => {
    setTargetType(next);
    clearPreview();
    setFeedback(null);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setParsing(true);

    try {
      const rawRows = await parseUploadFile(file);
      if (rawRows.length === 0) {
        setFeedback({ type: 'error', text: 'File kosong atau tidak berisi baris data.' });
        clearPreview();
        return;
      }

      setSelectedFileName(file.name);
      if (targetType === 'guests') {
        setGuestPreview(validateGuestRows(rawRows, categories));
        setBuwuhanPreview([]);
      } else {
        setBuwuhanPreview(validateBuwuhanRows(rawRows, categories, activeDateKey));
        setGuestPreview([]);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.',
      });
      clearPreview();
    } finally {
      setParsing(false);
    }
  };

  const previewStats = useMemo(() => {
    const list = targetType === 'guests' ? guestPreview : buwuhanPreview;
    const valid = list.filter((r) => r.errors.length === 0).length;
    const invalid = list.length - valid;
    return { total: list.length, valid, invalid };
  }, [targetType, guestPreview, buwuhanPreview]);

  const handleCommitImport = async () => {
    if (!member) return;
    setFeedback(null);
    setImporting(true);
    markSaving();

    try {
      if (targetType === 'guests') {
        const validRows = guestPreview.filter((r) => r.errors.length === 0);
        if (validRows.length === 0) {
          markSaved();
          setFeedback({ type: 'error', text: 'Tidak ada baris valid untuk disimpan.' });
          return;
        }
        const batch = await importGuestsBatch(
          eventId,
          selectedFileName,
          validRows,
          guestPreview.length - validRows.length,
          member,
        );
        markSaved();
        setBatches((prev) => [batch, ...prev]);
        setFeedback({
          type: 'success',
          text: `${validRows.length} daftar tamu berhasil disimpan dari ${selectedFileName}.`,
        });
      } else {
        const validRows = buwuhanPreview.filter((r) => r.errors.length === 0);
        if (validRows.length === 0) {
          markSaved();
          setFeedback({ type: 'error', text: 'Tidak ada baris valid untuk disimpan.' });
          return;
        }
        const batch = await importBuwuhanBatch(
          eventId,
          selectedFileName,
          validRows,
          buwuhanPreview.length - validRows.length,
          member,
        );
        markSaved();
        setBatches((prev) => [batch, ...prev]);
        setFeedback({
          type: 'success',
          text: `${validRows.length} catatan buwuhan berhasil disimpan dari ${selectedFileName}.`,
        });
      }
      clearPreview();
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setImporting(false);
    }
  };

  const handleRollback = async (batch: ImportBatch) => {
    if (!member) return;
    setRollbackId(batch.id);
    setFeedback(null);
    try {
      const deletedCount = await rollbackImportBatch(eventId, batch, member);
      setBatches((prev) =>
        prev.map((b) => (b.id === batch.id ? { ...b, status: 'rolled_back' } : b)),
      );
      setConfirmRollbackId(null);
      setFeedback({
        type: 'success',
        text: `Batch "${batch.fileName}" berhasil di-rollback (${deletedCount} baris dihapus).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
    } finally {
      setRollbackId(null);
    }
  };

  const visibleGuests = showErrorsOnly
    ? guestPreview.filter((r) => r.errors.length > 0)
    : guestPreview;
  const visibleBuwuhan = showErrorsOnly
    ? buwuhanPreview.filter((r) => r.errors.length > 0)
    : buwuhanPreview;

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-14">
      <AppHeader />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900">Import Data Excel / CSV</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Masukkan daftar tamu undangan atau riwayat buwuhan lama dengan pratinjau validasi per baris.
          </p>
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

        {/* Panel Upload & Template */}
        <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleTargetChange('guests')}
                className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  targetType === 'guests'
                    ? 'bg-white text-emerald-900 border border-stone-200'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Daftar Tamu
              </button>
              <button
                type="button"
                onClick={() => handleTargetChange('buwuhan')}
                className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  targetType === 'buwuhan'
                    ? 'bg-white text-emerald-900 border border-stone-200'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Riwayat Buwuhan
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                targetType === 'guests' ? downloadGuestTemplate() : downloadBuwuhanTemplate()
              }
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 bg-white hover:bg-stone-50 border border-stone-300 text-stone-800 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>
                Unduh Template {targetType === 'guests' ? 'Tamu (.xlsx)' : 'Buwuhan (.xlsx)'}
              </span>
            </button>
          </div>

          <div className="border border-dashed border-stone-300 rounded-xl p-6 text-center space-y-3 bg-stone-50/60">
            <Upload className="w-6 h-6 text-stone-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-stone-900">
                {selectedFileName || `Pilih file .xlsx atau .csv untuk ${targetType === 'guests' ? 'Daftar Tamu' : 'Riwayat Buwuhan'}`}
              </p>
              <p className="text-xs text-stone-500">
                Kolom wajib{' '}
                {targetType === 'guests'
                  ? 'Nama, Pihak (opsional: Alias / Sapaan, Alamat, Status Sekalian/Sendiri, Sub-label).'
                  : 'Nama, Pihak, Jenis, Nominal/Barang (opsional: Alias / Sapaan, Status Sekalian/Sendiri, Status Pengembalian, Tanggal Kembali).'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                id="excel-file-input"
              />
              <label
                htmlFor="excel-file-input"
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                {parsing ? 'Membaca file...' : 'Pilih File Excel / CSV'}
              </label>
              {selectedFileName && (
                <button
                  type="button"
                  onClick={clearPreview}
                  className="min-h-[44px] px-4 py-2 text-sm text-stone-600 hover:text-stone-900 cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Pratinjau & Validasi Baris */}
        {previewStats.total > 0 && (
          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-stone-900">Pratinjau & Validasi</h2>
                <p className="text-xs text-stone-600 mt-0.5 tabular-nums">
                  Total {previewStats.total} baris ·{' '}
                  <span className="text-emerald-900 font-semibold">{previewStats.valid} valid</span>
                  {previewStats.invalid > 0 && (
                    <>
                      {' · '}
                      <span className="text-red-700 font-semibold">{previewStats.invalid} bermasalah</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {previewStats.invalid > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowErrorsOnly((prev) => !prev)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    {showErrorsOnly ? 'Tampilkan Semua' : 'Hanya Baris Error'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={importing || previewStats.valid === 0}
                  onClick={() => void handleCommitImport()}
                  className="min-h-[42px] px-4 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {importing
                    ? 'Menyimpan...'
                    : `Simpan ${previewStats.valid} Baris Valid`}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              {targetType === 'guests' ? (
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-600">
                    <tr>
                      <th className="py-2.5 px-4">Baris</th>
                      <th className="py-2.5 px-4">Nama & Alias</th>
                      <th className="py-2.5 px-4">Alamat</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Pihak</th>
                      <th className="py-2.5 px-4">Sub-label</th>
                      <th className="py-2.5 px-4">Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleGuests.slice(0, 200).map((row) => (
                      <tr key={row.rowNumber} className={row.errors.length > 0 ? 'bg-red-50/60' : ''}>
                        <td className="py-2.5 px-4 font-mono text-xs text-stone-500">{row.rowNumber}</td>
                        <td className="py-2.5 px-4 font-medium text-stone-900">
                          {row.fullName || '-'}
                          {row.alias && (
                            <span className="ml-1.5 text-xs font-normal text-stone-500">({row.alias})</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-600">{row.address || '-'}</td>
                        <td className="py-2.5 px-4 text-xs text-stone-700">
                          {row.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-700">
                          {row.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-600">{row.categoryName || '-'}</td>
                        <td className="py-2.5 px-4 text-xs">
                          {row.errors.length === 0 ? (
                            <span className="text-emerald-800 font-medium">Siap simpan</span>
                          ) : (
                            <span className="text-red-700 font-medium">{row.errors.join('; ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-600">
                    <tr>
                      <th className="py-2.5 px-4">Baris</th>
                      <th className="py-2.5 px-4">Tanggal</th>
                      <th className="py-2.5 px-4">Nama & Alias</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Pihak</th>
                      <th className="py-2.5 px-4">Isi Buwuhan</th>
                      <th className="py-2.5 px-4">Pengembalian</th>
                      <th className="py-2.5 px-4">Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleBuwuhan.slice(0, 200).map((row) => (
                      <tr key={row.rowNumber} className={row.errors.length > 0 ? 'bg-red-50/60' : ''}>
                        <td className="py-2.5 px-4 font-mono text-xs text-stone-500">{row.rowNumber}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-stone-600">{row.entryDateKey}</td>
                        <td className="py-2.5 px-4 font-medium text-stone-900">
                          {row.donorName || '-'}
                          {row.donorAlias && (
                            <span className="ml-1.5 text-xs font-normal text-stone-500">({row.donorAlias})</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-700">
                          {row.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-700">
                          {row.side === 'pihak_anak' ? 'Pihak Anak' : 'Pihak Orang Tua'}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-stone-800">
                          {row.giftType === 'uang'
                            ? formatRupiah(row.amount)
                            : `${row.itemName} (${row.itemQty} ${row.itemUnit})`}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-700">
                          {row.isReturned ? 'Sudah Kembali' : 'Belum Kembali'}
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          {row.errors.length === 0 ? (
                            <span className="text-emerald-800 font-medium">Siap simpan</span>
                          ) : (
                            <span className="text-red-700 font-medium">{row.errors.join('; ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* Riwayat Batch Upload & Rollback */}
        <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200">
            <h2 className="text-base font-semibold text-stone-900">Riwayat Batch Import</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Gunakan Rollback jika file yang diunggah ternyata keliru.
            </p>
          </div>

          {loadingHistory ? (
            <div className="p-6 text-center text-sm text-stone-500">Memuat riwayat import...</div>
          ) : batches.length === 0 ? (
            <div className="p-6 text-center text-sm text-stone-500">Belum ada riwayat upload file.</div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {batches.map((batch) => (
                <li
                  key={batch.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-stone-900">{batch.fileName}</div>
                    <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {batch.targetType === 'guests' ? 'Daftar Tamu' : 'Riwayat Buwuhan'}
                      {' · '}
                      {batch.successCount} berhasil
                      {batch.failedCount > 0 ? `, ${batch.failedCount} dilewati` : ''}
                      {' · '}
                      {batch.importedByName}
                      {' · '}
                      {formatTimeShort(batch.createdAt?.toDate())}
                      {' · '}
                      <span className={batch.status === 'rolled_back' ? 'text-stone-400' : 'text-emerald-800'}>
                        {batch.status === 'rolled_back' ? 'Di-rollback' : 'Aktif'}
                      </span>
                    </div>
                  </div>

                  {batch.status === 'completed' && (
                    <div className="shrink-0">
                      {confirmRollbackId === batch.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            disabled={rollbackId === batch.id}
                            onClick={() => void handleRollback(batch)}
                            className="px-3 py-1.5 bg-red-700 text-white font-medium rounded cursor-pointer"
                          >
                            {rollbackId === batch.id ? 'Menghapus...' : 'Ya, Rollback'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackId(null)}
                            className="px-2 py-1.5 text-stone-600 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackId(batch.id)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 border border-stone-300 hover:border-red-300 hover:text-red-700 text-stone-700 text-xs font-medium rounded-lg cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Rollback</span>
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
