import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../contexts/AuthContext';
import { useSyncStatus } from '../contexts/SyncStatusContext';
import {
  extractFriendlyFirestoreError,
  normalizeUsername,
  translateAuthError,
} from '../lib/authHelpers';
import {
  createEventCategory,
  createEventMemberWithSecondaryApp,
  deleteEventCategory,
  duplicateCategoriesFromEvent,
  loadActivityLogs,
  loadEventCategories,
  loadEventMembers,
  reseedDemoEvent,
  resetCategoriesToDefault,
  toggleEventCategoryActive,
  updateEventConfig,
  updateEventMemberAccess,
} from '../lib/buwuhanService';
import {
  DEFAULT_ITEM_UNITS,
  DEFAULT_SIDE_LABELS,
  formatTimeShort,
  getLocalDateKey,
} from '../lib/formatters';
import type {
  ActivityLog,
  CategorySide,
  EventMember,
  GuestCategory,
  UserRole,
} from '../types/buwuhan';

type SettingsTab = 'event' | 'members' | 'logs';

export function SettingsPage() {
  const {
    eventId,
    eventConfig,
    availableEvents,
    member,
    isSuperAdmin,
    createNewEvent,
    createDemoEvent,
    deleteEvent,
    deleteDemoEvent,
    refreshContext,
  } = useAuth();
  const { markSaving, markSaved, markSaveError } = useSyncStatus();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<SettingsTab>('event');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Event Config Form
  const [evName, setEvName] = useState('');
  const [evCouple, setEvCouple] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evActiveInputDate, setEvActiveInputDate] = useState('');
  const [evLocation, setEvLocation] = useState('');
  const [evStatus, setEvStatus] = useState<'active' | 'archived'>('active');
  const [labelAnak, setLabelAnak] = useState<string>(DEFAULT_SIDE_LABELS.pihak_anak);
  const [labelOrtu, setLabelOrtu] = useState<string>(DEFAULT_SIDE_LABELS.pihak_orang_tua);
  const [unitsText, setUnitsText] = useState(DEFAULT_ITEM_UNITS.join(', '));
  const [savingEvent, setSavingEvent] = useState(false);

  // Multi-Buku: Buat Buku Buwuhan Baru & Hapus Buku (khusus Developer)
  const [showNewEventForm, setShowNewEventForm] = useState(false);
  const [newEvName, setNewEvName] = useState('');
  const [newEvCouple, setNewEvCouple] = useState('');
  const [newEvId, setNewEvId] = useState('');
  const [newEvDate, setNewEvDate] = useState(getLocalDateKey());
  const [newEvLocation, setNewEvLocation] = useState('');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const [showDeleteEventConfirm, setShowDeleteEventConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingEvent, setDeletingEvent] = useState(false);

  // Khusus Buku Demo (Developer only)
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [reseedingDemo, setReseedingDemo] = useState(false);
  const [showDemoDeleteBox, setShowDemoDeleteBox] = useState(false);
  const [demoDeletePhrase, setDemoDeletePhrase] = useState('');
  const [deletingDemo, setDeletingDemo] = useState(false);

  // Sub-label Categories
  const [categories, setCategories] = useState<GuestCategory[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSide, setNewCatSide] = useState<CategorySide>('pihak_anak');
  const [addingCat, setAddingCat] = useState(false);
  const [confirmResetCat, setConfirmResetCat] = useState(false);
  const [resettingCats, setResettingCats] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');
  const [copyingCats, setCopyingCats] = useState(false);

  // Member Buku
  const [members, setMembers] = useState<EventMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [mUsername, setMUsername] = useState('');
  const [mPassword, setMPassword] = useState('');
  const [mShowPassword, setMShowPassword] = useState(false);
  const [mDisplayName, setMDisplayName] = useState('');
  const [mRole, setMRole] = useState<UserRole>('petugas');
  const [mDesk, setMDesk] = useState('');
  const [creatingMember, setCreatingMember] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  // Activity Logs
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const canDeleteCurrentEvent = Boolean(eventConfig && isSuperAdmin);
  const otherEvents = availableEvents.filter((ev) => ev.id !== eventId);

  useEffect(() => {
    if (!eventConfig) return;
    setEvName(eventConfig.name);
    setEvCouple(eventConfig.coupleNames);
    setEvDate(eventConfig.eventDate);
    setEvActiveInputDate(eventConfig.activeInputDate);
    setEvLocation(eventConfig.location);
    setEvStatus(eventConfig.status);
    setLabelAnak(eventConfig.sideLabels.pihak_anak);
    setLabelOrtu(eventConfig.sideLabels.pihak_orang_tua);
    setUnitsText((eventConfig.itemUnits || DEFAULT_ITEM_UNITS).join(', '));
  }, [eventConfig]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      setLoadingMembers(true);
      try {
        const [memberRows, catRows] = await Promise.all([
          loadEventMembers(eventId),
          loadEventCategories(eventId, true),
        ]);
        if (!active) return;
        setMembers(memberRows);
        setCategories(catRows);
      } catch (err) {
        if (active) setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
      } finally {
        if (active) setLoadingMembers(false);
      }
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (otherEvents.length > 0 && !otherEvents.some((e) => e.id === copySourceId)) {
      setCopySourceId(otherEvents[0].id);
    }
  }, [otherEvents, copySourceId]);

  useEffect(() => {
    if (activeTab !== 'logs') return;
    let active = true;
    const fetchLogs = async () => {
      setLoadingLogs(true);
      try {
        const data = await loadActivityLogs(eventId);
        if (active) setLogs(data);
      } catch (err) {
        if (active) setFeedback({ type: 'error', text: extractFriendlyFirestoreError(err) });
      } finally {
        if (active) setLoadingLogs(false);
      }
    };
    void fetchLogs();
    return () => {
      active = false;
    };
  }, [activeTab, eventId]);

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setFeedback(null);
    setSavingEvent(true);
    markSaving();

    try {
      const parsedUnits = unitsText
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);

      await updateEventConfig(
        eventId,
        {
          name: evName,
          coupleNames: evCouple,
          eventDate: evDate,
          activeInputDate: evActiveInputDate || evDate,
          location: evLocation,
          status: evStatus,
          sideLabels: {
            pihak_anak: labelAnak,
            pihak_orang_tua: labelOrtu,
          },
          itemUnits: parsedUnits.length > 0 ? parsedUnits : DEFAULT_ITEM_UNITS,
        },
        member,
      );
      markSaved();
      await refreshContext();
      setFeedback({ type: 'success', text: 'Pengaturan Buku Buwuhan berhasil diperbarui.' });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleCreateNewEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (!newEvName.trim() || !newEvCouple.trim()) {
      setFeedback({ type: 'error', text: 'Nama Buku Buwuhan dan nama mempelai wajib diisi.' });
      return;
    }
    setCreatingEvent(true);
    setFeedback(null);
    markSaving();
    try {
      const slugSource = newEvId.trim() || newEvCouple.trim() || newEvName.trim();
      const createdId = await createNewEvent({
        eventId: slugSource,
        eventName: newEvName.trim(),
        coupleNames: newEvCouple.trim(),
        location: newEvLocation.trim(),
        eventDate: newEvDate || getLocalDateKey(),
      });
      markSaved();
      setNewEvName('');
      setNewEvCouple('');
      setNewEvId('');
      setNewEvLocation('');
      setShowNewEventForm(false);
      setFeedback({
        type: 'success',
        text: `Buku Buwuhan baru (${createdId}) berhasil dibuat dan langsung aktif.`,
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleDeleteCurrentEvent = async () => {
    if (!canDeleteCurrentEvent || deleteConfirmText.trim() !== eventId) return;
    setDeletingEvent(true);
    setFeedback(null);
    markSaving();
    try {
      await deleteEvent(eventId);
      markSaved();
      setShowDeleteEventConfirm(false);
      setDeleteConfirmText('');
      navigate('/pilih-acara', { replace: true });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setDeletingEvent(false);
    }
  };

  const handleCreateDemoEvent = async () => {
    setCreatingDemo(true);
    setFeedback(null);
    markSaving();
    try {
      await createDemoEvent();
      markSaved();
      setFeedback({
        type: 'success',
        text: 'Buku Demo [DEMO] Resepsi Raka & Citra siap dengan 20 buwuhan dan 10 tamu.',
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleReseedDemo = async () => {
    if (!eventConfig || !member || eventConfig.isDemoEvent !== true) return;
    setReseedingDemo(true);
    setFeedback(null);
    markSaving();
    try {
      await reseedDemoEvent(eventConfig, member);
      markSaved();
      setFeedback({
        type: 'success',
        text: 'Data demo berhasil diisi ulang (20 catatan buwuhan dan 10 tamu).',
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setReseedingDemo(false);
    }
  };

  const handleDeleteDemoPermanent = async () => {
    if (!eventConfig || eventConfig.isDemoEvent !== true || demoDeletePhrase.trim() !== 'HAPUS DEMO') {
      return;
    }
    setDeletingDemo(true);
    setFeedback(null);
    markSaving();
    try {
      await deleteDemoEvent(eventConfig);
      markSaved();
      setShowDemoDeleteBox(false);
      setDemoDeletePhrase('');
      navigate('/pilih-acara', { replace: true });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setDeletingDemo(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setAddingCat(true);
    setFeedback(null);
    markSaving();
    try {
      const created = await createEventCategory(eventId, {
        side: newCatSide,
        name: newCatName.trim(),
        sortOrder: (categories.length + 1) * 10,
      });
      markSaved();
      setCategories((prev) => [...prev, created]);
      setNewCatName('');
      setFeedback({ type: 'success', text: `Sub-label "${created.name}" ditambahkan.` });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setAddingCat(false);
    }
  };

  const handleToggleCategory = async (cat: GuestCategory) => {
    markSaving();
    try {
      await toggleEventCategoryActive(eventId, cat.id, !cat.isActive);
      markSaved();
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, isActive: !c.isActive } : c)),
      );
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    }
  };

  const handleDeleteCategory = async (cat: GuestCategory) => {
    markSaving();
    try {
      await deleteEventCategory(eventId, cat.id);
      markSaved();
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setFeedback({ type: 'success', text: `Sub-label "${cat.name}" dihapus.` });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    }
  };

  const handleResetCategories = async () => {
    setResettingCats(true);
    setFeedback(null);
    markSaving();
    try {
      const fresh = await resetCategoriesToDefault(eventId);
      markSaved();
      setCategories(fresh);
      setConfirmResetCat(false);
      setFeedback({
        type: 'success',
        text: 'Master kategori dikembalikan ke daftar default. Riwayat buwuhan lama tetap aman.',
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setResettingCats(false);
    }
  };

  const handleDuplicateCategories = async () => {
    if (!copySourceId) return;
    setCopyingCats(true);
    setFeedback(null);
    markSaving();
    try {
      const result = await duplicateCategoriesFromEvent(copySourceId, eventId);
      markSaved();
      setCategories(result.allCategories);
      await refreshContext();
      setFeedback({
        type: 'success',
        text:
          result.addedCategories > 0
            ? `${result.addedCategories} sub-label & satuan barang berhasil disalin dari Buku Buwuhan lain.`
            : 'Semua sub-label sudah tersedia. Satuan barang disinkronkan.',
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setCopyingCats(false);
    }
  };

  const handleCreateMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setFeedback(null);
    setCreatingMember(true);
    markSaving();

    try {
      const created = await createEventMemberWithSecondaryApp(eventId, member, {
        username: mUsername,
        password: mPassword,
        displayName: mDisplayName,
        role: mRole,
        assignedDesk: mDesk,
      });
      markSaved();
      setMembers((prev) => [...prev, created]);
      setMUsername('');
      setMPassword('');
      setMDisplayName('');
      setMDesk('');
      setMRole('petugas');
      setFeedback({
        type: 'success',
        text: `Akun "${created.username}" berhasil dibuat sebagai ${created.role}.`,
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const friendly = code ? translateAuthError(err) : extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setCreatingMember(false);
    }
  };

  const handleToggleMemberActive = async (target: EventMember) => {
    if (!member) return;
    setUpdatingUid(target.uid);
    setFeedback(null);
    markSaving();
    try {
      await updateEventMemberAccess(
        eventId,
        target,
        {
          displayName: target.displayName,
          role: target.role,
          isActive: !target.isActive,
          assignedDesk: target.assignedDesk,
        },
        { ...member, isSuperAdmin },
      );
      markSaved();
      setMembers((prev) =>
        prev.map((m) => (m.uid === target.uid ? { ...m, isActive: !m.isActive } : m)),
      );
      setFeedback({
        type: 'success',
        text: `Status akun "${target.username}" diubah menjadi ${!target.isActive ? 'aktif' : 'nonaktif'}.`,
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleChangeMemberRole = async (target: EventMember, nextRole: UserRole) => {
    if (!member || target.role === nextRole) return;
    setUpdatingUid(target.uid);
    setFeedback(null);
    markSaving();
    try {
      await updateEventMemberAccess(
        eventId,
        target,
        {
          displayName: target.displayName,
          role: nextRole,
          isActive: target.isActive,
          assignedDesk: target.assignedDesk,
        },
        { ...member, isSuperAdmin },
      );
      markSaved();
      setMembers((prev) =>
        prev.map((m) => (m.uid === target.uid ? { ...m, role: nextRole } : m)),
      );
      setFeedback({
        type: 'success',
        text: `Peran "${target.username}" diubah menjadi ${nextRole}.`,
      });
    } catch (err) {
      const friendly = extractFriendlyFirestoreError(err);
      markSaveError(friendly);
      setFeedback({ type: 'error', text: friendly });
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-14">
      <AppHeader />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">Pengaturan</h1>
            <p className="text-sm text-stone-600 mt-0.5">
              {isSuperAdmin
                ? 'Kelola Buku Buwuhan klien, label & master kategori, Member Buku, dan log aktivitas.'
                : 'Kelola pengaturan Buku Buwuhan ini, label & master kategori, Member Buku, dan log aktivitas.'}
            </p>
          </div>
          {activeTab === 'event' && isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={creatingDemo}
                onClick={() => void handleCreateDemoEvent()}
                className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 bg-amber-100 hover:bg-amber-200 disabled:bg-stone-200 border border-amber-300 text-amber-950 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                {creatingDemo ? 'Membuat Demo…' : 'Buat Buku Demo'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewEventForm((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{showNewEventForm ? 'Tutup Form' : 'Buat Buku Buwuhan Baru'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-200/60 rounded-lg max-w-lg">
          {(
            [
              { key: 'event', label: 'Buku & Label' },
              { key: 'members', label: 'Member Buku' },
              { key: 'logs', label: 'Log Aktivitas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setFeedback(null);
                setActiveTab(tab.key);
              }}
              className={`min-h-[42px] px-3 py-1.5 text-sm font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-white text-stone-900 border border-stone-200'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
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

        {/* Tab Buku & Label */}
        {activeTab === 'event' && (
          <div className="space-y-6">
            {isSuperAdmin && showNewEventForm && (
              <section className="bg-white border border-stone-300 rounded-xl p-5">
                <h2 className="text-base font-semibold text-stone-900 mb-3">Buat Buku Buwuhan Baru</h2>
                <form
                  onSubmit={(e) => void handleCreateNewEvent(e)}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
                >
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Buku Buwuhan <span className="text-red-700">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newEvName}
                      onChange={(e) => setNewEvName(e.target.value)}
                      placeholder="mis. Buku Budi — Nikahan Budi & Ani"
                      maxLength={120}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Pemilik Buku / Mempelai <span className="text-red-700">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newEvCouple}
                      onChange={(e) => setNewEvCouple(e.target.value)}
                      placeholder="mis. Raka & Citra"
                      maxLength={120}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">ID Buku (slug)</label>
                    <input
                      type="text"
                      value={newEvId}
                      onChange={(e) => setNewEvId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                      placeholder="otomatis dari nama"
                      maxLength={64}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Tanggal Hajatan</label>
                    <input
                      type="date"
                      value={newEvDate}
                      onChange={(e) => setNewEvDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-700 mb-1">Lokasi (opsional)</label>
                    <input
                      type="text"
                      value={newEvLocation}
                      onChange={(e) => setNewEvLocation(e.target.value)}
                      placeholder="mis. Pendopo Balai Kota"
                      maxLength={160}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewEventForm(false)}
                      className="min-h-[42px] px-4 text-sm text-stone-600 hover:bg-stone-100 rounded-lg cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={creatingEvent}
                      className="min-h-[42px] px-5 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      {creatingEvent ? 'Membuat...' : 'Simpan & Aktifkan Buku'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-base font-semibold text-stone-900">Informasi Buku Buwuhan Aktif</h2>
                  <span className="text-xs font-mono text-stone-400">ID Buku: {eventId}</span>
                </div>

                <form onSubmit={(e) => void handleSaveEvent(e)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Nama Buku Buwuhan</label>
                      <input
                        type="text"
                        required
                        value={evName}
                        onChange={(e) => setEvName(e.target.value)}
                        maxLength={120}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Pemilik Buku / Mempelai</label>
                      <input
                        type="text"
                        required
                        value={evCouple}
                        onChange={(e) => setEvCouple(e.target.value)}
                        maxLength={120}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Tanggal Hajatan</label>
                      <input
                        type="date"
                        required
                        value={evDate}
                        onChange={(e) => setEvDate(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Tanggal Input Aktif</label>
                      <input
                        type="date"
                        required
                        value={evActiveInputDate}
                        onChange={(e) => setEvActiveInputDate(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Status</label>
                      <select
                        value={evStatus}
                        onChange={(e) => setEvStatus(e.target.value as 'active' | 'archived')}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                      >
                        <option value="active">Aktif</option>
                        <option value="archived">Arsip</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-800 mb-1">Lokasi</label>
                    <input
                      type="text"
                      value={evLocation}
                      onChange={(e) => setEvLocation(e.target.value)}
                      maxLength={160}
                      className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Label Pihak 1</label>
                      <input
                        type="text"
                        required
                        value={labelAnak}
                        onChange={(e) => setLabelAnak(e.target.value)}
                        maxLength={60}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-800 mb-1">Label Pihak 2</label>
                      <input
                        type="text"
                        required
                        value={labelOrtu}
                        onChange={(e) => setLabelOrtu(e.target.value)}
                        maxLength={60}
                        className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-800 mb-1">
                      Satuan Barang <span className="font-normal text-stone-500">(pisahkan dengan koma)</span>
                    </label>
                    <input
                      type="text"
                      value={unitsText}
                      onChange={(e) => setUnitsText(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingEvent}
                    className="min-h-[46px] px-5 py-2.5 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    {savingEvent ? 'Menyimpan...' : 'Simpan Pengaturan Buku'}
                  </button>
                </form>

                {isSuperAdmin && eventConfig?.isDemoEvent === true && (
                  <div className="pt-5 border-t border-amber-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-amber-950">[DEMO] Kelola Data Simulasi</div>
                        <div className="text-xs text-stone-600">
                          Isi ulang 20 buwuhan & 10 tamu demo, atau hapus Buku Demo beserta seluruh sub-koleksinya.
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={reseedingDemo}
                          onClick={() => void handleReseedDemo()}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{reseedingDemo ? 'Mengisi…' : 'Isi Ulang Data Demo'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDemoDeleteBox((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Buku Demo Permanen</span>
                        </button>
                      </div>
                    </div>

                    {showDemoDeleteBox && (
                      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-3">
                        <p className="text-xs text-red-900 leading-relaxed">
                          Seluruh data di Buku Demo ini akan dihapus permanen tanpa menyentuh Buku Buwuhan asli klien. Ketik{' '}
                          <strong className="font-mono">HAPUS DEMO</strong> untuk konfirmasi.
                        </p>
                        <input
                          type="text"
                          value={demoDeletePhrase}
                          onChange={(e) => setDemoDeletePhrase(e.target.value)}
                          placeholder="HAPUS DEMO"
                          className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-red-300 rounded-lg text-sm font-mono"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowDemoDeleteBox(false);
                              setDemoDeletePhrase('');
                            }}
                            className="min-h-[38px] px-3 text-xs font-medium text-stone-700 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={deletingDemo || demoDeletePhrase.trim() !== 'HAPUS DEMO'}
                            onClick={() => void handleDeleteDemoPermanent()}
                            className="min-h-[38px] px-4 bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed"
                          >
                            {deletingDemo ? 'Menghapus…' : 'Hapus Permanen'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {canDeleteCurrentEvent && eventConfig?.isDemoEvent !== true && (
                  <div className="pt-5 border-t border-stone-200 space-y-3">
                    {!showDeleteEventConfirm ? (
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-stone-900">Hapus Buku Buwuhan</div>
                          <div className="text-xs text-stone-500">
                            Hapus permanen Buku Buwuhan ini beserta data buwuhan, tamu, dan sub-labelnya.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowDeleteEventConfirm(true)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Buku</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-3">
                        <p className="text-xs text-red-900 leading-relaxed">
                          Tindakan ini tidak bisa dibatalkan. Ketik ID Buku{' '}
                          <strong className="font-mono">{eventId}</strong> untuk mengonfirmasi penghapusan.
                        </p>
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder={eventId}
                          className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-red-300 rounded-lg text-sm font-mono"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowDeleteEventConfirm(false);
                              setDeleteConfirmText('');
                            }}
                            className="min-h-[38px] px-3 text-xs font-medium text-stone-700 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={deletingEvent || deleteConfirmText.trim() !== eventId}
                            onClick={() => void handleDeleteCurrentEvent()}
                            className="min-h-[38px] px-4 bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed"
                          >
                            {deletingEvent ? 'Menghapus...' : 'Hapus Permanen'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-stone-200 space-y-3.5">
                  <h2 className="text-base font-semibold text-stone-900">Master Sub-label Tamu</h2>

                  <form onSubmit={(e) => void handleAddCategory(e)} className="space-y-2.5">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Nama sub-label baru..."
                      maxLength={60}
                      className="w-full min-h-[42px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                    <div className="flex gap-2">
                      <select
                        value={newCatSide}
                        onChange={(e) => setNewCatSide(e.target.value as CategorySide)}
                        className="flex-1 min-h-[42px] px-2.5 py-2 border border-stone-300 rounded-lg text-xs bg-white"
                      >
                        <option value="pihak_anak">{labelAnak}</option>
                        <option value="pihak_orang_tua">{labelOrtu}</option>
                        <option value="umum">Umum (Keduanya)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={addingCat || !newCatName.trim()}
                        className="inline-flex items-center gap-1 min-h-[42px] px-3.5 bg-stone-900 text-white text-xs font-medium rounded-lg cursor-pointer disabled:bg-stone-300"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah</span>
                      </button>
                    </div>
                  </form>

                  {/* Duplikasi dari Buku Buwuhan lain & Reset default */}
                  <div className="pt-3 border-t border-stone-100 space-y-2.5">
                    {otherEvents.length > 0 && (
                      <div className="flex gap-2">
                        <select
                          value={copySourceId}
                          onChange={(e) => setCopySourceId(e.target.value)}
                          aria-label="Pilih Buku Buwuhan sumber salin kategori"
                          className="flex-1 min-h-[38px] px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs bg-white truncate"
                        >
                          {otherEvents.map((ev) => (
                            <option key={ev.id} value={ev.id}>
                              Salin dari: {ev.coupleNames}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={copyingCats || !copySourceId}
                          onClick={() => void handleDuplicateCategories()}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copyingCats ? 'Menyalin...' : 'Duplikasi'}</span>
                        </button>
                      </div>
                    )}

                    {!confirmResetCat ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetCat(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer py-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset ke master kategori default</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs">
                        <span className="text-amber-950">Ganti semua sub-label ke default?</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={resettingCats}
                            onClick={() => void handleResetCategories()}
                            className="px-2.5 py-1 bg-stone-900 text-white font-medium rounded cursor-pointer"
                          >
                            {resettingCats ? 'Proses…' : 'Ya'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetCat(false)}
                            className="px-2 py-1 text-stone-700 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-stone-100 max-h-[380px] overflow-y-auto">
                  {categories.map((cat) => (
                    <li key={cat.id} className="px-5 py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium truncate ${
                            cat.isActive ? 'text-stone-900' : 'text-stone-400 line-through'
                          }`}
                        >
                          {cat.name}
                        </div>
                        <div className="text-xs text-stone-500">
                          {cat.side === 'pihak_anak'
                            ? 'Pihak Anak'
                            : cat.side === 'pihak_orang_tua'
                              ? 'Pihak Orang Tua'
                              : 'Umum'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleCategory(cat)}
                          className="min-h-[34px] px-2.5 text-xs font-medium rounded border border-stone-300 text-stone-700 hover:bg-stone-50 cursor-pointer"
                        >
                          {cat.isActive ? 'Off' : 'On'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus sub-label ${cat.name}`}
                          onClick={() => void handleDeleteCategory(cat)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )}

        {/* Tab Member Buku */}
        {activeTab === 'members' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5">
              <h2 className="text-base font-semibold text-stone-900 mb-1">Tambah Member Buku</h2>
              <p className="text-xs text-stone-500 mb-4">
                Sesi login Anda tidak akan terputus saat menambahkan Member Buku baru ke buku ini.
              </p>

              <form onSubmit={(e) => void handleCreateMember(e)} className="space-y-3.5">
                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={mUsername}
                    onChange={(e) => setMUsername(normalizeUsername(e.target.value))}
                    placeholder="contoh: petugas1"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Password Awal</label>
                  <div className="relative flex items-center">
                    <input
                      type={mShowPassword ? 'text' : 'password'}
                      required
                      value={mPassword}
                      onChange={(e) => setMPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full min-h-[44px] pl-3 pr-11 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                    />
                    <button
                      type="button"
                      aria-label={mShowPassword ? 'Sembunyikan password' : 'Lihat password'}
                      onClick={() => setMShowPassword((prev) => !prev)}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center absolute right-1 text-stone-500 cursor-pointer"
                    >
                      {mShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-800 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={mDisplayName}
                    onChange={(e) => setMDisplayName(e.target.value)}
                    placeholder="contoh: Bima Saputra"
                    maxLength={80}
                    className="w-full min-h-[44px] px-3 py-2 border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-stone-800 mb-1">Peran</label>
                    <select
                      value={mRole}
                      onChange={(e) => setMRole(e.target.value as UserRole)}
                      className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
                    >
                      <option value="petugas">Petugas</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-800 mb-1">Meja / Pos</label>
                    <input
                      type="text"
                      value={mDesk}
                      onChange={(e) => setMDesk(e.target.value)}
                      placeholder="opsional"
                      maxLength={60}
                      className="w-full min-h-[44px] px-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingMember}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-900 hover:bg-emerald-950 disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg cursor-pointer mt-1"
                >
                  {creatingMember ? 'Membuat Akun...' : 'Tambah Member Buku'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-200 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-stone-900">Daftar Member Buku</h2>
                <span className="text-xs text-stone-500 tabular-nums">{members.length} akun</span>
              </div>

              {loadingMembers ? (
                <div className="p-6 text-center text-sm text-stone-500">Memuat daftar Member Buku...</div>
              ) : members.length === 0 ? (
                <div className="p-6 text-center text-sm text-stone-500">Belum ada Member Buku terdaftar.</div>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {members.map((m) => {
                    const isProtectedDev = m.username === 'developer';
                    const isSelf = m.uid === member?.uid;
                    const busy = updatingUid === m.uid;

                    return (
                      <li
                        key={m.uid}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-stone-900">
                            {m.displayName}{' '}
                            <span className="font-mono font-normal text-xs text-stone-500">
                              (@{m.username})
                            </span>
                          </div>
                          <div className="text-xs text-stone-500 mt-0.5">
                            {isProtectedDev ? 'Developer (Super Admin)' : m.role === 'admin' ? 'Admin' : 'Petugas'}
                            {m.assignedDesk ? ` · ${m.assignedDesk}` : ''}
                            {' · '}
                            <span className={m.isActive ? 'text-emerald-800' : 'text-red-700'}>
                              {m.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                        </div>

                        {isProtectedDev ? (
                          <span className="text-xs text-stone-400 shrink-0">Terlindungi</span>
                        ) : (
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={m.role}
                              disabled={busy || isSelf}
                              aria-label={`Ubah peran ${m.username}`}
                              onChange={(e) => void handleChangeMemberRole(m, e.target.value as UserRole)}
                              className="min-h-[38px] px-2.5 py-1 border border-stone-300 rounded-lg text-xs bg-white disabled:opacity-50"
                            >
                              <option value="petugas">Petugas</option>
                              <option value="admin">Admin</option>
                            </select>

                            <button
                              type="button"
                              disabled={busy || isSelf}
                              onClick={() => void handleToggleMemberActive(m)}
                              className={`min-h-[38px] px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                m.isActive
                                  ? 'border-stone-300 text-stone-700 hover:border-red-300 hover:text-red-700'
                                  : 'border-emerald-300 text-emerald-900 hover:bg-emerald-50'
                              }`}
                            >
                              {m.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Tab Log Aktivitas */}
        {activeTab === 'logs' && (
          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200">
              <h2 className="text-base font-semibold text-stone-900">Jejak Audit Aktivitas</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Mencatat setiap edit, hapus, import, rollback, dan perubahan akses Member Buku.
              </p>
            </div>

            {loadingLogs ? (
              <div className="p-6 text-center text-sm text-stone-500">Memuat log aktivitas...</div>
            ) : logs.length === 0 ? (
              <div className="p-6 text-center text-sm text-stone-500">Belum ada aktivitas tercatat.</div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {logs.map((log) => (
                  <li key={log.id} className="px-5 py-3.5">
                    <div className="text-sm text-stone-900">{log.summaryText}</div>
                    <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {log.actorName} · {log.action} · {formatTimeShort(log.createdAt?.toDate())}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
