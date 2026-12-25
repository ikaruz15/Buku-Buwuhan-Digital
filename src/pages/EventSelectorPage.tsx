import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import { extractFriendlyFirestoreError } from '../lib/authHelpers';
import { formatDateIndo, getLocalDateKey } from '../lib/formatters';
import type { EventConfig } from '../types/buwuhan';

export function EventSelectorPage() {
  const {
    availableEvents,
    eventId,
    role,
    isSuperAdmin,
    switchEvent,
    createNewEvent,
    createDemoEvent,
    deleteDemoEvent,
  } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const navigate = useNavigate();

  const [showCreateForm, setShowCreateForm] = useState(availableEvents.length === 0);
  const [newEventName, setNewEventName] = useState('');
  const [newCoupleNames, setNewCoupleNames] = useState('');
  const [newEventId, setNewEventId] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newDate, setNewDate] = useState(getLocalDateKey());

  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);

  const [demoDeleteTarget, setDemoDeleteTarget] = useState<EventConfig | null>(null);
  const [demoDeleteConfirmText, setDemoDeleteConfirmText] = useState('');
  const [deletingDemo, setDeletingDemo] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleOpenEvent = async (targetId: string) => {
    setBusyId(targetId);
    setFeedback(null);
    try {
      await switchEvent(targetId);
      navigate(role === 'admin' ? '/dashboard' : '/input');
    } catch (err) {
      setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateDemo = async () => {
    setCreatingDemo(true);
    setFeedback(null);
    markSaving();
    try {
      await createDemoEvent();
      markSaved();
      navigate('/dashboard');
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleConfirmDeleteDemo = async () => {
    if (!demoDeleteTarget || demoDeleteConfirmText.trim() !== 'HAPUS DEMO') return;
    setDeletingDemo(true);
    setFeedback(null);
    markSaving();
    try {
      const removedName = demoDeleteTarget.name;
      await deleteDemoEvent(demoDeleteTarget);
      markSaved();
      setDemoDeleteTarget(null);
      setDemoDeleteConfirmText('');
      setFeedback({
        type: 'success',
        text: `Buku Demo "${removedName}" beserta seluruh datanya berhasil dihapus permanen.`,
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setDeletingDemo(false);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setFeedback(null);
    if (!newEventName.trim() || !newCoupleNames.trim()) {
      setFeedback({ type: 'error', text: 'Nama Buku Buwuhan dan nama mempelai wajib diisi.' });
      return;
    }

    setSubmitting(true);
    markSaving();
    try {
      const slugSource = newEventId.trim() || newCoupleNames.trim() || newEventName.trim();
      await createNewEvent({
        eventId: slugSource,
        eventName: newEventName.trim(),
        coupleNames: newCoupleNames.trim(),
        location: newLocation.trim(),
        eventDate: newDate || getLocalDateKey(),
      });
      markSaved();
      setNewEventName('');
      setNewCoupleNames('');
      setNewEventId('');
      setNewLocation('');
      setShowCreateForm(false);
      navigate('/dashboard');
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-12">
      <AppHeader />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">Pilih Buku Buwuhan</h1>
            <p className="text-sm text-stone-600 mt-0.5">
              {isSuperAdmin
                ? 'Akses Developer menampilkan seluruh Buku Buwuhan yang terdaftar.'
                : 'Pilih Buku Buwuhan yang ingin dibuka. Pembuatan buku baru dilakukan oleh Developer.'}
            </p>
          </div>

          {isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={creatingDemo}
                onClick={() => void handleCreateDemo()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-amber-100 hover:bg-amber-200 disabled:bg-stone-200 border border-amber-300 text-amber-950 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{creatingDemo ? 'Membuat Demo…' : 'Buat Buku Demo'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-emerald-900 hover:bg-emerald-950 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{showCreateForm ? 'Tutup Form' : 'Buat Buku Buwuhan Baru'}</span>
              </button>
            </div>
          )}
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

        {isSuperAdmin && showCreateForm && (
          <section className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
            <h2 className="text-base font-semibold text-stone-900 mb-4">Buat Buku Buwuhan Baru</h2>
            <form onSubmit={(e) => void handleCreateEvent(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1.5">
                  Nama Buku Buwuhan <span className="text-red-700">*</span>
                </label>
                <input
                  type="text"
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  placeholder="mis. Buku Budi — Nikahan Budi & Ani"
                  maxLength={120}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1.5">
                  Pemilik Buku / Mempelai <span className="text-red-700">*</span>
                </label>
                <input
                  type="text"
                  value={newCoupleNames}
                  onChange={(e) => setNewCoupleNames(e.target.value)}
                  placeholder="mis. Dimas & Laras"
                  maxLength={120}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1.5">
                  ID Buku (slug) <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={newEventId}
                  onChange={(e) => setNewEventId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder="otomatis dari nama mempelai"
                  maxLength={64}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-800 mb-1.5">Tanggal Hajatan</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-stone-800 mb-1.5">
                  Lokasi <span className="font-normal text-stone-500">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="mis. Gedung Serbaguna Melati"
                  maxLength={160}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {submitting ? 'Membuat...' : 'Simpan & Buka Buku'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Konfirmasi Hapus Buku Demo */}
        {demoDeleteTarget && (
          <section
            role="alertdialog"
            aria-modal="false"
            className="p-5 bg-red-50 border border-red-200 rounded-xl space-y-3"
          >
            <h2 className="text-sm font-semibold text-red-950">
              Hapus Buku Demo Permanen: {demoDeleteTarget.name}
            </h2>
            <p className="text-xs text-red-900 leading-relaxed">
              Seluruh sub-koleksi pada Buku Demo ini (buwuhan, tamu, kategori, riwayat import, log aktivitas, dan Member Buku demo) akan dihapus permanen. Buku Buwuhan asli klien dan akun pengguna tidak terpengaruh. Ketik{' '}
              <strong className="font-mono">HAPUS DEMO</strong> untuk melanjutkan.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={demoDeleteConfirmText}
                onChange={(e) => setDemoDeleteConfirmText(e.target.value)}
                placeholder="HAPUS DEMO"
                className="flex-1 min-h-[42px] px-3 py-2 bg-white border border-red-300 rounded-lg text-sm font-mono"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDemoDeleteTarget(null);
                    setDemoDeleteConfirmText('');
                  }}
                  className="min-h-[42px] px-4 text-xs font-medium text-stone-700 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingDemo || demoDeleteConfirmText.trim() !== 'HAPUS DEMO'}
                  onClick={() => void handleConfirmDeleteDemo()}
                  className="min-h-[42px] px-4 bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {deletingDemo ? 'Menghapus…' : 'Hapus Permanen'}
                </button>
              </div>
            </div>
          </section>
        )}

        {availableEvents.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-sm text-stone-500">
            {isSuperAdmin ? (
              <>
                Belum ada Buku Buwuhan terdaftar. Buat buku baru atau klik <strong>Buat Buku Demo</strong> untuk uji coba.
              </>
            ) : (
              'Belum ada Buku Buwuhan yang terhubung ke akun Anda. Hubungi Developer untuk dibuatkan buku baru.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableEvents.map((ev) => {
              const isCurrent = ev.id === eventId;
              const isDemo = ev.isDemoEvent === true;
              return (
                <div
                  key={ev.id}
                  className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                    isCurrent ? 'border-emerald-800' : isDemo ? 'border-amber-300' : 'border-stone-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-base font-semibold text-stone-900">{ev.name}</div>
                      {isDemo && (
                        <span className="text-[11px] font-mono font-semibold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded shrink-0">
                          [DEMO]
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-stone-700 mt-0.5">{ev.coupleNames}</div>
                    <div className="text-xs text-stone-500 mt-2">
                      {formatDateIndo(ev.eventDate)}
                      {ev.location ? ` · ${ev.location}` : ''}
                      {' · '}
                      {ev.status === 'active' ? 'Aktif' : 'Arsip'}
                    </div>
                    <div className="text-xs font-mono text-stone-400 mt-1">ID Buku: {ev.id}</div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => void handleOpenEvent(ev.id)}
                      className={`w-full min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-stone-900 text-white hover:bg-stone-800'
                      }`}
                    >
                      {busyId === ev.id
                        ? 'Membuka...'
                        : isCurrent
                          ? 'Buka Buku Aktif'
                          : 'Pilih & Buka Buku'}
                    </button>

                    {isSuperAdmin && isDemo && (
                      <button
                        type="button"
                        onClick={() => {
                          setDemoDeleteTarget(ev);
                          setDemoDeleteConfirmText('');
                          setFeedback(null);
                        }}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Buku Demo Permanen</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
