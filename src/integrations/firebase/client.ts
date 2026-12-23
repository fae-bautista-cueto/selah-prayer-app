import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth, type User as FirebaseUser } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../../../firebase-applet-config.json";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;
let _db: Firestore | null = null;
let _connectionTested = false;

export const isFirebaseConfigured = Boolean(
  firebaseConfig?.apiKey && firebaseConfig?.projectId && firebaseConfig?.appId,
);

function ensureFirebaseInit(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  if (!_app) {
    _app = getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);
    _auth = getAuth(_app);
    _db = getFirestore(_app, firebaseConfig.firestoreDatabaseId);
    if (!_connectionTested) {
      _connectionTested = true;
      void testConnection(_db);
    }
  }
  return { app: _app, auth: _auth!, db: _db! };
}

async function testConnection(db: Firestore) {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

export function getFirebaseAuth(): Auth | null {
  return ensureFirebaseInit()?.auth ?? null;
}

export function getFirebaseDb(): Firestore | null {
  return ensureFirebaseInit()?.db ?? null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type FirebaseUserProfile = {
  uid: string;
  displayName: string;
  photoUrl: string;
  notifyPrayerCommitment: boolean;
  notifyEncouragement: boolean;
  notifyCircleActivity: boolean;
};

export type FirebasePrayerItem = {
  id: string;
  message: string;
  category: string | null;
  anonymous: boolean;
  openToConnect: boolean;
  created_at: string;
  user_id: string | null;
  ownerId: string | null;
  lat: number | null;
  lng: number | null;
  status: "open" | "answered" | "removed";
  prayCount: number;
};

export type FirebaseEncouragementItem = {
  id: string;
  body: string;
  created_at: string;
  status: "pending" | "approved" | "declined";
  approved_at: string | null;
  from: string | null;
};

export type FirebaseConnectItem = {
  id: string;
  created_at: string;
  status: "pending" | "accepted" | "declined";
  from: string | null;
};

export type FirebasePrayerCommitment = {
  prayerId: string;
  days: 1 | 3 | 7;
  dailyReminder: boolean;
  prayerMessage: string;
  prayerCategory: string | null;
  createdAt: string;
};

function sanitizeString(value: string | null | undefined, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
}

export function sanitizeHttpsUrl(value: string | null | undefined, maxLen = 500): string {
  const clean = sanitizeString(value, maxLen);
  if (!clean) return "";
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== "https:") return "";
    return clean;
  } catch {
    return "";
  }
}

function coarseCoord(v: number | null | undefined): number | undefined {
  if (v === null || v === undefined || !Number.isFinite(v)) return undefined;
  return Math.round(v * 100) / 100;
}

export async function ensureFirebaseUserProfile(
  fbUser: FirebaseUser,
  preferredDisplayName?: string,
): Promise<FirebaseUserProfile | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const path = `users/${fbUser.uid}`;
  const ref = doc(db, "users", fbUser.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const existingName = typeof data.displayName === "string" ? data.displayName : "";
      const nextName = sanitizeString(preferredDisplayName, 60);
      if (nextName && !existingName) {
        try {
          await updateDoc(ref, {
            displayName: nextName,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
        return {
          uid: fbUser.uid,
          displayName: nextName,
          photoUrl: sanitizeHttpsUrl(typeof data.photoUrl === "string" ? data.photoUrl : "", 500),
          notifyPrayerCommitment: Boolean(data.notifyPrayerCommitment ?? true),
          notifyEncouragement: Boolean(data.notifyEncouragement ?? true),
          notifyCircleActivity: Boolean(data.notifyCircleActivity ?? true),
        };
      }
      return {
        uid: fbUser.uid,
        displayName: existingName,
        photoUrl: sanitizeHttpsUrl(typeof data.photoUrl === "string" ? data.photoUrl : "", 500),
        notifyPrayerCommitment: Boolean(data.notifyPrayerCommitment ?? true),
        notifyEncouragement: Boolean(data.notifyEncouragement ?? true),
        notifyCircleActivity: Boolean(data.notifyCircleActivity ?? true),
      };
    }

    const displayName = sanitizeString(preferredDisplayName || fbUser.displayName, 60);
    const photoUrl = sanitizeHttpsUrl(fbUser.photoURL, 500);
    await setDoc(ref, {
      uid: fbUser.uid,
      displayName,
      photoUrl,
      notifyPrayerCommitment: true,
      notifyEncouragement: true,
      notifyCircleActivity: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      uid: fbUser.uid,
      displayName,
      photoUrl,
      notifyPrayerCommitment: true,
      notifyEncouragement: true,
      notifyCircleActivity: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getFirebaseUserProfile(uid: string): Promise<FirebaseUserProfile | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid,
      displayName: typeof data.displayName === "string" ? data.displayName : "",
      photoUrl: sanitizeHttpsUrl(typeof data.photoUrl === "string" ? data.photoUrl : "", 500),
      notifyPrayerCommitment: Boolean(data.notifyPrayerCommitment ?? true),
      notifyEncouragement: Boolean(data.notifyEncouragement ?? true),
      notifyCircleActivity: Boolean(data.notifyCircleActivity ?? true),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateFirebaseUserIdentity(
  uid: string,
  patch: { displayName?: string; photoUrl?: string },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `users/${uid}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) {
    updateData.displayName = sanitizeString(patch.displayName, 60);
  }
  if (patch.photoUrl !== undefined) {
    updateData.photoUrl = sanitizeHttpsUrl(patch.photoUrl, 500);
  }
  try {
    await updateDoc(doc(db, "users", uid), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateFirebaseNotifPrefs(
  uid: string,
  prefs: {
    notify_prayer_commitment: boolean;
    notify_encouragement: boolean;
    notify_circle_activity: boolean;
  },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      notifyPrayerCommitment: Boolean(prefs.notify_prayer_commitment),
      notifyEncouragement: Boolean(prefs.notify_encouragement),
      notifyCircleActivity: Boolean(prefs.notify_circle_activity),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getFirebaseUserStats(uid: string) {
  const db = getFirebaseDb();
  if (!db) {
    return {
      prayersRequested: 0,
      prayersAnswered: 0,
      prayersOffered: 0,
      journalEntries: 0,
      versesSaved: 0,
      circlesJoined: 0,
      prayedForOthers: 0,
      prayedForMe: 0,
    };
  }
  const path = "prayer_requests";
  try {
    const [prayersSnap, commitmentsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, path),
          where("ownerId", "==", uid),
          where("status", "in", ["open", "answered"]),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, "users", uid, "prayer_commitments"),
          where("userId", "==", uid),
          limit(200),
        ),
      ).catch(() => null),
    ]);
    let answered = 0;
    let prayedForMe = 0;
    for (const d of prayersSnap.docs) {
      const data = d.data();
      if (data.status === "answered") answered += 1;
      if (typeof data.prayCount === "number") prayedForMe += data.prayCount;
    }
    const committedCount = commitmentsSnap?.size ?? 0;
    return {
      prayersRequested: prayersSnap.size,
      prayersAnswered: answered,
      prayersOffered: committedCount,
      journalEntries: 0,
      versesSaved: 0,
      circlesJoined: 0,
      prayedForOthers: committedCount,
      prayedForMe,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listFirebasePrayers(currentUid: string): Promise<FirebasePrayerItem[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const path = "prayer_requests";
  try {
    const q = query(
      collection(db, path),
      where("status", "in", ["open", "answered"]),
      orderBy("createdAt", "desc"),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt = data.createdAt as Timestamp | undefined;
      const isAnon = Boolean(data.anonymous);
      const ownerId = typeof data.ownerId === "string" ? data.ownerId : null;
      return {
        id: d.id,
        message: typeof data.message === "string" ? data.message : "",
        category: typeof data.category === "string" && data.category ? data.category : null,
        anonymous: isAnon,
        openToConnect: !isAnon && Boolean(data.openToConnect),
        created_at: createdAt?.toDate ? createdAt.toDate().toISOString() : new Date().toISOString(),
        user_id: isAnon && ownerId !== currentUid ? null : ownerId,
        ownerId,
        lat: typeof data.lat === "number" ? data.lat : null,
        lng: typeof data.lng === "number" ? data.lng : null,
        status: data.status === "answered" ? "answered" : "open",
        prayCount: typeof data.prayCount === "number" ? data.prayCount : 0,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createFirebasePrayer(
  uid: string,
  input: {
    message: string;
    anonymous: boolean;
    openToConnect?: boolean;
    category?: string;
    lat?: number;
    lng?: number;
  },
): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = "prayer_requests";
  const message = sanitizeString(input.message, 1000);
  if (!message) throw new Error("Please enter a prayer request.");

  const anonymous = Boolean(input.anonymous);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    message,
    category: sanitizeString(input.category, 64),
    anonymous,
    openToConnect: anonymous ? false : Boolean(input.openToConnect),
    status: "open",
    prayCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const lat = coarseCoord(input.lat);
  const lng = coarseCoord(input.lng);
  if (
    lat !== undefined &&
    lng !== undefined &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    payload.lat = lat;
    payload.lng = lng;
  }

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFirebasePrayer(
  prayerId: string,
  patch: { message?: string; category?: string; openToConnect?: boolean },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.message !== undefined) {
    const clean = sanitizeString(patch.message, 1000);
    if (!clean) throw new Error("Prayer message cannot be empty.");
    updateData.message = clean;
  }
  if (patch.category !== undefined) {
    updateData.category = sanitizeString(patch.category, 64);
  }
  if (patch.openToConnect !== undefined) {
    updateData.openToConnect = Boolean(patch.openToConnect);
  }
  try {
    await updateDoc(doc(db, "prayer_requests", prayerId), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function offerFirebasePrayer(prayerId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}`;
  try {
    await updateDoc(doc(db, "prayer_requests", prayerId), {
      prayCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markFirebasePrayerAnswered(prayerId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}`;
  try {
    await updateDoc(doc(db, "prayer_requests", prayerId), {
      status: "answered",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeFirebasePrayer(prayerId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}`;
  try {
    await deleteDoc(doc(db, "prayer_requests", prayerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function sendFirebaseEncouragement(input: {
  prayerId: string;
  prayerOwnerId: string;
  senderId: string;
  senderName?: string | null;
  body: string;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const cleanBody = sanitizeString(input.body, 500);
  if (!cleanBody) throw new Error("Please write or choose an encouragement.");
  const path = `prayer_requests/${input.prayerId}/encouragements`;
  try {
    const ref = await addDoc(collection(db, "prayer_requests", input.prayerId, "encouragements"), {
      prayerId: input.prayerId,
      prayerOwnerId: input.prayerOwnerId,
      senderId: input.senderId,
      senderName: sanitizeString(input.senderName, 60),
      body: cleanBody,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function decideFirebaseEncouragement(
  prayerId: string,
  encouragementId: string,
  decision: "approved" | "declined",
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}/encouragements/${encouragementId}`;
  try {
    await updateDoc(doc(db, "prayer_requests", prayerId, "encouragements", encouragementId), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendFirebaseConnectRequest(input: {
  prayerId: string;
  prayerOwnerId: string;
  requesterId: string;
  requesterName?: string | null;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${input.prayerId}/connect_requests`;
  try {
    const ref = await addDoc(collection(db, "prayer_requests", input.prayerId, "connect_requests"), {
      prayerId: input.prayerId,
      prayerOwnerId: input.prayerOwnerId,
      requesterId: input.requesterId,
      requesterName: sanitizeString(input.requesterName, 60),
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function decideFirebaseConnectRequest(
  prayerId: string,
  connectId: string,
  decision: "accepted" | "declined",
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}/connect_requests/${connectId}`;
  try {
    await updateDoc(doc(db, "prayer_requests", prayerId, "connect_requests", connectId), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listFirebaseReceivedForPrayer(prayerId: string, ownerUid: string) {
  const db = getFirebaseDb();
  if (!db) {
    return {
      prayCount: 0,
      lastPrayedAt: null as string | null,
      pending: [] as FirebaseEncouragementItem[],
      approved: [] as FirebaseEncouragementItem[],
      connects: [] as FirebaseConnectItem[],
      acceptedConnects: [] as FirebaseConnectItem[],
    };
  }
  const path = `prayer_requests/${prayerId}`;
  try {
    const [prayerSnap, encSnap, connSnap] = await Promise.all([
      getDoc(doc(db, "prayer_requests", prayerId)),
      getDocs(
        query(
          collection(db, "prayer_requests", prayerId, "encouragements"),
          where("prayerOwnerId", "==", ownerUid),
          limit(100),
        ),
      ),
      getDocs(
        query(
          collection(db, "prayer_requests", prayerId, "connect_requests"),
          where("prayerOwnerId", "==", ownerUid),
          limit(50),
        ),
      ),
    ]);

    const prayData = prayerSnap.exists() ? prayerSnap.data() : {};
    const prayCount = typeof prayData.prayCount === "number" ? prayData.prayCount : 0;

    const encouragements: FirebaseEncouragementItem[] = encSnap.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          body: typeof data.body === "string" ? data.body : "",
          created_at: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
          status:
            data.status === "approved" || data.status === "declined" ? data.status : "pending",
          approved_at: null,
          from: typeof data.senderName === "string" && data.senderName ? data.senderName : null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const connectsAll: FirebaseConnectItem[] = connSnap.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          created_at: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
          status:
            data.status === "accepted" || data.status === "declined" ? data.status : "pending",
          from:
            typeof data.requesterName === "string" && data.requesterName
              ? data.requesterName
              : null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    return {
      prayCount,
      lastPrayedAt: null as string | null,
      pending: encouragements.filter((e) => e.status === "pending"),
      approved: encouragements.filter((e) => e.status === "approved"),
      connects: connectsAll.filter((c) => c.status === "pending"),
      acceptedConnects: connectsAll.filter((c) => c.status === "accepted"),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listFirebasePrayerCommitments(
  uid: string,
): Promise<FirebasePrayerCommitment[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const path = `users/${uid}/prayer_commitments`;
  try {
    const snap = await getDocs(
      query(
        collection(db, "users", uid, "prayer_commitments"),
        where("userId", "==", uid),
        limit(100),
      ),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const created = data.createdAt as Timestamp | undefined;
      const days: 1 | 3 | 7 = data.days === 1 || data.days === 7 ? data.days : 3;
      return {
        prayerId: typeof data.prayerId === "string" ? data.prayerId : d.id,
        days,
        dailyReminder: Boolean(data.dailyReminder),
        prayerMessage: typeof data.prayerMessage === "string" ? data.prayerMessage : "",
        prayerCategory:
          typeof data.prayerCategory === "string" && data.prayerCategory
            ? data.prayerCategory
            : null,
        createdAt: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function commitFirebasePrayer(
  uid: string,
  input: {
    prayerId: string;
    days: 1 | 3 | 7;
    dailyReminder: boolean;
    prayerMessage: string;
    prayerCategory?: string | null;
  },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `users/${uid}/prayer_commitments/${input.prayerId}`;
  const ref = doc(db, "users", uid, "prayer_commitments", input.prayerId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        days: input.days,
        dailyReminder: Boolean(input.dailyReminder),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        prayerId: input.prayerId,
        days: input.days,
        dailyReminder: Boolean(input.dailyReminder),
        prayerMessage: sanitizeString(input.prayerMessage, 1000) || "Prayer request",
        prayerCategory: sanitizeString(input.prayerCategory, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeFirebasePrayerCommitment(
  uid: string,
  prayerId: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `users/${uid}/prayer_commitments/${prayerId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "prayer_commitments", prayerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitFirebaseFeedback(
  uid: string,
  category: "bug" | "feature" | "content" | "other",
  body: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const cleanBody = sanitizeString(body, 2000);
  if (cleanBody.length < 3) throw new Error("Please write a few words first.");
  const path = "feedback";
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      category,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export type FirebaseReportTargetType = "prayer" | "connect_request";
export type FirebaseReportReason = "spam" | "inappropriate" | "safety" | "other";

export type FirebaseHiddenItem = {
  targetType: FirebaseReportTargetType;
  targetId: string;
  createdAt: string;
};

function sanitizeSafeId(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100);
}

export async function submitFirebaseReport(input: {
  reporterId: string;
  targetType: FirebaseReportTargetType;
  targetId: string;
  reason: FirebaseReportReason;
  note?: string | null;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const targetId = sanitizeSafeId(input.targetId);
  if (!targetId) throw new Error("Invalid report target.");
  const path = "reports";
  try {
    const ref = await addDoc(collection(db, path), {
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId,
      reason: input.reason,
      note: sanitizeString(input.note, 500),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listFirebaseHiddenItems(uid: string): Promise<FirebaseHiddenItem[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const path = `users/${uid}/hidden_items`;
  try {
    const snap = await getDocs(
      query(collection(db, "users", uid, "hidden_items"), where("userId", "==", uid), limit(200)),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt as Timestamp | undefined;
        const targetType: FirebaseReportTargetType =
          data.targetType === "connect_request" ? "connect_request" : "prayer";
        const targetId = typeof data.targetId === "string" ? data.targetId : "";
        return {
          targetType,
          targetId,
          createdAt: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
        };
      })
      .filter((item) => Boolean(item.targetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function hideFirebaseItem(
  uid: string,
  input: { targetType: FirebaseReportTargetType; targetId: string },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const targetId = sanitizeSafeId(input.targetId);
  if (!targetId) return;
  const hiddenId = `${input.targetType}_${targetId}`.slice(0, 128);
  const path = `users/${uid}/hidden_items/${hiddenId}`;
  const ref = doc(db, "users", uid, "hidden_items", hiddenId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      userId: uid,
      targetType: input.targetType,
      targetId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFirebaseUserData(uid: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;

  try {
    const prayersSnap = await getDocs(
      query(
        collection(db, "prayer_requests"),
        where("ownerId", "==", uid),
        where("status", "in", ["open", "answered"]),
        limit(200),
      ),
    );
    await Promise.all(prayersSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "prayer_requests");
  }

  try {
    const commitSnap = await getDocs(
      query(
        collection(db, "users", uid, "prayer_commitments"),
        where("userId", "==", uid),
        limit(200),
      ),
    );
    await Promise.all(commitSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/prayer_commitments`);
  }

  try {
    const hiddenSnap = await getDocs(
      query(collection(db, "users", uid, "hidden_items"), where("userId", "==", uid), limit(200)),
    );
    await Promise.all(hiddenSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/hidden_items`);
  }

  try {
    const fbSnap = await getDocs(
      query(collection(db, "feedback"), where("userId", "==", uid), limit(200)),
    );
    await Promise.all(fbSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "feedback");
  }

  try {
    await deleteDoc(doc(db, "users", uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
