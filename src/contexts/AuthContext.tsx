import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import {
  AUTH_EMAIL_DOMAIN,
  auth,
  db,
  DEFAULT_EVENT_ID,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  emailToUsername,
  normalizeUsername,
  usernameToEmail,
  validateUsername,
} from '../lib/authHelpers';
import {
  bootstrapEventForFirstAdmin,
  createDemoEventWithSeed,
  createDeveloperProfileAtomic,
  deleteDemoEventCompletely,
  deleteEventAndData,
  listAllEventsForSuperAdmin,
} from '../lib/buwuhanService';
import type { EventConfig, EventMember, UserProfile, UserRole } from '../types/buwuhan';

interface FirstAdminInput {
  username: string;
  password: string;
  displayName: string;
  eventName: string;
  coupleNames: string;
  location: string;
}

interface NewEventInput {
  eventId: string;
  eventName: string;
  coupleNames: string;
  location: string;
  eventDate: string;
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  eventId: string;
  eventConfig: EventConfig | null;
  availableEvents: EventConfig[];
  member: EventMember | null;
  role: UserRole | null;
  needsEventSetup: boolean;
  accessError: string | null;
  loginWithUsername: (username: string, password: string) => Promise<void>;
  registerFirstAdmin: (input: FirstAdminInput) => Promise<void>;
  registerDeveloperAccount: (input: { password: string; displayName: string }) => Promise<void>;
  completeEventSetup: (input: Omit<FirstAdminInput, 'username' | 'password'>) => Promise<void>;
  switchEvent: (nextEventId: string) => Promise<void>;
  createNewEvent: (input: NewEventInput) => Promise<string>;
  createDemoEvent: () => Promise<string>;
  deleteEvent: (targetEventId: string) => Promise<void>;
  deleteDemoEvent: (targetEvent: EventConfig) => Promise<void>;
  logout: () => Promise<void>;
  refreshContext: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeDeveloperMember(profile: UserProfile): EventMember {
  const now = Timestamp.now();
  return {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: 'admin',
    isActive: true,
    assignedDesk: 'Super Admin',
    createdAt: profile.createdAt ?? now,
    updatedAt: profile.updatedAt ?? now,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [eventId, setEventId] = useState<string>(DEFAULT_EVENT_ID);
  const [eventConfig, setEventConfig] = useState<EventConfig | null>(null);
  const [availableEvents, setAvailableEvents] = useState<EventConfig[]>([]);
  const [member, setMember] = useState<EventMember | null>(null);
  const [needsEventSetup, setNeedsEventSetup] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (firebaseUser: User | null, preferredEventId?: string) => {
    if (!firebaseUser) {
      setProfile(null);
      setIsSuperAdmin(false);
      setEventConfig(null);
      setAvailableEvents([]);
      setMember(null);
      setNeedsEventSetup(false);
      setAccessError(null);
      return;
    }

    setAccessError(null);
    setNeedsEventSetup(false);

    try {
      const userPath = `users/${firebaseUser.uid}`;
      let userProfile: UserProfile | null = null;

      try {
        const userSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userSnap.exists()) {
          userProfile = userSnap.data() as UserProfile;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, userPath);
      }

      if (!userProfile) {
        setProfile(null);
        setIsSuperAdmin(false);
        setMember(null);
        setEventConfig(null);
        setAvailableEvents([]);
        setNeedsEventSetup(true);
        return;
      }

      const superFlag = userProfile.isSuperAdmin === true;
      setProfile(userProfile);
      setIsSuperAdmin(superFlag);

      // Jalur khusus Developer (Super Admin): dapat mengakses semua acara
      if (superFlag) {
        const events = await listAllEventsForSuperAdmin();
        setAvailableEvents(events);

        if (events.length === 0) {
          setEventId(DEFAULT_EVENT_ID);
          setEventConfig(null);
          setMember(makeDeveloperMember(userProfile));
          return;
        }

        const candidateId =
          preferredEventId || userProfile.defaultEventId || events[0].id;
        const selectedEvent = events.find((e) => e.id === candidateId) ?? events[0];

        setEventId(selectedEvent.id);
        setEventConfig(selectedEvent);
        setMember(makeDeveloperMember(userProfile));
        return;
      }

      // Jalur pengguna reguler (Admin klien / Petugas)
      const resolvedEventId =
        preferredEventId ||
        userProfile.defaultEventId ||
        userProfile.activeEventIds?.[0] ||
        DEFAULT_EVENT_ID;

      setEventId(resolvedEventId);

      const memberPath = `events/${resolvedEventId}/members/${firebaseUser.uid}`;
      let memberData: EventMember | null = null;

      try {
        const memberSnap = await getDoc(
          doc(db, 'events', resolvedEventId, 'members', firebaseUser.uid),
        );
        if (memberSnap.exists()) {
          memberData = memberSnap.data() as EventMember;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, memberPath);
      }

      if (!memberData || !memberData.isActive) {
        setMember(null);
        setEventConfig(null);
        setAvailableEvents([]);
        setAccessError(
          memberData && !memberData.isActive
            ? 'Akun Anda sedang dinonaktifkan oleh Pemilik / Admin Buku Buwuhan.'
            : 'Akun Anda belum terdaftar sebagai Member Buku pada Buku Buwuhan ini.',
        );
        return;
      }

      const eventPath = `events/${resolvedEventId}`;
      try {
        const eventSnap = await getDoc(doc(db, 'events', resolvedEventId));
        if (!eventSnap.exists()) {
          setEventConfig(null);
          setMember(null);
          setNeedsEventSetup(true);
          return;
        }
        const loadedEvent = {
          id: eventSnap.id,
          ...(eventSnap.data() as Omit<EventConfig, 'id'>),
        };
        setEventConfig(loadedEvent);
        setMember(memberData);

        // Muat Buku Buwuhan lain yang diikuti pengguna (aman: get per-ID, bukan collection list)
        if (userProfile.activeEventIds.length > 1) {
          const otherIds = userProfile.activeEventIds.filter((id) => id !== resolvedEventId);
          const otherSnaps = await Promise.all(
            otherIds.map((id) => getDoc(doc(db, 'events', id)).catch(() => null)),
          );
          const extras = otherSnaps
            .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
            .map((s) => ({ id: s.id, ...(s.data() as Omit<EventConfig, 'id'>) }));
          setAvailableEvents([loadedEvent, ...extras]);
        } else {
          setAvailableEvents([loadedEvent]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, eventPath);
      }
    } catch {
      setAccessError('Gagal memuat profil Buku Buwuhan. Periksa koneksi internet Anda lalu muat ulang.');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadUserContext(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserContext]);

  const loginWithUsername = useCallback(async (rawUsername: string, password: string) => {
    const validationError = validateUsername(rawUsername);
    if (validationError) {
      throw new Error(validationError);
    }
    const email = usernameToEmail(rawUsername, AUTH_EMAIL_DOMAIN);
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const registerFirstAdmin = useCallback(
    async (input: FirstAdminInput) => {
      const validationError = validateUsername(input.username);
      if (validationError) {
        throw new Error(validationError);
      }
      if (input.password.length < 6) {
        throw new Error('Password minimal 6 karakter.');
      }

      const normalized = normalizeUsername(input.username);
      if (normalized === 'developer') {
        throw new Error('Gunakan tab Setup Developer untuk mendaftarkan akun developer.');
      }

      const email = usernameToEmail(normalized, AUTH_EMAIL_DOMAIN);
      const credential = await createUserWithEmailAndPassword(auth, email, input.password);

      await bootstrapEventForFirstAdmin({
        uid: credential.user.uid,
        username: normalized,
        displayName: input.displayName || normalized,
        eventId: DEFAULT_EVENT_ID,
        eventName: input.eventName,
        coupleNames: input.coupleNames,
        location: input.location,
      });

      await loadUserContext(credential.user);
    },
    [loadUserContext],
  );

  const registerDeveloperAccount = useCallback(
    async (input: { password: string; displayName: string }) => {
      if (input.password.length < 6) {
        throw new Error('Password minimal 6 karakter.');
      }
      const email = usernameToEmail('developer', AUTH_EMAIL_DOMAIN);
      const credential = await createUserWithEmailAndPassword(auth, email, input.password);

      await createDeveloperProfileAtomic({
        uid: credential.user.uid,
        displayName: input.displayName || 'Developer',
      });

      await loadUserContext(credential.user);
    },
    [loadUserContext],
  );

  const completeEventSetup = useCallback(
    async (input: Omit<FirstAdminInput, 'username' | 'password'>) => {
      const current = auth.currentUser;
      if (!current) {
        throw new Error('Sesi login tidak ditemukan.');
      }
      const derivedUsername = emailToUsername(current.email);
      if (derivedUsername === 'developer') {
        await createDeveloperProfileAtomic({
          uid: current.uid,
          displayName: input.displayName || 'Developer',
        });
        await bootstrapEventForFirstAdmin({
          uid: current.uid,
          username: 'developer',
          displayName: input.displayName || 'Developer',
          eventId: DEFAULT_EVENT_ID,
          eventName: input.eventName,
          coupleNames: input.coupleNames,
          location: input.location,
          skipUserProfile: true,
        });
        await loadUserContext(current, DEFAULT_EVENT_ID);
        return;
      }

      const fallbackUsername = validateUsername(derivedUsername) ? 'adminutama' : derivedUsername;
      await bootstrapEventForFirstAdmin({
        uid: current.uid,
        username: fallbackUsername,
        displayName: input.displayName || fallbackUsername,
        eventId: DEFAULT_EVENT_ID,
        eventName: input.eventName,
        coupleNames: input.coupleNames,
        location: input.location,
      });

      await loadUserContext(current);
    },
    [loadUserContext],
  );

  const switchEvent = useCallback(
    async (nextEventId: string) => {
      const current = auth.currentUser;
      if (!current) return;
      try {
        await updateDoc(doc(db, 'users', current.uid), {
          defaultEventId: nextEventId,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Tetap lanjut pindah konteks di memori jika update defaultEventId gagal
      }
      await loadUserContext(current, nextEventId);
    },
    [loadUserContext],
  );

  const createNewEvent = useCallback(
    async (input: NewEventInput): Promise<string> => {
      const current = auth.currentUser;
      if (!current || !profile) {
        throw new Error('Sesi login tidak ditemukan.');
      }
      if (!isSuperAdmin) {
        throw new Error('Hanya akun Developer yang dapat membuat Buku Buwuhan baru.');
      }
      const cleanId =
        input.eventId
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 64) || `buku-${Date.now()}`;

      await bootstrapEventForFirstAdmin({
        uid: current.uid,
        username: profile.username,
        displayName: profile.displayName,
        eventId: cleanId,
        eventName: input.eventName,
        coupleNames: input.coupleNames,
        location: input.location,
        eventDate: input.eventDate,
        skipUserProfile: true,
      });

      try {
        const nextIds = Array.from(new Set([...(profile.activeEventIds || []), cleanId])).slice(0, 20);
        await updateDoc(doc(db, 'users', current.uid), {
          activeEventIds: nextIds,
          defaultEventId: cleanId,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Developer tetap bisa melihat semua Buku Buwuhan lewat listAllEventsForSuperAdmin
      }

      await loadUserContext(current, cleanId);
      return cleanId;
    },
    [loadUserContext, profile, isSuperAdmin],
  );

  const deleteEvent = useCallback(
    async (targetEventId: string) => {
      const current = auth.currentUser;
      if (!current || !profile) {
        throw new Error('Sesi login tidak ditemukan.');
      }
      if (!isSuperAdmin) {
        throw new Error('Hanya akun Developer yang dapat menghapus Buku Buwuhan.');
      }

      await deleteEventAndData(targetEventId);

      const remainingIds = (profile.activeEventIds || []).filter((id) => id !== targetEventId);
      const nextDefaultId =
        profile.defaultEventId === targetEventId ? (remainingIds[0] ?? '') : profile.defaultEventId;

      try {
        await updateDoc(doc(db, 'users', current.uid), {
          activeEventIds: remainingIds,
          defaultEventId: nextDefaultId,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Abaikan jika profil user tidak perlu diperbarui (mis. developer tanpa activeEventIds)
      }

      await loadUserContext(current, nextDefaultId || undefined);
    },
    [loadUserContext, profile, isSuperAdmin],
  );

  const createDemoEvent = useCallback(async (): Promise<string> => {
    const current = auth.currentUser;
    if (!current || !profile || !isSuperAdmin) {
      throw new Error('Hanya akun Developer yang dapat membuat Buku Demo.');
    }
    const demoId = await createDemoEventWithSeed({
      uid: current.uid,
      username: profile.username,
      displayName: profile.displayName,
    });
    await loadUserContext(current, demoId);
    return demoId;
  }, [loadUserContext, profile, isSuperAdmin]);

  const deleteDemoEvent = useCallback(
    async (targetEvent: EventConfig) => {
      const current = auth.currentUser;
      if (!current || !profile || !isSuperAdmin) {
        throw new Error('Hanya akun Developer yang dapat menghapus Buku Demo.');
      }
      if (targetEvent.isDemoEvent !== true) {
        throw new Error('Buku ini bukan Buku Demo dan tidak dapat dihapus melalui aksi ini.');
      }

      await deleteDemoEventCompletely(targetEvent);

      const remainingIds = (profile.activeEventIds || []).filter((id) => id !== targetEvent.id);
      const nextDefaultId =
        profile.defaultEventId === targetEvent.id ? (remainingIds[0] ?? '') : profile.defaultEventId;

      if (nextDefaultId !== profile.defaultEventId) {
        try {
          await updateDoc(doc(db, 'users', current.uid), {
            activeEventIds: remainingIds,
            defaultEventId: nextDefaultId,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Aman diabaikan pada akun Developer
        }
      }

      await loadUserContext(current, nextDefaultId || undefined);
    },
    [loadUserContext, profile, isSuperAdmin],
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setIsSuperAdmin(false);
    setEventConfig(null);
    setAvailableEvents([]);
    setMember(null);
    setNeedsEventSetup(false);
    setAccessError(null);
  }, []);

  const refreshContext = useCallback(async () => {
    await loadUserContext(auth.currentUser, eventId);
  }, [loadUserContext, eventId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      profile,
      isSuperAdmin,
      eventId,
      eventConfig,
      availableEvents,
      member,
      role: isSuperAdmin ? 'admin' : member?.role ?? null,
      needsEventSetup,
      accessError,
      loginWithUsername,
      registerFirstAdmin,
      registerDeveloperAccount,
      completeEventSetup,
      switchEvent,
      createNewEvent,
      createDemoEvent,
      deleteEvent,
      deleteDemoEvent,
      logout,
      refreshContext,
    }),
    [
      authReady,
      user,
      profile,
      isSuperAdmin,
      eventId,
      eventConfig,
      availableEvents,
      member,
      needsEventSetup,
      accessError,
      loginWithUsername,
      registerFirstAdmin,
      registerDeveloperAccount,
      completeEventSetup,
      switchEvent,
      createNewEvent,
      createDemoEvent,
      deleteEvent,
      deleteDemoEvent,
      logout,
      refreshContext,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return context;
}
