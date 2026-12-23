import {
  collection as fbCollection,
  deleteDoc as fbDeleteDoc,
  doc as fbDoc,
  getDoc as fbGetDoc,
  getDocFromCache,
  getDocs as fbGetDocs,
  getDocsFromCache,
  setDoc as fbSetDoc,
  updateDoc as fbUpdateDoc,
  writeBatch as fbWriteBatch,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type SetOptions,
  type UpdateData,
  type WriteBatch,
  type WithFieldValue,
} from 'firebase/firestore';

export { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
export { limit, query, where } from 'firebase/firestore';

const ROOT_ONLY_COLLECTIONS = new Set(['users', 'staffInvites']);
let activeWorkspacePrefix = '';

export function setActiveWorkspacePrefix(prefix: string): void {
  activeWorkspacePrefix = prefix || '';
}

export function getActiveWorkspacePrefix(): string {
  return activeWorkspacePrefix;
}

function resolveScopedPath(collectionPath: string): string {
  if (!activeWorkspacePrefix) return collectionPath;
  if (ROOT_ONLY_COLLECTIONS.has(collectionPath)) return collectionPath;
  if (collectionPath.startsWith('workspaces/')) return collectionPath;
  return `${activeWorkspacePrefix}${collectionPath}`;
}

export function collection(
  db: Firestore,
  path: string,
  ...pathSegments: string[]
): CollectionReference<DocumentData, DocumentData> {
  return fbCollection(db, resolveScopedPath(path), ...pathSegments);
}

export function doc(
  db: Firestore,
  collectionPath: string,
  ...pathSegments: string[]
): DocumentReference<DocumentData, DocumentData> {
  return fbDoc(db, resolveScopedPath(collectionPath), ...pathSegments);
}

// === Pending cloud-write tracker for seamless offline-to-online sync ===
type PendingListener = (count: number) => void;
let pendingWriteCount = 0;
const pendingListeners = new Set<PendingListener>();

function emitPendingCount(): void {
  pendingListeners.forEach((fn) => {
    try {
      fn(pendingWriteCount);
    } catch {
      /* ignore listener error */
    }
  });
}

export function getPendingWriteCount(): number {
  return pendingWriteCount;
}

export function subscribePendingWrites(listener: PendingListener): () => void {
  pendingListeners.add(listener);
  listener(pendingWriteCount);
  return () => {
    pendingListeners.delete(listener);
  };
}

/**
 * Wraps a Firestore write Promise so offline writes persist instantly into IndexedDB
 * without freezing the UI while waiting for server acknowledgment.
 * The real Promise keeps running in the background and syncs to Firestore automatically
 * as soon as internet reconnects (zero data loss).
 */
function settleOfflineSafe(realPromise: Promise<void>): Promise<void> {
  pendingWriteCount += 1;
  emitPendingCount();

  let settled = false;
  const finishTracking = () => {
    pendingWriteCount = Math.max(0, pendingWriteCount - 1);
    emitPendingCount();
  };

  return new Promise<void>((resolve, reject) => {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    // Short delay offline lets IndexedDB commit the write locally; longer window online
    // still surfaces real server errors (e.g. permission-denied) immediately.
    const timeoutMs = isOffline ? 80 : 4000;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve();
      }
    }, timeoutMs);

    realPromise.then(
      () => {
        window.clearTimeout(timer);
        finishTracking();
        if (!settled) {
          settled = true;
          resolve();
        }
      },
      (err) => {
        window.clearTimeout(timer);
        finishTracking();
        if (!settled) {
          settled = true;
          reject(err);
        } else {
          console.warn('Background cloud write warning:', err);
        }
      }
    );
  });
}

export function setDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType>
): Promise<void>;
export function setDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: Partial<AppModelType>,
  options: SetOptions
): Promise<void>;
export function setDoc(
  reference: DocumentReference<DocumentData, DocumentData>,
  data: DocumentData,
  options?: SetOptions
): Promise<void> {
  const real = options ? fbSetDoc(reference, data, options) : fbSetDoc(reference, data);
  return settleOfflineSafe(real);
}

export function updateDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: UpdateData<DbModelType>
): Promise<void> {
  return settleOfflineSafe(fbUpdateDoc(reference, data));
}

export function deleteDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<void> {
  return settleOfflineSafe(fbDeleteDoc(reference));
}

export function writeBatch(db: Firestore): WriteBatch {
  const batch = fbWriteBatch(db);
  const origCommit = batch.commit.bind(batch);
  batch.commit = () => settleOfflineSafe(origCommit());
  return batch;
}

/**
 * Offline-resilient getDoc: reads from local IndexedDB cache immediately when offline,
 * or falls back to cache if the network request fails or hangs.
 */
export async function getDoc<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>
): Promise<DocumentSnapshot<AppModelType, DbModelType>> {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (isOffline) {
    try {
      return await getDocFromCache(reference);
    } catch {
      return fbGetDoc(reference);
    }
  }
  try {
    return await Promise.race([
      fbGetDoc(reference),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('getdoc-timeout')), 4500)
      ),
    ]);
  } catch (err) {
    try {
      return await getDocFromCache(reference);
    } catch {
      throw err;
    }
  }
}

/**
 * Offline-resilient getDocs: reads cached documents + pending offline writes instantly
 * when offline, or falls back to IndexedDB cache if the server is unreachable.
 */
export async function getDocs<AppModelType = DocumentData, DbModelType extends DocumentData = DocumentData>(
  q: Query<AppModelType, DbModelType>
): Promise<QuerySnapshot<AppModelType, DbModelType>> {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (isOffline) {
    try {
      return await getDocsFromCache(q);
    } catch {
      return fbGetDocs(q);
    }
  }
  try {
    return await Promise.race([
      fbGetDocs(q),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('getdocs-timeout')), 6000)
      ),
    ]);
  } catch (err) {
    try {
      return await getDocsFromCache(q);
    } catch {
      throw err;
    }
  }
}
