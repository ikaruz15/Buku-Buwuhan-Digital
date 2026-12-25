import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'petugas';
export type GuestSide = 'pihak_anak' | 'pihak_orang_tua';
export type CategorySide = GuestSide | 'umum';
export type GiftType = 'uang' | 'barang';
export type AttendanceStatus = 'sekalian' | 'sendiri';
export type EntrySource = 'manual' | 'import_excel';
export type ImportTargetType = 'guests' | 'buwuhan';
export type ActivityLogAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'import'
  | 'rollback'
  | 'role_change'
  | 'event_update';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  isSuperAdmin?: boolean;
  activeEventIds: string[];
  defaultEventId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EventSideLabels {
  pihak_anak: string;
  pihak_orang_tua: string;
}

export interface EventConfig {
  id: string;
  name: string;
  coupleNames: string;
  eventDate: string;
  activeInputDate: string;
  location: string;
  status: 'active' | 'archived';
  isDemoEvent?: boolean;
  ownerUid: string;
  sideLabels: EventSideLabels;
  itemUnits: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EventMember {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  assignedDesk: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GuestCategory {
  id: string;
  side: CategorySide;
  name: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Guest {
  id: string;
  fullName: string;
  fullNameLower: string;
  alias?: string;
  aliasLower?: string;
  address: string;
  attendanceStatus?: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  hasGivenGift: boolean;
  importBatchId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BuwuhanEntry {
  id: string;
  guestId: string;
  donorName: string;
  donorNameLower: string;
  donorAlias?: string;
  donorAliasLower?: string;
  donorAddress: string;
  attendanceStatus?: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  giftType: GiftType;
  amount: number;
  itemName: string;
  itemQty: number;
  itemUnit: string;
  estimatedValue: number;
  notes: string;
  isReturned?: boolean;
  returnedAt?: string;
  returnEvent?: string;
  returnNotes?: string;
  source: EntrySource;
  importBatchId?: string;
  entryDateKey: string;
  recordedByUid: string;
  recordedByUsername: string;
  recordedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CreateBuwuhanPayload {
  guestId: string;
  donorName: string;
  donorAlias: string;
  donorAddress: string;
  attendanceStatus: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  giftType: GiftType;
  amount: number;
  itemName: string;
  itemQty: number;
  itemUnit: string;
  estimatedValue: number;
  notes: string;
  entryDateKey: string;
}

export interface UpdateBuwuhanPayload {
  donorName: string;
  donorAlias: string;
  donorAddress: string;
  attendanceStatus: AttendanceStatus;
  side: GuestSide;
  categoryId: string;
  categoryName: string;
  giftType: GiftType;
  amount: number;
  itemName: string;
  itemQty: number;
  itemUnit: string;
  estimatedValue: number;
  notes: string;
  entryDateKey: string;
}

export interface UpdateReturnStatusPayload {
  isReturned: boolean;
  returnedAt: string;
  returnEvent: string;
  returnNotes: string;
}

export interface ImportBatch {
  id: string;
  targetType: ImportTargetType;
  fileName: string;
  totalRows: number;
  successCount: number;
  failedCount: number;
  status: 'completed' | 'rolled_back';
  importedByUid: string;
  importedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  action: ActivityLogAction;
  targetId: string;
  summaryText: string;
  actorUid: string;
  actorName: string;
  createdAt: Timestamp | null;
}
