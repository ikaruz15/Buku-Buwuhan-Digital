import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { z } from 'zod';
import {
  AUTH_EMAIL_DOMAIN,
  db,
  firebaseConfig,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { normalizeUsername, usernameToEmail, validateUsername } from './authHelpers';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_ITEM_UNITS,
  DEFAULT_SIDE_LABELS,
  getLocalDateKey,
} from './formatters';
import type { ParsedBuwuhanRow, ParsedGuestRow } from './excelHelpers';
import {
  DEMO_BUWUHAN_ENTRIES,
  DEMO_COUPLE_NAMES,
  DEMO_EVENT_NAME,
  DEMO_GUESTS,
  DEMO_LOCATION,
} from './demoSeed';
import type {
  ActivityLog,
  ActivityLogAction,
  BuwuhanEntry,
  CategorySide,
  CreateBuwuhanPayload,
  EventConfig,
  EventMember,
  Guest,
  GuestCategory,
  ImportBatch,
  UpdateBuwuhanPayload,
  UpdateReturnStatusPayload,
  UserRole,
} from '../types/buwuhan';

export const createBuwuhanSchema = z
  .object({
    guestId: z.string().max(128),
    donorName: z.string().trim().min(1, 'Nama pemberi wajib diisi.').max(100, 'Nama maksimal 100 karakter.'),
    donorAlias: z.string().trim().max(80, 'Alias/sapaan maksimal 80 karakter.'),
    donorAddress: z.string().trim().max(160, 'Alamat/asal maksimal 160 karakter.'),
    attendanceStatus: z.enum(['sekalian', 'sendiri']),
    side: z.enum(['pihak_anak', 'pihak_orang_tua'], {
      message: 'Pilih kategori tamu terlebih dahulu.',
    }),
    categoryId: z.string().max(128),
    categoryName: z.string().trim().max(60),
    giftType: z.enum(['uang', 'barang']),
    amount: z.number().min(0).max(10_000_000_000),
    itemName: z.string().trim().max(120),
    itemQty: z.number().min(0).max(100_000),
    itemUnit: z.string().trim().max(40),
    estimatedValue: z.number().min(0).max(10_000_000_000),
    notes: z.string().trim().max(240, 'Catatan maksimal 240 karakter.'),
    entryDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .superRefine((data, ctx) => {
    if (data.giftType === 'uang' && data.amount <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Nominal Rupiah harus lebih dari Rp 0.',
      });
    }
    if (data.giftType === 'barang') {
      if (!data.itemName) {
        ctx.addIssue({
          code: 'custom',
          path: ['itemName'],
          message: 'Nama barang wajib diisi.',
        });
      }
      if (data.itemQty <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['itemQty'],
          message: 'Jumlah barang harus lebih dari 0.',
        });
      }
      if (!data.itemUnit) {
        ctx.addIssue({
          code: 'custom',
          path: ['itemUnit'],
          message: 'Satuan barang wajib dipilih atau diisi.',
        });
      }
    }
  });

async function writeActivityLog(
  eventId: string,
  actor: { uid: string; displayName: string },
  action: ActivityLogAction,
  targetId: string,
  summaryText: string,
): Promise<void> {
  const safeTarget = targetId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'system';
  const logRef = doc(collection(db, 'events', eventId, 'activity_logs'));
  await setDoc(logRef, {
    action,
    targetId: safeTarget,
    summaryText: summaryText.trim().slice(0, 240) || action,
    actorUid: actor.uid,
    actorName: actor.displayName.trim().slice(0, 80) || 'Admin',
    createdAt: serverTimestamp(),
  });
}

export async function createDeveloperProfileAtomic(params: {
  uid: string;
  displayName: string;
  defaultEventId?: string;
}): Promise<void> {
  const bootstrapRef = doc(db, 'app_meta', 'developer_bootstrap');
  const userRef = doc(db, 'users', params.uid);

  try {
    const existingSnap = await getDoc(bootstrapRef);
    if (existingSnap.exists()) {
      throw new Error('Akun developer sudah pernah didaftarkan sebelumnya. Silakan langsung masuk.');
    }

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: params.uid,
      username: 'developer',
      displayName: params.displayName.trim().slice(0, 80) || 'Developer',
      isSuperAdmin: true,
      activeEventIds: params.defaultEventId ? [params.defaultEventId] : [],
      defaultEventId: params.defaultEventId ?? '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(bootstrapRef, {
      developerUid: params.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_meta/developer_bootstrap');
  }
}

export async function bootstrapEventForFirstAdmin(params: {
  uid: string;
  username: string;
  displayName: string;
  eventId: string;
  eventName: string;
  coupleNames: string;
  location: string;
  eventDate?: string;
  skipUserProfile?: boolean;
}): Promise<void> {
  const todayKey = params.eventDate || getLocalDateKey();
  const eventPath = `events/${params.eventId}`;

  // Langkah 1: Buat dokumen acara utama terlebih dahulu agar aturan isEventOwner() terpenuhi
  try {
    await setDoc(doc(db, 'events', params.eventId), {
      name: params.eventName.trim().slice(0, 120),
      coupleNames: params.coupleNames.trim().slice(0, 120),
      eventDate: todayKey,
      activeInputDate: todayKey,
      location: params.location.trim().slice(0, 160),
      status: 'active',
      ownerUid: params.uid,
      sideLabels: { ...DEFAULT_SIDE_LABELS },
      itemUnits: [...DEFAULT_ITEM_UNITS],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, eventPath);
  }

  // Langkah 2: Simpan profil user (jika baru), member admin, dan kategori default secara atomik
  try {
    const batch = writeBatch(db);

    if (!params.skipUserProfile) {
      batch.set(doc(db, 'users', params.uid), {
        uid: params.uid,
        username: params.username,
        displayName: params.displayName.trim().slice(0, 80),
        isSuperAdmin: false,
        activeEventIds: [params.eventId],
        defaultEventId: params.eventId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'events', params.eventId, 'members', params.uid), {
      uid: params.uid,
      username: params.username,
      displayName: params.displayName.trim().slice(0, 80),
      role: 'admin',
      isActive: true,
      assignedDesk: params.username === 'developer' ? 'Super Admin' : 'Admin Utama',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(db, 'events', params.eventId, 'categories', cat.id), {
        side: cat.side,
        name: cat.name,
        isActive: true,
        sortOrder: cat.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${eventPath}/members/${params.uid}`);
  }
}

export async function listAllEventsForSuperAdmin(): Promise<EventConfig[]> {
  const path = 'events';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EventConfig, 'id'>) }))
      .sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateEventConfig(
  eventId: string,
  updates: {
    name: string;
    coupleNames: string;
    eventDate: string;
    activeInputDate: string;
    location: string;
    status: 'active' | 'archived';
    sideLabels: { pihak_anak: string; pihak_orang_tua: string };
    itemUnits: string[];
  },
  actor: { uid: string; displayName: string },
): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await updateDoc(doc(db, 'events', eventId), {
      name: updates.name.trim().slice(0, 120),
      coupleNames: updates.coupleNames.trim().slice(0, 120),
      eventDate: updates.eventDate,
      activeInputDate: updates.activeInputDate,
      location: updates.location.trim().slice(0, 160),
      status: updates.status,
      sideLabels: {
        pihak_anak: updates.sideLabels.pihak_anak.trim().slice(0, 60) || DEFAULT_SIDE_LABELS.pihak_anak,
        pihak_orang_tua:
          updates.sideLabels.pihak_orang_tua.trim().slice(0, 60) || DEFAULT_SIDE_LABELS.pihak_orang_tua,
      },
      itemUnits: updates.itemUnits
        .map((u) => u.trim().slice(0, 30))
        .filter(Boolean)
        .slice(0, 25),
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog(
      eventId,
      actor,
      'event_update',
      eventId,
      `Memperbarui pengaturan acara "${updates.name.trim()}"`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadEventCategories(eventId: string, includeInactive = false): Promise<GuestCategory[]> {
  const path = `events/${eventId}/categories`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GuestCategory, 'id'>) }))
      .filter((c) => (includeInactive ? true : c.isActive))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createEventCategory(
  eventId: string,
  params: { side: CategorySide; name: string; sortOrder: number },
): Promise<GuestCategory> {
  const slug =
    params.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || `kat-${Date.now()}`;
  const catId = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;
  const path = `events/${eventId}/categories/${catId}`;

  try {
    await setDoc(doc(db, 'events', eventId, 'categories', catId), {
      side: params.side,
      name: params.name.trim().slice(0, 60),
      isActive: true,
      sortOrder: Math.min(1000, Math.max(0, params.sortOrder)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'events', eventId, 'categories', catId));
    return { id: snap.id, ...(snap.data() as Omit<GuestCategory, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleEventCategoryActive(
  eventId: string,
  categoryId: string,
  isActive: boolean,
): Promise<void> {
  const path = `events/${eventId}/categories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'events', eventId, 'categories', categoryId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadGuestsForAutocomplete(eventId: string): Promise<Guest[]> {
  const path = `events/${eventId}/guests`;
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Guest, 'id'>) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeTodayBuwuhan(
  eventId: string,
  entryDateKey: string,
  onData: (entries: BuwuhanEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `events/${eventId}/buwuhan`;
  const q = query(
    collection(db, path),
    where('entryDateKey', '==', entryDateKey),
    limit(200),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BuwuhanEntry, 'id'>),
      }));
      rows.sort((a, b) => {
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return tb - ta;
      });
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function loadAllBuwuhanEntries(eventId: string, maxDocs = 1000): Promise<BuwuhanEntry[]> {
  const path = `events/${eventId}/buwuhan`;
  try {
    const q = query(collection(db, path), limit(maxDocs));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BuwuhanEntry, 'id'>),
    }));
    rows.sort((a, b) => {
      if (a.entryDateKey !== b.entryDateKey) {
        return b.entryDateKey.localeCompare(a.entryDateKey);
      }
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return tb - ta;
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBuwuhanEntry(
  eventId: string,
  member: EventMember,
  payload: CreateBuwuhanPayload,
): Promise<string> {
  const parsed = createBuwuhanSchema.parse(payload);
  const path = `events/${eventId}/buwuhan`;
  const newRef = doc(collection(db, path));

  const documentData = {
    guestId: parsed.guestId,
    donorName: parsed.donorName,
    donorNameLower: parsed.donorName.toLowerCase(),
    donorAlias: parsed.donorAlias,
    donorAliasLower: parsed.donorAlias.toLowerCase(),
    donorAddress: parsed.donorAddress,
    attendanceStatus: parsed.attendanceStatus,
    side: parsed.side,
    categoryId: parsed.categoryId,
    categoryName: parsed.categoryName,
    giftType: parsed.giftType,
    amount: parsed.giftType === 'uang' ? Math.round(parsed.amount) : 0,
    itemName: parsed.giftType === 'barang' ? parsed.itemName : '',
    itemQty: parsed.giftType === 'barang' ? parsed.itemQty : 0,
    itemUnit: parsed.giftType === 'barang' ? parsed.itemUnit : '',
    estimatedValue: parsed.giftType === 'barang' ? Math.round(parsed.estimatedValue) : 0,
    notes: parsed.notes,
    isReturned: false,
    returnedAt: '',
    returnEvent: '',
    returnNotes: '',
    source: 'manual' as const,
    importBatchId: '',
    entryDateKey: parsed.entryDateKey,
    recordedByUid: member.uid,
    recordedByUsername: member.username,
    recordedByName: member.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(newRef, documentData);

    if (parsed.guestId) {
      batch.update(doc(db, 'events', eventId, 'guests', parsed.guestId), {
        hasGivenGift: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${newRef.id}`);
  }
}

export async function updateBuwuhanEntry(
  eventId: string,
  entry: BuwuhanEntry,
  payload: UpdateBuwuhanPayload,
  adminMember: EventMember,
): Promise<void> {
  const parsed = createBuwuhanSchema.parse({
    ...payload,
    guestId: entry.guestId || '',
  });
  const path = `events/${eventId}/buwuhan/${entry.id}`;

  try {
    await updateDoc(doc(db, 'events', eventId, 'buwuhan', entry.id), {
      guestId: entry.guestId || '',
      donorName: parsed.donorName,
      donorNameLower: parsed.donorName.toLowerCase(),
      donorAlias: parsed.donorAlias,
      donorAliasLower: parsed.donorAlias.toLowerCase(),
      donorAddress: parsed.donorAddress,
      attendanceStatus: parsed.attendanceStatus,
      side: parsed.side,
      categoryId: parsed.categoryId,
      categoryName: parsed.categoryName,
      giftType: parsed.giftType,
      amount: parsed.giftType === 'uang' ? Math.round(parsed.amount) : 0,
      itemName: parsed.giftType === 'barang' ? parsed.itemName : '',
      itemQty: parsed.giftType === 'barang' ? parsed.itemQty : 0,
      itemUnit: parsed.giftType === 'barang' ? parsed.itemUnit : '',
      estimatedValue: parsed.giftType === 'barang' ? Math.round(parsed.estimatedValue) : 0,
      notes: parsed.notes,
      entryDateKey: parsed.entryDateKey,
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      adminMember,
      'update',
      entry.id,
      `Mengubah catatan ${parsed.giftType} dari ${entry.donorName} menjadi ${parsed.donorName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBuwuhanReturnStatus(
  eventId: string,
  entry: BuwuhanEntry,
  payload: UpdateReturnStatusPayload,
  adminMember: EventMember,
): Promise<void> {
  if (adminMember.role !== 'admin') {
    throw new Error('Hanya Admin yang diizinkan memperbarui status pengembalian.');
  }

  const normalizedDate = payload.isReturned
    ? /^\d{4}-\d{2}-\d{2}$/.test(payload.returnedAt)
      ? payload.returnedAt
      : getLocalDateKey()
    : '';
  const normalizedEvent = payload.isReturned ? (payload.returnEvent || '').trim().slice(0, 120) : '';
  const normalizedNotes = payload.isReturned ? (payload.returnNotes || '').trim().slice(0, 240) : '';
  const path = `events/${eventId}/buwuhan/${entry.id}`;

  try {
    await updateDoc(doc(db, 'events', eventId, 'buwuhan', entry.id), {
      isReturned: payload.isReturned,
      returnedAt: normalizedDate,
      returnEvent: normalizedEvent,
      returnNotes: normalizedNotes,
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      adminMember,
      'update',
      entry.id,
      payload.isReturned
        ? `Menandai buwuhan ${entry.donorName} sudah dikembalikan (${normalizedDate}${normalizedEvent ? ` — ${normalizedEvent}` : ''})`
        : `Membatalkan status pengembalian buwuhan ${entry.donorName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBuwuhanEntry(
  eventId: string,
  entry: BuwuhanEntry,
  adminMember: EventMember,
): Promise<void> {
  if (adminMember.role !== 'admin') {
    throw new Error('Hanya Admin yang diizinkan menghapus catatan.');
  }

  const path = `events/${eventId}/buwuhan/${entry.id}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'buwuhan', entry.id));
    await writeActivityLog(
      eventId,
      adminMember,
      'delete',
      entry.id,
      `Menghapus catatan ${entry.giftType} dari ${entry.donorName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadEventMembers(eventId: string): Promise<EventMember[]> {
  const path = `events/${eventId}/members`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as EventMember)
      .sort((a, b) => {
        if (a.username === 'developer') return -1;
        if (b.username === 'developer') return 1;
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return a.username.localeCompare(b.username);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Membuat akun panitia baru menggunakan instance Firebase App sekunder
 * agar sesi Admin yang sedang login tidak ter-logout otomatis.
 */
export async function createEventMemberWithSecondaryApp(
  eventId: string,
  adminActor: { uid: string; displayName: string },
  params: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
    assignedDesk: string;
  },
): Promise<EventMember> {
  const usernameErr = validateUsername(params.username);
  if (usernameErr) throw new Error(usernameErr);
  if (params.password.length < 6) throw new Error('Password minimal 6 karakter.');

  const normalized = normalizeUsername(params.username);
  if (normalized === 'developer') {
    throw new Error('Username "developer" dicadangkan untuk sistem.');
  }

  const email = usernameToEmail(normalized, AUTH_EMAIL_DOMAIN);
  const secondaryName = `member-creator-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = getFirestore(secondaryApp, firebaseConfig.firestoreDatabaseId);

  let newUid = '';
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, params.password);
    newUid = credential.user.uid;

    // Tulis dokumen profil users/{newUid} oleh user baru itu sendiri (mematuhi rules owner)
    await setDoc(doc(secondaryDb, 'users', newUid), {
      uid: newUid,
      username: normalized,
      displayName: params.displayName.trim().slice(0, 80) || normalized,
      isSuperAdmin: false,
      activeEventIds: [eventId],
      defaultEventId: eventId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Abaikan jika gagal sign out sekunder
    }
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Abaikan jika sudah terhapus
    }
  }

  // Simpan keanggotaan di acara aktif memakai sesi Admin utama
  const memberPath = `events/${eventId}/members/${newUid}`;
  try {
    await setDoc(doc(db, 'events', eventId, 'members', newUid), {
      uid: newUid,
      username: normalized,
      displayName: params.displayName.trim().slice(0, 80) || normalized,
      role: params.role,
      isActive: true,
      assignedDesk: params.assignedDesk.trim().slice(0, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      adminActor,
      'role_change',
      newUid,
      `Menambah panitia baru "${normalized}" sebagai ${params.role}`,
    );

    const snap = await getDoc(doc(db, 'events', eventId, 'members', newUid));
    return snap.data() as EventMember;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }
}

export async function updateEventMemberAccess(
  eventId: string,
  targetMember: EventMember,
  updates: { role: UserRole; isActive: boolean; assignedDesk: string; displayName: string },
  adminActor: { uid: string; displayName: string; isSuperAdmin?: boolean },
): Promise<void> {
  if (targetMember.username === 'developer' && !adminActor.isSuperAdmin) {
    throw new Error('Akun Developer tidak dapat diubah atau dinonaktifkan oleh Admin klien.');
  }

  const path = `events/${eventId}/members/${targetMember.uid}`;
  try {
    await updateDoc(doc(db, 'events', eventId, 'members', targetMember.uid), {
      displayName: updates.displayName.trim().slice(0, 80) || targetMember.displayName,
      role: targetMember.username === 'developer' ? 'admin' : updates.role,
      isActive: targetMember.username === 'developer' ? true : updates.isActive,
      assignedDesk: updates.assignedDesk.trim().slice(0, 60),
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      adminActor,
      'role_change',
      targetMember.uid,
      `Memperbarui akses "${targetMember.username}" (${updates.role}, ${updates.isActive ? 'aktif' : 'nonaktif'})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function importGuestsBatch(
  eventId: string,
  fileName: string,
  validRows: ParsedGuestRow[],
  failedCount: number,
  actor: EventMember,
): Promise<ImportBatch> {
  const batchRef = doc(collection(db, 'events', eventId, 'import_batches'));
  const batchId = batchRef.id;
  const CHUNK_SIZE = 400;

  try {
    for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
      const chunk = validRows.slice(i, i + CHUNK_SIZE);
      const wb = writeBatch(db);
      for (const row of chunk) {
        const guestRef = doc(collection(db, 'events', eventId, 'guests'));
        wb.set(guestRef, {
          fullName: row.fullName,
          fullNameLower: row.fullName.toLowerCase(),
          alias: row.alias,
          aliasLower: row.alias.toLowerCase(),
          address: row.address,
          attendanceStatus: row.attendanceStatus,
          side: row.side,
          categoryId: row.categoryId,
          categoryName: row.categoryName,
          hasGivenGift: false,
          importBatchId: batchId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await wb.commit();
    }

    await setDoc(batchRef, {
      targetType: 'guests',
      fileName: fileName.trim().slice(0, 160) || 'upload.xlsx',
      totalRows: validRows.length + failedCount,
      successCount: validRows.length,
      failedCount,
      status: 'completed',
      importedByUid: actor.uid,
      importedByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      actor,
      'import',
      batchId,
      `Import ${validRows.length} tamu undangan dari ${fileName}`,
    );

    const snap = await getDoc(batchRef);
    return { id: snap.id, ...(snap.data() as Omit<ImportBatch, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/guests`);
  }
}

export async function importBuwuhanBatch(
  eventId: string,
  fileName: string,
  validRows: ParsedBuwuhanRow[],
  failedCount: number,
  actor: EventMember,
): Promise<ImportBatch> {
  const batchRef = doc(collection(db, 'events', eventId, 'import_batches'));
  const batchId = batchRef.id;
  const CHUNK_SIZE = 400;

  try {
    for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
      const chunk = validRows.slice(i, i + CHUNK_SIZE);
      const wb = writeBatch(db);
      for (const row of chunk) {
        const entryRef = doc(collection(db, 'events', eventId, 'buwuhan'));
        wb.set(entryRef, {
          guestId: '',
          donorName: row.donorName,
          donorNameLower: row.donorName.toLowerCase(),
          donorAlias: row.donorAlias,
          donorAliasLower: row.donorAlias.toLowerCase(),
          donorAddress: row.donorAddress,
          attendanceStatus: row.attendanceStatus,
          side: row.side,
          categoryId: row.categoryId,
          categoryName: row.categoryName,
          giftType: row.giftType,
          amount: row.giftType === 'uang' ? row.amount : 0,
          itemName: row.giftType === 'barang' ? row.itemName : '',
          itemQty: row.giftType === 'barang' ? row.itemQty : 0,
          itemUnit: row.giftType === 'barang' ? row.itemUnit : '',
          estimatedValue: row.giftType === 'barang' ? row.estimatedValue : 0,
          notes: row.notes,
          isReturned: row.isReturned,
          returnedAt: row.returnedAt,
          returnEvent: row.returnEvent,
          returnNotes: row.returnNotes,
          source: 'import_excel',
          importBatchId: batchId,
          entryDateKey: row.entryDateKey,
          recordedByUid: actor.uid,
          recordedByUsername: actor.username,
          recordedByName: actor.displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await wb.commit();
    }

    await setDoc(batchRef, {
      targetType: 'buwuhan',
      fileName: fileName.trim().slice(0, 160) || 'upload.xlsx',
      totalRows: validRows.length + failedCount,
      successCount: validRows.length,
      failedCount,
      status: 'completed',
      importedByUid: actor.uid,
      importedByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      actor,
      'import',
      batchId,
      `Import ${validRows.length} catatan buwuhan dari ${fileName}`,
    );

    const snap = await getDoc(batchRef);
    return { id: snap.id, ...(snap.data() as Omit<ImportBatch, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/buwuhan`);
  }
}

export async function loadImportBatches(eventId: string): Promise<ImportBatch[]> {
  const path = `events/${eventId}/import_batches`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ImportBatch, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function rollbackImportBatch(
  eventId: string,
  batch: ImportBatch,
  actor: EventMember,
): Promise<number> {
  const targetCollection = batch.targetType === 'guests' ? 'guests' : 'buwuhan';
  const targetPath = `events/${eventId}/${targetCollection}`;

  try {
    const q = query(
      collection(db, targetPath),
      where('importBatchId', '==', batch.id),
      limit(500),
    );
    const snap = await getDocs(q);
    const docsToDelete = snap.docs;

    const CHUNK_SIZE = 400;
    for (let i = 0; i < docsToDelete.length; i += CHUNK_SIZE) {
      const wb = writeBatch(db);
      for (const d of docsToDelete.slice(i, i + CHUNK_SIZE)) {
        wb.delete(d.ref);
      }
      await wb.commit();
    }

    await updateDoc(doc(db, 'events', eventId, 'import_batches', batch.id), {
      status: 'rolled_back',
      updatedAt: serverTimestamp(),
    });

    await writeActivityLog(
      eventId,
      actor,
      'rollback',
      batch.id,
      `Rollback batch "${batch.fileName}" (${docsToDelete.length} baris dihapus)`,
    );

    return docsToDelete.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, targetPath);
  }
}

export async function loadActivityLogs(eventId: string): Promise<ActivityLog[]> {
  const path = `events/${eventId}/activity_logs`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function getDisplayEventDate(event: EventConfig | null): string {
  return event?.activeInputDate || getLocalDateKey();
}

export async function deleteEventCategory(eventId: string, categoryId: string): Promise<void> {
  const path = `events/${eventId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Mengembalikan daftar sub-label acara ke master default tanpa mengganggu riwayat buwuhan lama.
 */
export async function resetCategoriesToDefault(eventId: string): Promise<GuestCategory[]> {
  const path = `events/${eventId}/categories`;
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(100)));
    const batch = writeBatch(db);
    for (const d of existingSnap.docs) {
      batch.delete(d.ref);
    }
    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(db, 'events', eventId, 'categories', cat.id), {
        side: cat.side,
        name: cat.name,
        isActive: true,
        sortOrder: cat.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return loadEventCategories(eventId, true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Menyalin sub-label aktif (dan opsional satuan barang) dari acara lain ke acara aktif.
 */
export async function duplicateCategoriesFromEvent(
  sourceEventId: string,
  targetEventId: string,
): Promise<{ addedCategories: number; allCategories: GuestCategory[] }> {
  const targetPath = `events/${targetEventId}/categories`;
  try {
    const [sourceCats, targetCats, sourceEventSnap] = await Promise.all([
      loadEventCategories(sourceEventId, false),
      loadEventCategories(targetEventId, true),
      getDoc(doc(db, 'events', sourceEventId)),
    ]);

    const existingNames = new Set(targetCats.map((c) => c.name.trim().toLowerCase()));
    const toCopy = sourceCats.filter((c) => !existingNames.has(c.name.trim().toLowerCase()));

    if (toCopy.length > 0) {
      const batch = writeBatch(db);
      let nextOrder = targetCats.length > 0 ? Math.max(...targetCats.map((c) => c.sortOrder)) + 10 : 10;
      for (const cat of toCopy) {
        const slug =
          cat.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 48) || `kat-${Date.now()}`;
        const newId = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;
        batch.set(doc(db, targetPath, newId), {
          side: cat.side,
          name: cat.name.trim().slice(0, 60),
          isActive: true,
          sortOrder: nextOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        nextOrder += 10;
      }
      await batch.commit();
    }

    if (sourceEventSnap.exists()) {
      const sourceUnits = (sourceEventSnap.data() as EventConfig).itemUnits;
      if (Array.isArray(sourceUnits) && sourceUnits.length > 0) {
        await updateDoc(doc(db, 'events', targetEventId), {
          itemUnits: sourceUnits.slice(0, 25),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const updated = await loadEventCategories(targetEventId, true);
    return { addedCategories: toCopy.length, allCategories: updated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, targetPath);
  }
}

async function deleteSubcollectionDocs(collectionPath: string, skipDeveloperMembers = false): Promise<void> {
  const snap = await getDocs(query(collection(db, collectionPath), limit(500)));
  const targets = skipDeveloperMembers
    ? snap.docs.filter((d) => (d.data() as EventMember).username !== 'developer')
    : snap.docs;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const wb = writeBatch(db);
    for (const d of targets.slice(i, i + CHUNK_SIZE)) {
      wb.delete(d.ref);
    }
    await wb.commit();
  }
}

/**
 * Menghapus acara beserta data operasionalnya (hanya diizinkan bagi Developer atau pemilik acara).
 */
export async function deleteEventAndData(eventId: string): Promise<void> {
  const eventPath = `events/${eventId}`;
  try {
    await deleteSubcollectionDocs(`${eventPath}/categories`);
    await deleteSubcollectionDocs(`${eventPath}/guests`);
    await deleteSubcollectionDocs(`${eventPath}/buwuhan`);
    await deleteSubcollectionDocs(`${eventPath}/import_batches`);
    await deleteSubcollectionDocs(`${eventPath}/members`, true);
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, eventPath);
  }
}

async function purgeSubcollectionAll(collectionPath: string): Promise<void> {
  const CHUNK_SIZE = 400;
  while (true) {
    const snap = await getDocs(query(collection(db, collectionPath), limit(CHUNK_SIZE)));
    if (snap.empty) break;
    const wb = writeBatch(db);
    for (const d of snap.docs) {
      wb.delete(d.ref);
    }
    await wb.commit();
    if (snap.size < CHUNK_SIZE) break;
  }
}

async function writeDemoSeedPayload(
  eventId: string,
  entryDateKey: string,
  actor: { uid: string; username: string; displayName: string },
): Promise<void> {
  const batch = writeBatch(db);

  for (const g of DEMO_GUESTS) {
    const guestRef = doc(collection(db, 'events', eventId, 'guests'));
    batch.set(guestRef, {
      fullName: g.fullName,
      fullNameLower: g.fullName.toLowerCase(),
      alias: g.alias,
      aliasLower: g.alias.toLowerCase(),
      address: g.address,
      attendanceStatus: g.attendanceStatus,
      side: g.side,
      categoryId: g.categoryId,
      categoryName: g.categoryName,
      hasGivenGift: g.hasGivenGift,
      importBatchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const row of DEMO_BUWUHAN_ENTRIES) {
    const entryRef = doc(collection(db, 'events', eventId, 'buwuhan'));
    batch.set(entryRef, {
      guestId: '',
      donorName: row.donorName,
      donorNameLower: row.donorName.toLowerCase(),
      donorAlias: row.donorAlias,
      donorAliasLower: row.donorAlias.toLowerCase(),
      donorAddress: row.donorAddress,
      attendanceStatus: row.attendanceStatus,
      side: row.side,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      giftType: row.giftType,
      amount: row.giftType === 'uang' ? row.amount : 0,
      itemName: row.giftType === 'barang' ? row.itemName : '',
      itemQty: row.giftType === 'barang' ? row.itemQty : 0,
      itemUnit: row.giftType === 'barang' ? row.itemUnit : '',
      estimatedValue: row.giftType === 'barang' ? row.estimatedValue : 0,
      notes: row.notes,
      isReturned: row.isReturned,
      returnedAt: row.returnedAt,
      returnEvent: row.isReturned ? 'Nikahan' : '',
      returnNotes: row.returnNotes,
      source: 'manual',
      importBatchId: '',
      entryDateKey,
      recordedByUid: actor.uid,
      recordedByUsername: actor.username,
      recordedByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

/**
 * Membuat acara demo terpisah [DEMO] Resepsi Raka & Citra (khusus Developer / Super Admin)
 * lengkap dengan 10 tamu dan 20 catatan buwuhan realistis.
 */
export async function createDemoEventWithSeed(actor: {
  uid: string;
  username: string;
  displayName: string;
}): Promise<string> {
  const demoEventId = `demo-raka-citra-${Date.now().toString(36)}`;
  const todayKey = getLocalDateKey();
  const eventPath = `events/${demoEventId}`;

  try {
    await setDoc(doc(db, 'events', demoEventId), {
      name: DEMO_EVENT_NAME,
      coupleNames: DEMO_COUPLE_NAMES,
      eventDate: todayKey,
      activeInputDate: todayKey,
      location: DEMO_LOCATION,
      status: 'active',
      isDemoEvent: true,
      ownerUid: actor.uid,
      sideLabels: { ...DEFAULT_SIDE_LABELS },
      itemUnits: [...DEFAULT_ITEM_UNITS],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const setupBatch = writeBatch(db);
    setupBatch.set(doc(db, 'events', demoEventId, 'members', actor.uid), {
      uid: actor.uid,
      username: actor.username,
      displayName: actor.displayName.trim().slice(0, 80) || 'Developer',
      role: 'admin',
      isActive: true,
      assignedDesk: 'Super Admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const cat of DEFAULT_CATEGORIES) {
      setupBatch.set(doc(db, 'events', demoEventId, 'categories', cat.id), {
        side: cat.side,
        name: cat.name,
        isActive: true,
        sortOrder: cat.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await setupBatch.commit();

    await writeDemoSeedPayload(demoEventId, todayKey, actor);
    return demoEventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, eventPath);
  }
}

/**
 * Mengisi ulang data dummy HANYA pada acara dengan flag isDemoEvent === true.
 */
export async function reseedDemoEvent(
  event: EventConfig,
  actor: { uid: string; username: string; displayName: string },
): Promise<void> {
  if (event.isDemoEvent !== true) {
    throw new Error('Operasi isi ulang data demo ditolak: acara ini bukan acara demo.');
  }

  const eventPath = `events/${event.id}`;
  try {
    await purgeSubcollectionAll(`${eventPath}/guests`);
    await purgeSubcollectionAll(`${eventPath}/buwuhan`);
    await writeDemoSeedPayload(event.id, event.activeInputDate || getLocalDateKey(), actor);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, eventPath);
  }
}

/**
 * Menghapus acara demo beserta seluruh sub-koleksinya secara bertahap (chunked writeBatch).
 * Diblokir total untuk acara asli klien.
 */
export async function deleteDemoEventCompletely(event: EventConfig): Promise<void> {
  if (event.isDemoEvent !== true) {
    throw new Error('Operasi diblokir: tombol hapus demo hanya berlaku untuk acara demo.');
  }

  const eventPath = `events/${event.id}`;
  try {
    await purgeSubcollectionAll(`${eventPath}/buwuhan`);
    await purgeSubcollectionAll(`${eventPath}/guests`);
    await purgeSubcollectionAll(`${eventPath}/categories`);
    await purgeSubcollectionAll(`${eventPath}/import_batches`);
    await purgeSubcollectionAll(`${eventPath}/activity_logs`);
    await purgeSubcollectionAll(`${eventPath}/members`);
    await deleteDoc(doc(db, 'events', event.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, eventPath);
  }
}

