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
  created_at: string;
  user_id: string | null;
  lat: number | null;
  lng: number | null;
  status: "open" | "answered" | "removed";
  prayCount: number;
};

function sanitizeString(value: string | null | undefined, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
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
          photoUrl: typeof data.photoUrl === "string" ? data.photoUrl : "",
          notifyPrayerCommitment: Boolean(data.notifyPrayerCommitment ?? true),
          notifyEncouragement: Boolean(data.notifyEncouragement ?? true),
          notifyCircleActivity: Boolean(data.notifyCircleActivity ?? true),
        };
      }
      return {
        uid: fbUser.uid,
        displayName: existingName,
        photoUrl: typeof data.photoUrl === "string" ? data.photoUrl : "",
        notifyPrayerCommitment: Boolean(data.notifyPrayerCommitment ?? true),
        notifyEncouragement: Boolean(data.notifyEncouragement ?? true),
        notifyCircleActivity: Boolean(data.notifyCircleActivity ?? true),
      };
    }

    const displayName = sanitizeString(preferredDisplayName || fbUser.displayName, 60);
    const photoUrl = sanitizeString(fbUser.photoURL, 500);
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
      photoUrl: typeof data.photoUrl === "string" ? data.photoUrl : "",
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
    updateData.photoUrl = sanitizeString(patch.photoUrl, 500);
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
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      where("status", "in", ["open", "answered"]),
      limit(200),
    );
    const snap = await getDocs(q);
    let answered = 0;
    let prayedForMe = 0;
    for (const d of snap.docs) {
      const data = d.data();
      if (data.status === "answered") answered += 1;
      if (typeof data.prayCount === "number") prayedForMe += data.prayCount;
    }
    return {
      prayersRequested: snap.size,
      prayersAnswered: answered,
      prayersOffered: 0,
      journalEntries: 0,
      versesSaved: 0,
      circlesJoined: 0,
      prayedForOthers: 0,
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
        created_at: createdAt?.toDate ? createdAt.toDate().toISOString() : new Date().toISOString(),
        user_id: isAnon && ownerId !== currentUid ? null : ownerId,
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
  input: { message: string; anonymous: boolean; category?: string; lat?: number; lng?: number },
): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not initialized.");
  const path = "prayer_requests";
  const message = sanitizeString(input.message, 1000);
  if (!message) throw new Error("Please enter a prayer request.");

  const payload: Record<string, unknown> = {
    ownerId: uid,
    message,
    category: sanitizeString(input.category, 64),
    anonymous: Boolean(input.anonymous),
    status: "open",
    prayCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const lat = coarseCoord(input.lat);
  const lng = coarseCoord(input.lng);
  if (lat !== undefined && lng !== undefined && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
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
