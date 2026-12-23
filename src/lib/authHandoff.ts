import { GoogleAuthProvider, signInWithCredential, signInWithPopup } from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';

/**
 * Public HTTPS relay URL where the built-in phone browser (Chrome) executes
 * real Google Sign-In and securely hands the verified Google ID token back to the APK/WebView.
 */
export const HANDOFF_BROWSER_BASE_URL =
  'https://ais-pre-gxnwkngipvawlcgpvpwdzi-1050956793643.asia-east1.run.app';

const HANDOFF_COLLECTION = 'authHandoff';
const HANDOFF_TTL_MS = 150_000; // 2.5 minutes

export interface PendingHandoffSession {
  sessionId: string;
  url: string;
  privateKey: CryptoKey | null;
  createdAt: number;
}

function randomAlphaNum(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function bufToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8(b64url: string): Uint8Array {
  const pad = b64url.length % 4 === 0 ? '' : '='.repeat(4 - (b64url.length % 4));
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function getIncomingHandoffParams(): { sessionId: string; pubKey?: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('auth_handoff') || '';
    if (!sid || !/^[a-zA-Z0-9_-]{24,128}$/.test(sid)) return null;
    const pubKey = params.get('pub') || undefined;
    return { sessionId: sid, pubKey };
  } catch {
    return null;
  }
}

export function clearIncomingHandoffUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('auth_handoff');
    url.searchParams.delete('pub');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

export async function createHandoffSession(): Promise<PendingHandoffSession> {
  const sessionId = `hs_${randomAlphaNum(40)}`;
  let privateKey: CryptoKey | null = null;
  let pubParam = '';

  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const pair = await crypto.subtle.generateKey(
        {
          name: 'RSA-OAEP',
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: 'SHA-256',
        },
        false,
        ['encrypt', 'decrypt']
      );
      privateKey = pair.privateKey;
      const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
      pubParam = bufToBase64Url(spki);
    }
  } catch {
    privateKey = null;
    pubParam = '';
  }

  const base = HANDOFF_BROWSER_BASE_URL;
  const query = new URLSearchParams({ auth_handoff: sessionId });
  if (pubParam) query.set('pub', pubParam);

  return {
    sessionId,
    url: `${base}/?${query.toString()}`,
    privateKey,
    createdAt: Date.now(),
  };
}

/**
 * Executed in the phone's built-in browser (Chrome) when opened from the APK.
 * Runs real Google Sign-In and writes a short-lived one-time handoff doc so the APK logs in automatically.
 */
export async function completeBrowserHandoffSignIn(
  sessionId: string,
  pubKeyB64Url?: string
): Promise<{ email: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const cred = GoogleAuthProvider.credentialFromResult(result);
  const idToken = cred?.idToken;
  if (!idToken) {
    throw new Error('Google টোকেন পাওয়া যায়নি। আবার চেষ্টা করুন।');
  }

  let encIdToken: string | undefined;
  if (pubKeyB64Url && typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const spkiBytes = base64UrlToUint8(pubKeyB64Url);
      const spkiBuffer = spkiBytes.buffer.slice(
        spkiBytes.byteOffset,
        spkiBytes.byteOffset + spkiBytes.byteLength
      ) as ArrayBuffer;
      const publicKey = await crypto.subtle.importKey(
        'spki',
        spkiBuffer,
        { name: 'RSA-OAEP', hash: 'SHA-256' },
        false,
        ['encrypt']
      );
      const encoded = new TextEncoder().encode(idToken);
      // RSA-OAEP 2048 can encrypt up to 190 bytes directly; split into chunks for JWTs
      const chunkSize = 180;
      const encryptedChunks: string[] = [];
      for (let i = 0; i < encoded.length; i += chunkSize) {
        const slice = encoded.slice(i, i + chunkSize);
        const cipher = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, slice);
        encryptedChunks.push(bufToBase64Url(cipher));
      }
      encIdToken = encryptedChunks.join('.');
    } catch {
      encIdToken = undefined;
    }
  }

  const now = Date.now();
  const payload: Record<string, unknown> = {
    uid: result.user.uid,
    createdAt: now,
    expiresAt: now + HANDOFF_TTL_MS,
  };
  if (encIdToken) {
    payload.encIdToken = encIdToken;
  } else {
    payload.idToken = idToken;
  }

  await setDoc(doc(db, HANDOFF_COLLECTION, sessionId), payload);
  return { email: result.user.email || '' };
}

/**
 * Executed inside the APK/WebView: checks if Chrome has completed real Google Sign-In
 * and consumes the short-lived token using signInWithCredential (zero bypass, 100% real Firebase Auth user).
 */
export async function pollAndConsumeHandoff(
  session: PendingHandoffSession
): Promise<'pending' | 'signed_in' | 'expired'> {
  if (Date.now() - session.createdAt > HANDOFF_TTL_MS + 30_000) {
    return 'expired';
  }
  const ref = doc(db, HANDOFF_COLLECTION, session.sessionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return 'pending';

  const data = snap.data() as {
    idToken?: string;
    encIdToken?: string;
    expiresAt?: number;
  };
  if (typeof data.expiresAt === 'number' && data.expiresAt <= Date.now()) {
    return 'expired';
  }

  let idToken = data.idToken || '';
  if (!idToken && data.encIdToken && session.privateKey && typeof crypto !== 'undefined' && crypto.subtle) {
    const parts = data.encIdToken.split('.');
    const plainParts: Uint8Array[] = [];
    let totalLen = 0;
    for (const part of parts) {
      const cipherBytes = base64UrlToUint8(part);
      const cipherBuf = cipherBytes.buffer.slice(
        cipherBytes.byteOffset,
        cipherBytes.byteOffset + cipherBytes.byteLength
      ) as ArrayBuffer;
      const plain = new Uint8Array(
        await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, session.privateKey, cipherBuf)
      );
      plainParts.push(plain);
      totalLen += plain.length;
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const p of plainParts) {
      merged.set(p, offset);
      offset += p.length;
    }
    idToken = new TextDecoder().decode(merged);
  }

  if (!idToken) {
    return 'pending';
  }

  // Real Firebase authentication using Google's verified ID token (no popup, works inside WebView APKs!)
  const credential = GoogleAuthProvider.credential(idToken);
  await signInWithCredential(auth, credential);

  // Immediately delete the one-time handoff document (now authenticated as matching uid)
  deleteDoc(ref).catch(() => {});
  return 'signed_in';
}
