import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth, type User as FirebaseUser } from "firebase/auth";
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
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
  introNote: string | null;
};

export type FirebaseConnectMessage = {
  id: string;
  connectId: string;
  senderId: string;
  body: string;
  createdAt: string;
  isMine: boolean;
};

export type FirebasePeerActivePrayer = {
  id: string;
  message: string;
  category: string | null;
  status: "open" | "answered" | "removed";
  createdAt: string;
};

export type FirebaseConnectionItem = {
  id: string;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "sent";
  createdAt: string;
  requestId: string | null;
  prayerMessage: string | null;
  prayerCategory: string | null;
  prayerStatus: "open" | "answered" | "removed" | null;
  peerName: string;
  peerAvatarUrl: string | null;
  introNote: string | null;
  messages: FirebaseConnectMessage[];
  peerActivePrayers: FirebasePeerActivePrayer[];
};

export type FirebaseConnectionsResult = {
  incoming: FirebaseConnectionItem[];
  sent: FirebaseConnectionItem[];
  connected: FirebaseConnectionItem[];
  byPrayerId: Record<string, "pending" | "accepted">;
};

export type FirebasePrayerCommitment = {
  prayerId: string;
  days: 1 | 3 | 7;
  dailyReminder: boolean;
  prayerMessage: string;
  prayerCategory: string | null;
  createdAt: string;
};

export type FirebaseSavedBookmark = {
  id: string;
  reference: string;
  book: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  text: string;
  translationId: string;
  translationName: string;
  savedAt: string;
  contextNote?: string;
  searchQuery?: string;
};

const TRUSTED_AVATAR_URL_RE =
  /^https:\/\/(lh[a-zA-Z0-9_-]*\.googleusercontent\.com|firebasestorage\.googleapis\.com)\/[^\s]+$/;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]+/g;
// eslint-disable-next-line no-control-regex
const MULTILINE_CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g;

function sanitizeString(value: string | null | undefined, maxLen: number): string {
  return (value ?? "").replace(MULTILINE_CONTROL_CHARS_RE, "").trim().slice(0, maxLen).trim();
}

function sanitizeSingleLineString(value: string | null | undefined, maxLen: number): string {
  return (value ?? "").replace(CONTROL_CHARS_RE, " ").trim().slice(0, maxLen).trim();
}

export function sanitizeDisplayName(
  value: string | null | undefined,
  fallback = "Selah Member",
): string {
  const cleaned = (value ?? "").replace(CONTROL_CHARS_RE, " ").trim().slice(0, 60).trim();
  if (cleaned.length >= 1) return cleaned;
  return fallback;
}

export function isValidTargetPath(path: string | null | undefined): boolean {
  if (typeof path !== "string") return false;
  if (path.length < 1 || path.length > 200) return false;
  // eslint-disable-next-line no-control-regex
  return path === "/" || /^\/[^/\s\x00-\x1F\x7F][^\x00-\x1F\x7F]*$/.test(path);
}

export function sanitizeHttpsUrl(value: string | null | undefined, maxLen = 500): string {
  const clean = sanitizeString(value, maxLen);
  if (!clean) return "";
  if (clean.length > maxLen || /\s/.test(clean)) return "";
  if (!TRUSTED_AVATAR_URL_RE.test(clean)) return "";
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

async function resolveCanonicalSafeProfile(
  db: Firestore,
  uid: string,
  fallbackName?: string | null,
  fallbackAvatarUrl?: string | null,
): Promise<{ displayName: string; photoUrl: string }> {
  const authUser = getFirebaseAuth()?.currentUser;
  const authPhoto = authUser?.uid === uid ? authUser.photoURL : null;
  const authName =
    authUser?.uid === uid
      ? authUser.displayName || authUser.email?.split("@")[0] || null
      : null;

  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists()) {
      const data = snap.data();
      const storedName =
        typeof data?.displayName === "string" ? sanitizeDisplayName(data.displayName, "") : "";
      const storedPhoto =
        typeof data?.photoUrl === "string" ? sanitizeHttpsUrl(data.photoUrl, 500) : "";
      return {
        displayName: storedName || sanitizeDisplayName(fallbackName || authName, "Selah Member"),
        photoUrl: storedPhoto || sanitizeHttpsUrl(fallbackAvatarUrl || authPhoto, 500),
      };
    }
  } catch {
    // Fall back to sanitized input if profile lookup fails.
  }

  return {
    displayName: sanitizeDisplayName(fallbackName || authName, "Selah Member"),
    photoUrl: sanitizeHttpsUrl(fallbackAvatarUrl || authPhoto, 500),
  };
}

async function resolveCanonicalSenderName(
  db: Firestore,
  uid: string,
  fallbackName?: string | null,
): Promise<string> {
  const profile = await resolveCanonicalSafeProfile(db, uid, fallbackName);
  return profile.displayName;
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
      const existingName =
        typeof data.displayName === "string" ? sanitizeDisplayName(data.displayName, "") : "";
      const nextName = sanitizeDisplayName(
        preferredDisplayName || fbUser.displayName || fbUser.email?.split("@")[0],
        "Selah Member",
      );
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

    const displayName = sanitizeDisplayName(
      preferredDisplayName || fbUser.displayName || fbUser.email?.split("@")[0],
      "Selah Member",
    );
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
    const cleanName = sanitizeDisplayName(patch.displayName, "");
    if (!cleanName) {
      throw new Error("Please enter a display name.");
    }
    updateData.displayName = cleanName;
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
    const [prayersSnap, commitmentsSnap, bookmarksSnap] = await Promise.all([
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
      getDocs(
        query(collection(db, "users", uid, "bookmarks"), where("userId", "==", uid), limit(200)),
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
    const bookmarksCount = bookmarksSnap?.size ?? 0;
    return {
      prayersRequested: prayersSnap.size,
      prayersAnswered: answered,
      prayersOffered: committedCount,
      journalEntries: 0,
      versesSaved: bookmarksCount,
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
    category: sanitizeSingleLineString(input.category, 64),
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
    updateData.category = sanitizeSingleLineString(patch.category, 64);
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

export type OfferFirebasePrayerResult = {
  status: "prayed" | "already_prayed" | "own_prayer";
};

export async function offerFirebasePrayer(
  prayerId: string,
  uid?: string,
): Promise<OfferFirebasePrayerResult> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const currentUid = uid || getFirebaseAuth()?.currentUser?.uid;
  if (!currentUid) throw new Error("Please sign in to offer a prayer.");

  const path = `prayer_requests/${prayerId}`;
  const prayerRef = doc(db, "prayer_requests", prayerId);
  const receiptRef = doc(db, "prayer_requests", prayerId, "prays", currentUid);

  try {
    return await runTransaction<OfferFirebasePrayerResult>(db, async (tx) => {
      const [prayerSnap, receiptSnap] = await Promise.all([
        tx.get(prayerRef),
        tx.get(receiptRef),
      ]);

      if (!prayerSnap.exists()) {
        throw new Error("This prayer is no longer available.");
      }

      const prayerData = prayerSnap.data();
      if (prayerData.ownerId === currentUid) {
        return { status: "own_prayer" };
      }

      if (receiptSnap.exists()) {
        return { status: "already_prayed" };
      }

      if (prayerData.status === "answered") {
        throw new Error("This prayer has already been marked as answered.");
      }

      tx.set(receiptRef, {
        userId: currentUid,
        createdAt: serverTimestamp(),
      });
      tx.update(prayerRef, {
        prayCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      return { status: "prayed" };
    });
  } catch (err) {
    // Handle race where a concurrent tab already created the pray receipt
    try {
      const receiptSnap = await getDoc(receiptRef);
      if (receiptSnap.exists()) {
        return { status: "already_prayed" };
      }
    } catch {
      // Ignore secondary lookup failure and propagate the original error.
    }
    if (
      err instanceof Error &&
      (err.message === "This prayer is no longer available." ||
        err.message === "This prayer has already been marked as answered.")
    ) {
      throw err;
    }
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
  const canonicalSenderName = await resolveCanonicalSenderName(
    db,
    input.senderId,
    input.senderName,
  );
  const path = `prayer_requests/${input.prayerId}/encouragements`;
  try {
    const ref = await addDoc(collection(db, "prayer_requests", input.prayerId, "encouragements"), {
      prayerId: input.prayerId,
      prayerOwnerId: input.prayerOwnerId,
      senderId: input.senderId,
      senderName: canonicalSenderName,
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
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!currentUid) throw new Error("You need to be signed in to review encouragements.");
  const path = `prayer_requests/${prayerId}/encouragements/${encouragementId}`;
  const ref = doc(db, "prayer_requests", prayerId, "encouragements", encouragementId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error("Encouragement not found.");
      }
      const data = snap.data();
      if (data.prayerOwnerId !== currentUid) {
        throw new Error("Only the prayer owner can review this encouragement.");
      }
      if (data.status === "approved") {
        throw new Error("Approved encouragements cannot be changed back to pending or declined.");
      }
      if (data.status !== "pending") {
        throw new Error("This encouragement has already been decided.");
      }
      tx.update(ref, {
        status: decision,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes("cannot be changed") ||
        err.message.includes("already been decided") ||
        err.message.includes("Only the prayer owner") ||
        err.message.includes("Encouragement not found"))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendFirebaseConnectRequest(input: {
  prayerId: string;
  prayerOwnerId: string;
  requesterId: string;
  requesterName?: string | null;
  requesterAvatarUrl?: string | null;
  note?: string | null;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const profile = await resolveCanonicalSafeProfile(
    db,
    input.requesterId,
    input.requesterName,
    input.requesterAvatarUrl,
  );
  const cleanNote = sanitizeString(input.note, 300);
  const path = `prayer_requests/${input.prayerId}/connect_requests`;
  const payload: Record<string, unknown> = {
    prayerId: input.prayerId,
    prayerOwnerId: input.prayerOwnerId,
    requesterId: input.requesterId,
    requesterName: profile.displayName,
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (profile.photoUrl) {
    payload.requesterAvatarUrl = profile.photoUrl;
  }
  if (cleanNote) {
    payload.introNote = cleanNote;
  }
  try {
    const ref = await addDoc(
      collection(db, "prayer_requests", input.prayerId, "connect_requests"),
      payload,
    );
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function decideFirebaseConnectRequest(
  prayerId: string,
  connectId: string,
  decision: "accepted" | "declined",
  ownerUid?: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}/connect_requests/${connectId}`;
  try {
    if (decision === "accepted") {
      const uid = ownerUid || getFirebaseAuth()?.currentUser?.uid;
      if (!uid) throw new Error("Sign in to accept a connection.");
      const ownerProfile = await resolveCanonicalSafeProfile(db, uid);
      const patch: Record<string, unknown> = {
        status: "accepted",
        prayerOwnerName: ownerProfile.displayName,
        updatedAt: serverTimestamp(),
      };
      if (ownerProfile.photoUrl) {
        patch.prayerOwnerAvatarUrl = ownerProfile.photoUrl;
      }
      await updateDoc(doc(db, "prayer_requests", prayerId, "connect_requests", connectId), patch);
      return;
    }

    await updateDoc(doc(db, "prayer_requests", prayerId, "connect_requests", connectId), {
      status: "declined",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function deleteFirebaseConnectMessages(
  db: Firestore,
  prayerId: string,
  connectId: string,
): Promise<void> {
  const msgSnap = await getDocs(
    query(
      collection(db, "prayer_requests", prayerId, "connect_requests", connectId, "messages"),
      where("prayerId", "==", prayerId),
      where("connectId", "==", connectId),
      limit(200),
    ),
  );
  if (msgSnap.empty) return;
  await Promise.all(msgSnap.docs.map((d) => deleteDoc(d.ref)));
}

export async function withdrawFirebaseConnectRequest(
  prayerId: string,
  connectId: string,
): Promise<{ requestId: string }> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}/connect_requests/${connectId}`;
  try {
    await deleteDoc(doc(db, "prayer_requests", prayerId, "connect_requests", connectId));
    return { requestId: prayerId };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function removeFirebaseConnection(
  prayerId: string,
  connectId: string,
): Promise<{ requestId: string }> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = `prayer_requests/${prayerId}/connect_requests/${connectId}`;
  try {
    await deleteFirebaseConnectMessages(db, prayerId, connectId).catch(() => {});
    await deleteDoc(doc(db, "prayer_requests", prayerId, "connect_requests", connectId));
    return { requestId: prayerId };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listFirebaseConnectMessages(
  prayerId: string,
  connectId: string,
  currentUid: string,
): Promise<FirebaseConnectMessage[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const path = `prayer_requests/${prayerId}/connect_requests/${connectId}/messages`;
  try {
    const snap = await getDocs(
      query(
        collection(db, "prayer_requests", prayerId, "connect_requests", connectId, "messages"),
        where("prayerId", "==", prayerId),
        where("connectId", "==", connectId),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt as Timestamp | undefined;
        const senderId = typeof data.senderId === "string" ? data.senderId : "";
        return {
          id: d.id,
          connectId,
          senderId,
          body: typeof data.body === "string" ? data.body : "",
          createdAt: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
          isMine: senderId === currentUid,
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function sendFirebaseConnectMessage(input: {
  prayerId: string;
  connectId: string;
  senderId: string;
  senderName?: string | null;
  body: string;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const cleanBody = sanitizeString(input.body, 500);
  if (!cleanBody) throw new Error("Please write a short note first.");
  const canonicalSenderName = await resolveCanonicalSenderName(
    db,
    input.senderId,
    input.senderName,
  );
  const path = `prayer_requests/${input.prayerId}/connect_requests/${input.connectId}/messages`;
  try {
    const ref = await addDoc(
      collection(
        db,
        "prayer_requests",
        input.prayerId,
        "connect_requests",
        input.connectId,
        "messages",
      ),
      {
        prayerId: input.prayerId,
        connectId: input.connectId,
        senderId: input.senderId,
        senderName: canonicalSenderName,
        body: cleanBody,
        createdAt: serverTimestamp(),
      },
    );
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

type RawFirebaseConnectDoc = {
  id: string;
  prayerId: string;
  prayerOwnerId: string;
  requesterId: string;
  requesterName: string;
  requesterAvatarUrl: string | null;
  prayerOwnerName: string | null;
  prayerOwnerAvatarUrl: string | null;
  introNote: string | null;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
};

function parseRawConnectDoc(id: string, data: Record<string, unknown>): RawFirebaseConnectDoc | null {
  const prayerId = typeof data.prayerId === "string" ? data.prayerId : "";
  const prayerOwnerId = typeof data.prayerOwnerId === "string" ? data.prayerOwnerId : "";
  const requesterId = typeof data.requesterId === "string" ? data.requesterId : "";
  if (!prayerId || !prayerOwnerId || !requesterId) return null;

  const created = data.createdAt as Timestamp | undefined;
  const status =
    data.status === "accepted" || data.status === "declined" ? data.status : "pending";
  const reqAvatar =
    typeof data.requesterAvatarUrl === "string"
      ? sanitizeHttpsUrl(data.requesterAvatarUrl, 500) || null
      : null;
  const ownerAvatar =
    typeof data.prayerOwnerAvatarUrl === "string"
      ? sanitizeHttpsUrl(data.prayerOwnerAvatarUrl, 500) || null
      : null;
  const introNote =
    typeof data.introNote === "string" && data.introNote.trim() ? data.introNote.trim() : null;

  return {
    id,
    prayerId,
    prayerOwnerId,
    requesterId,
    requesterName:
      typeof data.requesterName === "string" && data.requesterName.trim()
        ? data.requesterName.trim()
        : "Fellow believer",
    requesterAvatarUrl: reqAvatar,
    prayerOwnerName:
      typeof data.prayerOwnerName === "string" && data.prayerOwnerName.trim()
        ? data.prayerOwnerName.trim()
        : null,
    prayerOwnerAvatarUrl: ownerAvatar,
    introNote,
    status,
    createdAt: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
  };
}

export async function listFirebaseConnections(userId: string): Promise<FirebaseConnectionsResult> {
  const db = getFirebaseDb();
  if (!db) {
    return { incoming: [], sent: [], connected: [], byPrayerId: {} };
  }

  const rawByKey = new Map<string, RawFirebaseConnectDoc>();

  const [sentSnap, incomingSnap] = await Promise.all([
    getDocs(
      query(
        collectionGroup(db, "connect_requests"),
        where("requesterId", "==", userId),
        limit(100),
      ),
    ).catch((err) => {
      console.warn(
        "[Selah] Firestore collectionGroup(connect_requests) query for requesterId failed (ensure firestore.indexes.json collection-group index is deployed):",
        err instanceof Error ? err.message : String(err),
      );
      return null;
    }),
    getDocs(
      query(
        collectionGroup(db, "connect_requests"),
        where("prayerOwnerId", "==", userId),
        limit(100),
      ),
    ).catch((err) => {
      console.warn(
        "[Selah] Firestore collectionGroup(connect_requests) query for prayerOwnerId failed; falling back to per-prayer scan:",
        err instanceof Error ? err.message : String(err),
      );
      return null;
    }),
  ]);

  if (sentSnap) {
    for (const d of sentSnap.docs) {
      const parsed = parseRawConnectDoc(d.id, d.data());
      if (parsed && parsed.status !== "declined") {
        rawByKey.set(`${parsed.prayerId}/${parsed.id}`, parsed);
      }
    }
  }

  if (incomingSnap) {
    for (const d of incomingSnap.docs) {
      const parsed = parseRawConnectDoc(d.id, d.data());
      if (parsed && parsed.status !== "declined") {
        rawByKey.set(`${parsed.prayerId}/${parsed.id}`, parsed);
      }
    }
  } else {
    // Graceful fallback if collectionGroup index for prayerOwnerId is still building
    const ownPrayers = (await listFirebasePrayers(userId).catch(() => []))
      .filter((p) => p.ownerId === userId)
      .slice(0, 25);
    await Promise.all(
      ownPrayers.map(async (prayer) => {
        const snap = await getDocs(
          query(
            collection(db, "prayer_requests", prayer.id, "connect_requests"),
            where("prayerOwnerId", "==", userId),
            limit(50),
          ),
        ).catch(() => null);
        if (!snap) return;
        for (const d of snap.docs) {
          const parsed = parseRawConnectDoc(d.id, d.data());
          if (parsed && parsed.status !== "declined") {
            rawByKey.set(`${parsed.prayerId}/${parsed.id}`, parsed);
          }
        }
      }),
    );
  }

  const rawRows = Array.from(rawByKey.values());
  if (rawRows.length === 0) {
    return { incoming: [], sent: [], connected: [], byPrayerId: {} };
  }

  // 1. Fetch parent prayer context for every unique prayerId
  const uniquePrayerIds = Array.from(new Set(rawRows.map((r) => r.prayerId)));
  const prayerMap = new Map<
    string,
    { message: string; category: string | null; status: "open" | "answered" | "removed" }
  >();
  await Promise.all(
    uniquePrayerIds.map(async (pid) => {
      const snap = await getDoc(doc(db, "prayer_requests", pid)).catch(() => null);
      if (!snap?.exists()) return;
      const data = snap.data();
      prayerMap.set(pid, {
        message: typeof data.message === "string" ? data.message : "",
        category: typeof data.category === "string" && data.category ? data.category : null,
        status: data.status === "answered" ? "answered" : "open",
      });
    }),
  );

  // 2. For accepted connections, load quiet notes & peer's open non-anonymous prayers
  const acceptedRows = rawRows.filter((r) => r.status === "accepted");
  const messagesByKey = new Map<string, FirebaseConnectMessage[]>();
  const uniquePeerUids = new Set<string>();

  await Promise.all(
    acceptedRows.map(async (row) => {
      const peerUid = row.prayerOwnerId === userId ? row.requesterId : row.prayerOwnerId;
      uniquePeerUids.add(peerUid);
      const msgs = await listFirebaseConnectMessages(row.prayerId, row.id, userId).catch(
        () => [] as FirebaseConnectMessage[],
      );
      messagesByKey.set(`${row.prayerId}/${row.id}`, msgs);
    }),
  );

  const peerPrayersByUid = new Map<string, FirebasePeerActivePrayer[]>();
  await Promise.all(
    Array.from(uniquePeerUids).map(async (peerUid) => {
      const snap = await getDocs(
        query(
          collection(db, "prayer_requests"),
          where("ownerId", "==", peerUid),
          where("status", "==", "open"),
          limit(20),
        ),
      ).catch(() => null);
      if (!snap) {
        peerPrayersByUid.set(peerUid, []);
        return;
      }
      const active: FirebasePeerActivePrayer[] = snap.docs
        .map((d): FirebasePeerActivePrayer | null => {
          const data = d.data();
          if (data.anonymous === true) return null;
          const created = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            message: typeof data.message === "string" ? data.message : "",
            category: typeof data.category === "string" && data.category ? data.category : null,
            status: "open",
            createdAt: created?.toDate ? created.toDate().toISOString() : new Date().toISOString(),
          };
        })
        .filter((p): p is FirebasePeerActivePrayer => Boolean(p && p.message))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5);
      peerPrayersByUid.set(peerUid, active);
    }),
  );

  // 3. Assemble incoming, sent, connected, and byPrayerId
  const incoming: FirebaseConnectionItem[] = [];
  const sent: FirebaseConnectionItem[] = [];
  const connected: FirebaseConnectionItem[] = [];
  const byPrayerId: Record<string, "pending" | "accepted"> = {};

  for (const row of rawRows) {
    const isIncoming = row.prayerOwnerId === userId;
    const direction: "incoming" | "sent" = isIncoming ? "incoming" : "sent";
    const peerUid = isIncoming ? row.requesterId : row.prayerOwnerId;
    const prayer = prayerMap.get(row.prayerId);

    if (row.status === "accepted") {
      byPrayerId[row.prayerId] = "accepted";
      const peerName = isIncoming
        ? row.requesterName
        : row.prayerOwnerName || "Fellow believer";
      const peerAvatarUrl = isIncoming ? row.requesterAvatarUrl : row.prayerOwnerAvatarUrl;

      connected.push({
        id: row.id,
        status: "accepted",
        direction,
        createdAt: row.createdAt,
        requestId: row.prayerId,
        prayerMessage: prayer?.message ?? null,
        prayerCategory: prayer?.category ?? null,
        prayerStatus: prayer?.status ?? null,
        peerName,
        peerAvatarUrl,
        introNote: row.introNote,
        messages: messagesByKey.get(`${row.prayerId}/${row.id}`) ?? [],
        peerActivePrayers: peerPrayersByUid.get(peerUid) ?? [],
      });
    } else if (row.status === "pending") {
      if (byPrayerId[row.prayerId] !== "accepted") {
        byPrayerId[row.prayerId] = "pending";
      }
      // Keep anonymous-first privacy until both sides opt in
      const pendingItem: FirebaseConnectionItem = {
        id: row.id,
        status: "pending",
        direction,
        createdAt: row.createdAt,
        requestId: row.prayerId,
        prayerMessage: prayer?.message ?? null,
        prayerCategory: prayer?.category ?? null,
        prayerStatus: prayer?.status ?? null,
        peerName: "A fellow believer",
        peerAvatarUrl: null,
        introNote: row.introNote,
        messages: [],
        peerActivePrayers: [],
      };
      if (isIncoming) {
        incoming.push(pendingItem);
      } else {
        sent.push(pendingItem);
      }
    }
  }

  incoming.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  sent.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  connected.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { incoming, sent, connected, byPrayerId };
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
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!currentUid || currentUid !== ownerUid) {
    throw new Error("Only the prayer owner can view private encouragements for this prayer.");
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
          introNote:
            typeof data.introNote === "string" && data.introNote.trim()
              ? data.introNote.trim()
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
        prayerCategory: sanitizeSingleLineString(input.prayerCategory, 64),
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

/**
 * Deterministically maps a DiscoverBookmark ID (which may contain colons such as
 * `web:PSA:23:1-6`) to a Firestore-safe document ID matching `^[a-zA-Z0-9_-]{1,128}$`.
 */
export function toFirestoreBookmarkDocId(rawId: string): string {
  const encoded = rawId
    .trim()
    .replace(/:/g, "__")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return encoded || "bookmark";
}

export function fromFirestoreBookmarkDocId(docId: string): string {
  return docId.replace(/__/g, ":");
}

function mapBookmarkDoc(
  docId: string,
  data: Record<string, unknown>,
): FirebaseSavedBookmark | null {
  const reference = typeof data.reference === "string" ? data.reference : "";
  const text = typeof data.text === "string" ? data.text : "";
  const translationId = typeof data.translationId === "string" ? data.translationId : "";
  if (!reference || !text || !translationId) return null;

  const book = typeof data.book === "string" && data.book ? data.book : "bible";
  const bookName = typeof data.bookName === "string" && data.bookName ? data.bookName : book;
  const chapter =
    typeof data.chapter === "number" && Number.isFinite(data.chapter)
      ? Math.min(200, Math.max(1, Math.trunc(data.chapter)))
      : 1;
  const startVerse =
    typeof data.startVerse === "number" && Number.isFinite(data.startVerse)
      ? Math.min(200, Math.max(1, Math.trunc(data.startVerse)))
      : 1;
  const endVerse =
    typeof data.endVerse === "number" && Number.isFinite(data.endVerse)
      ? Math.min(200, Math.max(startVerse, Math.trunc(data.endVerse)))
      : startVerse;
  const translationName =
    typeof data.translationName === "string" && data.translationName
      ? data.translationName
      : translationId.toUpperCase();
  const savedAtTs = data.savedAt as Timestamp | undefined;
  const savedAt = savedAtTs?.toDate ? savedAtTs.toDate().toISOString() : new Date().toISOString();
  const contextNote =
    typeof data.contextNote === "string" && data.contextNote.trim()
      ? data.contextNote.trim()
      : undefined;
  const searchQuery =
    typeof data.searchQuery === "string" && data.searchQuery.trim()
      ? data.searchQuery.trim()
      : undefined;

  return {
    id: fromFirestoreBookmarkDocId(docId),
    reference,
    book,
    bookName,
    chapter,
    startVerse,
    endVerse,
    text,
    translationId,
    translationName,
    savedAt,
    ...(contextNote ? { contextNote } : {}),
    ...(searchQuery ? { searchQuery } : {}),
  };
}

export async function listFirebaseBookmarks(uid: string): Promise<FirebaseSavedBookmark[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const path = `users/${uid}/bookmarks`;
  try {
    const snap = await getDocs(
      query(collection(db, "users", uid, "bookmarks"), where("userId", "==", uid), limit(200)),
    );
    return snap.docs
      .map((d) => mapBookmarkDoc(d.id, d.data() as Record<string, unknown>))
      .filter((item): item is FirebaseSavedBookmark => item !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeFirebaseBookmarks(
  uid: string,
  onData: (items: FirebaseSavedBookmark[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const db = getFirebaseDb();
  if (!db) return () => undefined;
  const path = `users/${uid}/bookmarks`;
  const q = query(
    collection(db, "users", uid, "bookmarks"),
    where("userId", "==", uid),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapBookmarkDoc(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is FirebaseSavedBookmark => item !== null)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveFirebaseBookmark(
  uid: string,
  bookmark: FirebaseSavedBookmark,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const docId = toFirestoreBookmarkDocId(bookmark.id);
  const path = `users/${uid}/bookmarks/${docId}`;
  const ref = doc(db, "users", uid, "bookmarks", docId);
  try {
    // Bookmarks are create-only in firestore.rules (allow update: if false).
    const existing = await getDoc(ref);
    if (existing.exists()) return;

    const reference = sanitizeSingleLineString(bookmark.reference, 120) || "Scripture";
    const book = sanitizeSingleLineString(bookmark.book, 64) || "bible";
    const bookName = sanitizeSingleLineString(bookmark.bookName, 64) || book;
    const chapter = Math.min(200, Math.max(1, Math.trunc(bookmark.chapter) || 1));
    const startVerse = Math.min(200, Math.max(1, Math.trunc(bookmark.startVerse) || 1));
    const endVerse = Math.min(200, Math.max(startVerse, Math.trunc(bookmark.endVerse) || startVerse));
    const text = sanitizeString(bookmark.text, 4000) || reference;
    const translationId = sanitizeSingleLineString(bookmark.translationId, 32) || "web";
    const translationName =
      sanitizeSingleLineString(bookmark.translationName, 120) || translationId.toUpperCase();
    const contextNote = sanitizeString(bookmark.contextNote, 1000);
    const searchQuery = sanitizeSingleLineString(bookmark.searchQuery, 200);

    const payload: Record<string, unknown> = {
      userId: uid,
      reference,
      book,
      bookName,
      chapter,
      startVerse,
      endVerse,
      text,
      translationId,
      translationName,
      savedAt: serverTimestamp(),
    };
    if (contextNote) payload.contextNote = contextNote;
    if (searchQuery) payload.searchQuery = searchQuery;

    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFirebaseBookmark(uid: string, bookmarkId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const docId = toFirestoreBookmarkDocId(bookmarkId);
  const path = `users/${uid}/bookmarks/${docId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "bookmarks", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitFirebaseFeedback(
  _uid: string,
  category: "bug" | "feature" | "content" | "other",
  body: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!currentUid) throw new Error("You need to be signed in to send feedback.");
  const cleanBody = sanitizeString(body, 2000);
  if (cleanBody.length < 3) throw new Error("Please write a few words first.");
  const path = "feedback";
  try {
    await addDoc(collection(db, path), {
      userId: currentUid,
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
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!currentUid) throw new Error("You need to be signed in to report content.");
  const targetId = sanitizeSafeId(input.targetId).slice(0, 64);
  if (!targetId) throw new Error("Invalid report target.");
  // Deterministic document ID ensures Firestore rules enforce at most one report per user per target.
  const reportId = `${currentUid}_${input.targetType}_${targetId}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, "reports", reportId), {
      reporterId: currentUid,
      targetType: input.targetType,
      targetId,
      reason: input.reason,
      note: sanitizeString(input.note, 500),
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "permission-denied") {
      // Reports are write-only and immutable (allow update: if false), so a second write
      // for the same deterministic reportId indicates this user has already reported the item.
      return reportId;
    }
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

    // Firestore does not cascade-delete subcollections when a parent doc is deleted.
    // Remove child encouragements, connect_requests (and their quiet notes), before deleting parent docs.
    await Promise.all(
      prayersSnap.docs.map(async (prayerDoc) => {
        const [encSnap, connSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, "prayer_requests", prayerDoc.id, "encouragements"),
              where("prayerOwnerId", "==", uid),
              limit(200),
            ),
          ),
          getDocs(
            query(
              collection(db, "prayer_requests", prayerDoc.id, "connect_requests"),
              where("prayerOwnerId", "==", uid),
              limit(200),
            ),
          ),
        ]);
        await Promise.all([
          ...encSnap.docs.map((d) => deleteDoc(d.ref)),
          ...connSnap.docs.map(async (d) => {
            await deleteFirebaseConnectMessages(db, prayerDoc.id, d.id).catch(() => {});
            await deleteDoc(d.ref);
          }),
        ]);
        await deleteDoc(prayerDoc.ref);
      }),
    );

    // Also clean up any connect_requests (and their quiet notes) initiated by this user on others' prayers.
    const sentConnectSnap = await getDocs(
      query(
        collectionGroup(db, "connect_requests"),
        where("requesterId", "==", uid),
        limit(200),
      ),
    ).catch(() => null);
    if (sentConnectSnap) {
      await Promise.all(
        sentConnectSnap.docs.map(async (d) => {
          const pid = typeof d.data().prayerId === "string" ? d.data().prayerId : "";
          if (pid) {
            await deleteFirebaseConnectMessages(db, pid, d.id).catch(() => {});
          }
          await deleteDoc(d.ref);
        }),
      );
    }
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
    const bookmarksSnap = await getDocs(
      query(collection(db, "users", uid, "bookmarks"), where("userId", "==", uid), limit(200)),
    );
    await Promise.all(bookmarksSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/bookmarks`);
  }

  try {
    const notifSnap = await getDocs(
      query(collection(db, "users", uid, "notifications"), where("userId", "==", uid), limit(200)),
    );
    await Promise.all(notifSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/notifications`);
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
