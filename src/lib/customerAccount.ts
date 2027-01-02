import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  fetchSignInMethodsForEmail,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CartItem,
  CustomerAccountProfile,
  CustomerAddress,
  CustomerOrderAccess,
  CustomerOrderRef,
  CustomerReturnRef,
  normalizeOrderStatus,
  PaymentMethod,
  ReturnStatusProjection,
} from '../types/marketplace';
import { saveOrderAccessEntry, upsertCartItemDb } from './cartAndOrders';

function makeCustomerDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

interface NativeGoogleAuthUser {
  idToken?: string;
  authentication?: {
    idToken?: string;
    accessToken?: string;
  };
  email?: string;
  name?: string;
}

interface NativeGoogleAuthPlugin {
  initialize: (options?: {
    clientId?: string;
    scopes?: string[];
    grantOfflineAccess?: boolean;
  }) => Promise<void>;
  signIn: (options?: { clientId?: string }) => Promise<NativeGoogleAuthUser>;
  signOut: () => Promise<void>;
}

let nativeGoogleAuthInitialized = false;

function getNativeGoogleAuthPlugin(): { name: 'EmartGoogleAuth' | 'GoogleAuth'; plugin: NativeGoogleAuthPlugin } | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    Capacitor?: {
      Plugins?: {
        EmartGoogleAuth?: NativeGoogleAuthPlugin;
        GoogleAuth?: NativeGoogleAuthPlugin;
      };
    };
  };
  const emartPlugin = win.Capacitor?.Plugins?.EmartGoogleAuth;
  if (emartPlugin && typeof emartPlugin.signIn === 'function') {
    return { name: 'EmartGoogleAuth', plugin: emartPlugin };
  }
  const legacyPlugin = win.Capacitor?.Plugins?.GoogleAuth;
  if (legacyPlugin && typeof legacyPlugin.signIn === 'function') {
    return { name: 'GoogleAuth', plugin: legacyPlugin };
  }
  return null;
}

export function hasNativeGoogleAuth(): boolean {
  return Boolean(getNativeGoogleAuthPlugin());
}

export function isNativeAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
    return true;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /\bAndroid\b/i.test(ua) && /;\s*wv\)/i.test(ua);
}

function mapNativeGoogleAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === '12501' || /cancel/i.test(rawMessage)) {
    return 'Google Sign-In was cancelled.';
  }
  if (code === '10' || /developer_error/i.test(rawMessage)) {
    return 'Google Sign-In configuration mismatch (code 10 / DEVELOPER_ERROR). This APK’s exact SHA-1 fingerprint must match the one registered for com.emart.shopping in Firebase Console (note: GitHub Actions generates a new debug keystore on each run unless a fixed keystore secret is set).';
  }
  if (code === '7' || /network/i.test(rawMessage)) {
    return 'Network error during Google Sign-In. Check your internet connection and try again.';
  }
  if (code === '12500') {
    return 'Google Sign-In failed on this device. Verify Google Play Services is updated and that the Google provider is enabled in Firebase Authentication.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account with this verified email already exists with a different sign-in method. Please sign in with your existing method.';
  }
  if (code.startsWith('auth/')) {
    return mapAuthError(err);
  }
  return rawMessage && !rawMessage.startsWith('{')
    ? rawMessage
    : 'Google Sign-In failed. Please try again or use Email & Password.';
}

export function mapAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const rawMessage = err instanceof Error ? err.message : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email is already registered. Please sign in or reset your password.';
    case 'auth/account-exists-with-different-credential':
      return 'An account with this verified email already exists with a different sign-in method. Please sign in with your existing method.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again or reset your password.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact e MART support.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign in again before changing your password.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Authentication. You can continue with Google Sign-In on the web or enable Email/Password in the Firebase Console.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not yet authorized in Firebase Authentication. Please sign in with Email & Password or add the domain in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Popup sign-in is not supported in this browser or Android WebView. Please sign in with Email & Password or continue shopping as a Guest.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This authentication link or action is invalid or has expired. Please try again.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage is blocked. Enable cookies/storage and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In was cancelled.';
    default:
      if (/requested action is invalid/i.test(rawMessage)) {
        return 'Google popup sign-in is unavailable inside the Android app WebView. Please sign in with Email & Password below or continue shopping as a Guest.';
      }
      return rawMessage && !rawMessage.startsWith('{')
        ? rawMessage
        : 'Authentication failed. Please try again.';
  }
}

export function hasPasswordProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export function getAuthProviderLabel(user: User | null): string {
  if (!user) return 'Guest';
  const ids = user.providerData.map((p) => p.providerId);
  if (ids.includes('google.com') && ids.includes('password')) return 'Google & Email';
  if (ids.includes('google.com')) return 'Google Account';
  if (ids.includes('password')) return 'Email & Password';
  return 'Account';
}

export async function signInWithGoogleCredentialAuto(): Promise<User> {
  if (isNativeAndroidWebView()) {
    const entry = getNativeGoogleAuthPlugin();
    if (!entry) {
      throw new Error(
        'Native Google Sign-In plugin is missing in this APK build. Please install the latest rebuilt e MART APK, or sign in with Email & Password / continue as a Guest.'
      );
    }
    const { name, plugin } = entry;
    try {
      if (!nativeGoogleAuthInitialized && typeof plugin.initialize === 'function') {
        await plugin.initialize({
          clientId: firebaseConfig.oAuthClientId,
          scopes: ['profile', 'email'],
          grantOfflineAccess: false,
        });
        nativeGoogleAuthInitialized = true;
      }
      const gUser =
        name === 'EmartGoogleAuth'
          ? await plugin.signIn({ clientId: firebaseConfig.oAuthClientId })
          : await plugin.signIn();
      const idToken = gUser?.authentication?.idToken || gUser?.idToken || '';
      if (!idToken) {
        throw new Error(
          'Google Sign-In did not return an ID token. Verify the Web OAuth Client ID and Android SHA-1/SHA-256 setup in Firebase Console.'
        );
      }
      const credential = GoogleAuthProvider.credential(idToken);
      const userCred = await signInWithCredential(auth, credential);
      return userCred.user;
    } catch (err) {
      throw new Error(mapNativeGoogleAuthError(err));
    }
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function signInCustomerGoogle(): Promise<User> {
  const user = await signInWithGoogleCredentialAuto();
  await ensureCustomerProfile(user);
  return user;
}

export async function signInCustomerEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Enter both your email address and password.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    await ensureCustomerProfile(cred.user);
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function signUpCustomerEmail(input: {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<User> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim().slice(0, 120);
  if (cleanName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!cleanEmail) {
    throw new Error('Please enter your email address.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  // Proactive check when email enumeration protection is disabled
  try {
    const methods = await fetchSignInMethodsForEmail(auth, cleanEmail);
    if (methods.length > 0) {
      throw new Error(
        methods.includes('google.com')
          ? 'This email is already registered with Google Sign-In. Please continue with Google instead.'
          : 'An account with this email already exists. Please sign in or reset your password.'
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already')) {
      throw err;
    }
    // Proceed to createUserWithEmailAndPassword which is authoritative
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
    await updateProfile(cred.user, { displayName: cleanName });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // non-fatal
    }
    await ensureCustomerProfile(cred.user, {
      fullName: cleanName,
      phone: (input.phone || '').trim().slice(0, 30),
    });
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function sendCustomerPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Enter your registered email address first.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function changeCustomerPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in with your email/password account first.');
  }
  if (!hasPasswordProvider(user)) {
    throw new Error('Password changes are only available for email/password accounts.');
  }
  if (!currentPassword) {
    throw new Error('Enter your current password.');
  }
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function signOutCustomer(): Promise<void> {
  if (isNativeAndroidWebView()) {
    const entry = getNativeGoogleAuthPlugin();
    if (entry && typeof entry.plugin.signOut === 'function') {
      try {
        if (!nativeGoogleAuthInitialized && typeof entry.plugin.initialize === 'function') {
          await entry.plugin.initialize({
            clientId: firebaseConfig.oAuthClientId,
            scopes: ['profile', 'email'],
            grantOfflineAccess: false,
          });
          nativeGoogleAuthInitialized = true;
        }
        await entry.plugin.signOut();
      } catch {
        // non-fatal: still complete Firebase sign-out below
      }
    }
  }
  await signOut(auth);
}

// ------------------------------------------------------------
// Customer Profile & Cross-Device Preferences (customers/{uid})
// ------------------------------------------------------------
export async function ensureCustomerProfile(
  user: User,
  overrides?: { fullName?: string; phone?: string }
): Promise<CustomerAccountProfile> {
  const ref = doc(db, 'customers', user.uid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const data = existing.data() as CustomerAccountProfile;
    const needsEmailSync =
      data.email !== (user.email || data.email) || data.emailVerified !== Boolean(user.emailVerified);
    if (needsEmailSync) {
      await updateDoc(ref, {
        email: (user.email || data.email || '').slice(0, 200),
        emailVerified: Boolean(user.emailVerified),
        authProvider: getAuthProviderLabel(user).slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
    return data;
  }

  const profile: Record<string, unknown> = {
    uid: user.uid,
    fullName: (overrides?.fullName || user.displayName || user.email?.split('@')[0] || 'Customer')
      .trim()
      .slice(0, 120),
    email: (user.email || '').trim().slice(0, 200),
    phone: (overrides?.phone || user.phoneNumber || '').trim().slice(0, 30),
    photoUrl: (user.photoURL || '').slice(0, 220000),
    language: 'en',
    orderUpdateAlerts: true,
    deliveryAlerts: true,
    promoAlerts: false,
    wishlistIds: [],
    authProvider: getAuthProviderLabel(user).slice(0, 40),
    emailVerified: Boolean(user.emailVerified),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, profile);
  return {
    ...(profile as unknown as CustomerAccountProfile),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchCustomerProfile(uid: string): Promise<CustomerAccountProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    if (!snap.exists()) return null;
    return snap.data() as CustomerAccountProfile;
  } catch {
    return null;
  }
}

export async function saveCustomerProfile(
  uid: string,
  updates: Partial<
    Pick<
      CustomerAccountProfile,
      | 'fullName'
      | 'phone'
      | 'photoUrl'
      | 'language'
      | 'orderUpdateAlerts'
      | 'deliveryAlerts'
      | 'promoAlerts'
      | 'wishlistIds'
    >
  >
): Promise<void> {
  const ref = doc(db, 'customers', uid);
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) {
    patch.fullName = updates.fullName.trim().slice(0, 120) || 'Customer';
  }
  if (updates.phone !== undefined) {
    patch.phone = updates.phone.trim().slice(0, 30);
  }
  if (updates.photoUrl !== undefined) {
    patch.photoUrl = updates.photoUrl.slice(0, 220000);
  }
  if (updates.language !== undefined) {
    patch.language = updates.language.slice(0, 16);
  }
  if (updates.orderUpdateAlerts !== undefined) {
    patch.orderUpdateAlerts = Boolean(updates.orderUpdateAlerts);
  }
  if (updates.deliveryAlerts !== undefined) {
    patch.deliveryAlerts = Boolean(updates.deliveryAlerts);
  }
  if (updates.promoAlerts !== undefined) {
    patch.promoAlerts = Boolean(updates.promoAlerts);
  }
  if (updates.wishlistIds !== undefined) {
    patch.wishlistIds = Array.from(new Set(updates.wishlistIds.filter(Boolean))).slice(0, 200);
  }

  await updateDoc(ref, patch);

  if (updates.fullName !== undefined && auth.currentUser && auth.currentUser.uid === uid) {
    try {
      await updateProfile(auth.currentUser, {
        displayName: String(patch.fullName),
      });
    } catch {
      // non-fatal
    }
  }
}

export async function syncCustomerWishlist(uid: string, wishlistIds: string[]): Promise<void> {
  try {
    await updateDoc(doc(db, 'customers', uid), {
      wishlistIds: Array.from(new Set(wishlistIds.filter(Boolean))).slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal if offline or doc not yet initialized
  }
}

export async function mergeWishlistOnLogin(
  user: User,
  localWishlistIds: string[]
): Promise<string[]> {
  try {
    const profile = await ensureCustomerProfile(user);
    const merged = Array.from(
      new Set([...(profile.wishlistIds || []), ...localWishlistIds].filter(Boolean))
    ).slice(0, 200);
    if (merged.length !== (profile.wishlistIds || []).length) {
      await syncCustomerWishlist(user.uid, merged);
    }
    return merged;
  } catch {
    return localWishlistIds;
  }
}

export async function mergeCartItemsOnLogin(
  uid: string,
  localItems: CartItem[],
  remoteItems: CartItem[]
): Promise<CartItem[]> {
  const byId = new Map<string, CartItem>();
  for (const item of remoteItems) {
    byId.set(item.product.id, item);
  }
  let added = false;
  for (const item of localItems) {
    const cur = byId.get(item.product.id);
    if (!cur) {
      byId.set(item.product.id, item);
      added = true;
    } else if (item.quantity > cur.quantity) {
      byId.set(item.product.id, {
        ...cur,
        quantity: Math.min(cur.product.stock || 99, item.quantity),
      });
      added = true;
    }
  }
  const merged = Array.from(byId.values());
  if (added) {
    const totalCount = merged.reduce((s, i) => s + i.quantity, 0);
    const userCartId = `usr-${uid}`;
    for (const item of merged) {
      await upsertCartItemDb(userCartId, item.product, item.quantity, totalCount, uid);
    }
  }
  return merged;
}

// ------------------------------------------------------------
// Saved Delivery Addresses (customers/{uid}/addresses/{id})
// ------------------------------------------------------------
export async function fetchCustomerAddresses(uid: string): Promise<CustomerAddress[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customers', uid, 'addresses'), limit(30))
    );
    const list = snap.docs.map((d) => ({
      ...(d.data() as Omit<CustomerAddress, 'id'>),
      id: d.id,
    }));
    return list.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  } catch {
    return [];
  }
}

export async function saveCustomerAddress(
  uid: string,
  address: Omit<CustomerAddress, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = address.id && /^[a-zA-Z0-9_-]{4,120}$/.test(address.id)
    ? address.id
    : makeCustomerDocId('addr');

  const existingSnap = await getDocs(
    query(collection(db, 'customers', uid, 'addresses'), limit(30))
  );
  const existingDoc = existingSnap.docs.find((d) => d.id === id);
  const shouldBeDefault = address.isDefault || existingSnap.empty;

  const batch = writeBatch(db);
  if (shouldBeDefault) {
    existingSnap.docs.forEach((d) => {
      if (d.id !== id && (d.data() as CustomerAddress).isDefault) {
        batch.update(d.ref, { isDefault: false, updatedAt: serverTimestamp() });
      }
    });
  }

  const payload: Record<string, unknown> = {
    id,
    label: (address.label || 'Home').trim().slice(0, 40),
    fullName: address.fullName.trim().slice(0, 120),
    phone: address.phone.trim().slice(0, 30),
    shippingAddress: address.shippingAddress.trim().slice(0, 300),
    city: address.city.trim().slice(0, 80),
    state: address.state.trim().slice(0, 80),
    postalCode: address.postalCode.trim().slice(0, 20),
    isDefault: shouldBeDefault,
    updatedAt: serverTimestamp(),
  };
  if (existingDoc) {
    batch.update(doc(db, 'customers', uid, 'addresses', id), payload);
  } else {
    batch.set(doc(db, 'customers', uid, 'addresses', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return id;
}

export async function deleteCustomerAddress(uid: string, addressId: string): Promise<void> {
  await deleteDoc(doc(db, 'customers', uid, 'addresses', addressId));
}

export async function setDefaultCustomerAddress(uid: string, addressId: string): Promise<void> {
  const snap = await getDocs(
    query(collection(db, 'customers', uid, 'addresses'), limit(30))
  );
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    const want = d.id === addressId;
    if (Boolean((d.data() as CustomerAddress).isDefault) !== want) {
      batch.update(d.ref, { isDefault: want, updatedAt: serverTimestamp() });
    }
  });
  await batch.commit();
}

// ------------------------------------------------------------
// Cross-Device Order / Payment / Return / Refund Refs
// ------------------------------------------------------------
export async function recordCustomerOrderRef(
  uid: string,
  input: {
    orderId: string;
    trackingNumber: string;
    accessId: string;
    paymentMethod: PaymentMethod;
    paymentStatus: string;
    total: number;
    itemCount: number;
    itemsSummary: string[];
  }
): Promise<void> {
  try {
    await setDoc(doc(db, 'customers', uid, 'order_refs', input.orderId), {
      orderId: input.orderId,
      trackingNumber: input.trackingNumber,
      accessId: input.accessId,
      status: 'Pending',
      paymentMethod: input.paymentMethod,
      paymentStatus: input.paymentStatus,
      total: Number(input.total.toFixed(2)),
      itemCount: Math.max(1, Math.floor(input.itemCount)),
      itemsSummary: input.itemsSummary.slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-blocking so checkout always succeeds even if offline
  }
}

export async function fetchCustomerOrderRefs(uid: string): Promise<CustomerOrderRef[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customers', uid, 'order_refs'), limit(80))
    );
    return snap.docs.map((d) => d.data() as CustomerOrderRef);
  } catch {
    return [];
  }
}

export async function fetchSyncedCustomerOrders(uid: string): Promise<CustomerOrderAccess[]> {
  const refs = await fetchCustomerOrderRefs(uid);
  const loaded = await Promise.all(
    refs.slice(0, 50).map(async (ref) => {
      try {
        const snap = await getDoc(doc(db, 'customer_order_access', ref.accessId));
        if (!snap.exists()) return null;
        const data = snap.data() as CustomerOrderAccess;
        saveOrderAccessEntry({
          trackingNumber: data.trackingNumber,
          accessId: data.accessId,
          createdAt: new Date().toISOString(),
        });
        return { ...data, status: normalizeOrderStatus(data.status) };
      } catch {
        return null;
      }
    })
  );
  return loaded.filter((o): o is CustomerOrderAccess => Boolean(o));
}

export async function recordCustomerReturnRef(
  uid: string,
  input: {
    returnId: string;
    orderId?: string;
    trackingNumber: string;
    productTitle?: string;
    reason: string;
    refundAmount?: number;
  }
): Promise<void> {
  try {
    await setDoc(doc(db, 'customers', uid, 'return_refs', input.returnId), {
      returnId: input.returnId,
      orderId: (input.orderId || '').slice(0, 128),
      trackingNumber: input.trackingNumber.trim().toUpperCase(),
      productTitle: (input.productTitle || '').slice(0, 160),
      reason: input.reason.slice(0, 240),
      refundAmount: Math.max(0, Number(input.refundAmount) || 0),
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }
}

export interface SyncedCustomerReturnView {
  ref: CustomerReturnRef;
  live: ReturnStatusProjection | null;
}

export async function fetchSyncedCustomerReturns(uid: string): Promise<SyncedCustomerReturnView[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customers', uid, 'return_refs'), limit(50))
    );
    const refs = snap.docs.map((d) => d.data() as CustomerReturnRef);
    const results = await Promise.all(
      refs.map(async (ref) => {
        try {
          const stSnap = await getDoc(doc(db, 'return_status', ref.trackingNumber));
          return {
            ref,
            live: stSnap.exists() ? (stSnap.data() as ReturnStatusProjection) : null,
          };
        } catch {
          return { ref, live: null };
        }
      })
    );
    return results;
  } catch {
    return [];
  }
}
