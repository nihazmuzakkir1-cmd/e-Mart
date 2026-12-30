import {
  getIdTokenResult,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';

const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours max session lifetime
export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout

function generateSessionId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return 'adm-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web browser';
  return (navigator.userAgent || 'Web browser').slice(0, 140);
}

/**
 * Checks whether the browser was navigated directly to a private Admin route.
 * Supported direct entry points:
 *   /admin
 *   /admin/*
 *   /emart-private-console
 *   /?panel=admin  or  /?view=admin
 *   /#admin
 * No links to these routes exist anywhere in the public UI, Customer Settings,
 * Seller Panel, or Footer.
 */
export function isAdminRouteRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/admin' || path.startsWith('/admin/') || path === '/emart-private-console') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('panel') || '').toLowerCase();
  const view = (params.get('view') || '').toLowerCase();
  if (panel === 'admin' || view === 'admin') {
    return true;
  }
  const hash = window.location.hash.toLowerCase();
  if (hash === '#admin' || hash === '#/admin') {
    return true;
  }
  return false;
}

/**
 * Strips any admin path, query parameter, or hash from the browser URL bar
 * and safely resets the location to root "/".
 */
export function clearAdminUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState({}, '', '/');
  } catch {
    // ignore history errors in restricted frames
  }
}

/**
 * Server-verified Admin RBAC check.
 * NEVER checks hardcoded emails or client-side flags.
 * Forces a fresh ID token check and performs a live server read against
 * Firestore's protected `admin_security_probe/verify` rule, which only passes
 * when the backend `isAdmin()` security rule evaluates to true.
 */
export async function verifyAdminAccess(user: User | null): Promise<boolean> {
  if (!user) return false;
  try {
    const tokenResult = await getIdTokenResult(user, true);
    if (!tokenResult || tokenResult.claims.email_verified !== true) {
      return false;
    }
    // Live backend check — Firestore rules reject with permission-denied for
    // guests, customers, sellers, and unverified accounts.
    await getDocFromServer(doc(db, 'admin_security_probe', 'verify'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates a server-side protected admin session record in `admin_sessions/{id}`.
 * Session ID is kept strictly in React memory (never localStorage/sessionStorage).
 */
export async function createAdminSession(user: User): Promise<string | null> {
  try {
    const sessionId = generateSessionId();
    const expiresAt = Timestamp.fromMillis(Date.now() + ADMIN_SESSION_TTL_MS);
    await setDoc(doc(db, 'admin_sessions', sessionId), {
      sessionId,
      uid: user.uid,
      active: true,
      deviceLabel: getDeviceLabel(),
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
      expiresAt,
    });
    return sessionId;
  } catch {
    return null;
  }
}

export async function validateAdminSession(sessionId: string | null): Promise<boolean> {
  if (!sessionId) return false;
  try {
    const snap = await getDocFromServer(doc(db, 'admin_sessions', sessionId));
    if (!snap.exists()) return false;
    const data = snap.data();
    if (!data || data.active !== true) return false;
    const exp = data.expiresAt as Timestamp | undefined;
    if (exp && typeof exp.toMillis === 'function' && exp.toMillis() <= Date.now()) {
      await revokeAdminSession(sessionId);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function touchAdminSession(sessionId: string | null): Promise<void> {
  if (!sessionId) return;
  try {
    await updateDoc(doc(db, 'admin_sessions', sessionId), {
      lastActiveAt: serverTimestamp(),
    });
  } catch {
    // ignore transient update errors; periodic validator enforces security
  }
}

export async function revokeAdminSession(sessionId: string | null): Promise<void> {
  if (!sessionId) return;
  try {
    await deleteDoc(doc(db, 'admin_sessions', sessionId));
  } catch {
    // Fallback if already deleted or permissions revoked
  }
}

export async function signInAdminGoogle(): Promise<{
  ok: boolean;
  user?: User;
  error?: string;
}> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const allowed = await verifyAdminAccess(cred.user);
    if (!allowed) {
      await signOut(auth);
      return {
        ok: false,
        error: 'Access denied. This account is not authorized.',
      };
    }
    return { ok: true, user: cred.user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, error: 'Sign-in was cancelled.' };
    }
    return { ok: false, error: 'Authentication failed. Please try again.' };
  }
}

export async function signInAdminEmailPassword(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  user?: User;
  error?: string;
}> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Enter your email address and password.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const allowed = await verifyAdminAccess(cred.user);
    if (!allowed) {
      await signOut(auth);
      return {
        ok: false,
        error: 'Access denied. This account is not authorized.',
      };
    }
    return { ok: true, user: cred.user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        error: 'Email/Password sign-in is not enabled in Firebase Authentication.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        ok: false,
        error: 'Too many attempts. Please wait a moment and try again.',
      };
    }
    // Generic message to prevent account enumeration
    return {
      ok: false,
      error: 'Invalid credentials or unauthorized account.',
    };
  }
}

export async function sendAdminPasswordReset(email: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return { ok: false, message: 'Enter your email address first.' };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch {
    // Deliberately return generic non-enumerating message
  }
  return {
    ok: true,
    message: 'If an authorized account exists for this email, a password reset link has been sent.',
  };
}

export async function signOutAdmin(sessionId: string | null): Promise<void> {
  await revokeAdminSession(sessionId);
  await signOut(auth);
}
