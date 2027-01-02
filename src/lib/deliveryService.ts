import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  DeliveryAppRelease,
  DeliveryAssignment,
  DeliveryAssignmentStatus,
  DeliveryIdDirectoryEntry,
  DeliveryPartnerDocuments,
  DeliveryPartnerProfile,
  DeliveryPayoutRecord,
  DeliverySessionRecord,
  DeliveryTimelineEntry,
  generateDeliveryOtp,
  generateDeliveryPartnerCode,
  getDeviceLabel,
  normalizeOrderStatus,
  Order,
  OrderStatus,
  timestampToMillis,
  TrackingStatusStep,
} from '../types/marketplace';

function makeId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function sortByCreatedDesc<T extends { createdAt?: unknown; updatedAt?: unknown }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const am = timestampToMillis(a.updatedAt ?? a.createdAt) ?? 0;
    const bm = timestampToMillis(b.updatedAt ?? b.createdAt) ?? 0;
    return bm - am;
  });
}

// ============================================================
// Delivery Route Detection (Isolated Standalone App Shell)
// ============================================================
export function isDeliveryAppRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/delivery-partner' || path.startsWith('/delivery-partner/')) return true;
  const params = new URLSearchParams(window.location.search);
  return (params.get('app') || '').toLowerCase() === 'delivery';
}

export function isDeliveryRegisterRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/delivery-register' || path === '/become-delivery-partner') return true;
  const params = new URLSearchParams(window.location.search);
  return (params.get('view') || '').toLowerCase() === 'delivery-register';
}

// ============================================================
// Registration & Profile (Website Portal)
// ============================================================
export async function registerDeliveryPartner(input: {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  vehicleType: DeliveryPartnerProfile['vehicleType'];
  vehicleNumber: string;
  photoUrl?: string;
  idProofType: string;
  idProofNumber: string;
  idProofUrl?: string;
  idProofName?: string;
  licenseNumber?: string;
  licenseDocUrl?: string;
  licenseDocName?: string;
}): Promise<{ ok: boolean; user?: User; error?: string }> {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password || input.password.length < 6) {
    return { ok: false, error: 'Please provide a valid email and a password (min 6 characters).' };
  }
  if (input.fullName.trim().length < 2) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (input.phone.trim().length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number.' };
  }
  if (input.address.trim().length < 5) {
    return { ok: false, error: 'Please enter your complete residential address.' };
  }
  if (!input.idProofNumber.trim()) {
    return { ok: false, error: 'Please provide your verification document number.' };
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, input.password);
    const uid = cred.user.uid;
    await updateProfile(cred.user, { displayName: input.fullName.trim() }).catch(() => {});

    const profileData: Record<string, unknown> = {
      uid,
      fullName: input.fullName.trim().slice(0, 120),
      email,
      phone: input.phone.trim().slice(0, 30),
      address: input.address.trim().slice(0, 300),
      vehicleType: input.vehicleType,
      status: 'pending',
      isOnline: false,
      sharingLocation: false,
      commissionPerDelivery: 40,
      walletBalance: 0,
      totalEarnings: 0,
      completedDeliveries: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.vehicleNumber.trim()) profileData.vehicleNumber = input.vehicleNumber.trim().slice(0, 40);
    if (input.photoUrl) profileData.photoUrl = input.photoUrl;

    const docsData: Record<string, unknown> = {
      uid,
      idProofType: input.idProofType.trim().slice(0, 60),
      idProofNumber: input.idProofNumber.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    if (input.idProofUrl) docsData.idProofUrl = input.idProofUrl;
    if (input.idProofName) docsData.idProofName = input.idProofName.slice(0, 120);
    if (input.licenseNumber?.trim()) docsData.licenseNumber = input.licenseNumber.trim().slice(0, 80);
    if (input.licenseDocUrl) docsData.licenseDocUrl = input.licenseDocUrl;
    if (input.licenseDocName) docsData.licenseDocName = input.licenseDocName.slice(0, 120);

    await Promise.all([
      setDoc(doc(db, 'delivery_partners', uid), profileData),
      setDoc(doc(db, 'delivery_documents', uid), docsData),
    ]);

    return { ok: true, user: cred.user };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      return { ok: false, error: 'An account with this email already exists. Please sign in below.' };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        error: 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method).',
      };
    }
    return { ok: false, error: 'Could not complete registration. Please check your details and try again.' };
  }
}

export async function signInDeliveryApplicant(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: User; error?: string }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    return { ok: true, user: cred.user };
  } catch {
    return { ok: false, error: 'Invalid email or password.' };
  }
}

export async function fetchDeliveryPartnerProfile(uid: string): Promise<DeliveryPartnerProfile | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'delivery_partners', uid));
    return snap.exists() ? (snap.data() as DeliveryPartnerProfile) : null;
  } catch {
    return null;
  }
}

export async function fetchDeliveryPartnerDocs(uid: string): Promise<DeliveryPartnerDocuments | null> {
  try {
    const snap = await getDoc(doc(db, 'delivery_documents', uid));
    return snap.exists() ? (snap.data() as DeliveryPartnerDocuments) : null;
  } catch {
    return null;
  }
}

// ============================================================
// Delivery Partner App Auth (Delivery Boy ID + Password)
// ============================================================
export async function signInWithPartnerId(
  partnerCodeRaw: string,
  password: string
): Promise<{
  ok: boolean;
  user?: User;
  profile?: DeliveryPartnerProfile;
  sessionId?: string;
  error?: string;
}> {
  const partnerCode = partnerCodeRaw.trim().toUpperCase();
  if (!/^EMD-[A-Z0-9_-]{3,20}$/.test(partnerCode)) {
    return { ok: false, error: 'Enter a valid Delivery Boy ID (example: EMD-1042).' };
  }
  if (!password) {
    return { ok: false, error: 'Enter your password.' };
  }
  try {
    const dirSnap = await getDocFromServer(doc(db, 'delivery_id_directory', partnerCode));
    if (!dirSnap.exists()) {
      return { ok: false, error: 'Invalid Delivery Boy ID or password.' };
    }
    const dir = dirSnap.data() as DeliveryIdDirectoryEntry;
    if (!dir.active || !dir.authEmail) {
      return { ok: false, error: 'This Delivery Boy ID is currently inactive or suspended.' };
    }
    const cred = await signInWithEmailAndPassword(auth, dir.authEmail, password);
    const profile = await fetchDeliveryPartnerProfile(cred.user.uid);
    const normalizedProfileCode = (profile?.partnerCode || '').trim().toUpperCase();
    if (!profile || profile.status !== 'approved' || normalizedProfileCode !== partnerCode) {
      await signOut(auth);
      return {
        ok: false,
        error:
          profile?.status === 'pending'
            ? 'Your application is pending Admin approval.'
            : profile?.status === 'suspended'
            ? 'Your Delivery Partner account is suspended.'
            : 'Access denied. Account is not approved for delivery operations.',
      };
    }
    const sessionId = await createDeliverySession(cred.user.uid);
    return { ok: true, user: cred.user, profile, sessionId: sessionId || undefined };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/too-many-requests') {
      return { ok: false, error: 'Too many failed attempts. Please wait a moment and try again.' };
    }
    return { ok: false, error: 'Invalid Delivery Boy ID or password.' };
  }
}

export async function sendDeliveryPasswordReset(emailOrId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const clean = emailOrId.trim();
  if (!clean) return { ok: false, message: 'Enter your registered email or Delivery Boy ID.' };
  try {
    let targetEmail = clean.includes('@') ? clean.toLowerCase() : '';
    if (!targetEmail) {
      const snap = await getDocFromServer(doc(db, 'delivery_id_directory', clean.toUpperCase()));
      if (snap.exists()) {
        targetEmail = String((snap.data() as DeliveryIdDirectoryEntry).authEmail || '');
      }
    }
    if (targetEmail) {
      await sendPasswordResetEmail(auth, targetEmail);
    }
  } catch {
    // Non-enumerating response
  }
  return {
    ok: true,
    message: 'If a matching delivery partner account exists, a password reset link has been sent.',
  };
}

// ============================================================
// Multi-Device Sessions
// ============================================================
export async function createDeliverySession(partnerUid: string): Promise<string | null> {
  try {
    const sessionId = makeId('ds');
    await setDoc(doc(db, 'delivery_sessions', sessionId), {
      sessionId,
      partnerUid,
      deviceLabel: getDeviceLabel(),
      active: true,
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
    return sessionId;
  } catch {
    return null;
  }
}

export async function fetchMyDeliverySessions(partnerUid: string): Promise<DeliverySessionRecord[]> {
  const q = query(collection(db, 'delivery_sessions'), where('partnerUid', '==', partnerUid));
  const snap = await getDocs(q);
  return sortByCreatedDesc(snap.docs.map((d) => d.data() as DeliverySessionRecord));
}

export async function revokeDeliverySession(sessionId: string): Promise<void> {
  await deleteDoc(doc(db, 'delivery_sessions', sessionId)).catch(() => {});
}

export async function revokeAllDeliverySessions(partnerUid: string): Promise<void> {
  const sessions = await fetchMyDeliverySessions(partnerUid);
  await Promise.all(sessions.map((s) => deleteDoc(doc(db, 'delivery_sessions', s.sessionId)).catch(() => {})));
}

// ============================================================
// Delivery Partner App Operations (Own Assignments Only)
// ============================================================
export async function fetchMyDeliveryAssignments(partnerUid: string): Promise<DeliveryAssignment[]> {
  const q = query(collection(db, 'delivery_assignments'), where('partnerId', '==', partnerUid));
  const snap = await getDocs(q);
  return sortByCreatedDesc(
    snap.docs.map((d) => ({ ...(d.data() as Omit<DeliveryAssignment, 'id'>), id: d.id }))
  );
}

export async function fetchMyDeliveryPayouts(partnerUid: string): Promise<DeliveryPayoutRecord[]> {
  const q = query(collection(db, 'delivery_payouts'), where('partnerId', '==', partnerUid));
  const snap = await getDocs(q);
  return sortByCreatedDesc(
    snap.docs.map((d) => ({ ...(d.data() as Omit<DeliveryPayoutRecord, 'id'>), id: d.id }))
  );
}

export async function updatePartnerAvailabilityAndLocation(
  partnerUid: string,
  updates: {
    isOnline?: boolean;
    sharingLocation?: boolean;
    currentLat?: number;
    currentLng?: number;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.isOnline === 'boolean') payload.isOnline = updates.isOnline;
  if (typeof updates.sharingLocation === 'boolean') payload.sharingLocation = updates.sharingLocation;
  if (typeof updates.currentLat === 'number' && typeof updates.currentLng === 'number') {
    payload.currentLat = updates.currentLat;
    payload.currentLng = updates.currentLng;
    payload.locationUpdatedAt = serverTimestamp();
  }
  await updateDoc(doc(db, 'delivery_partners', partnerUid), payload);
}

function sanitizeTimeline(entries: unknown): DeliveryTimelineEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((entry): entry is DeliveryTimelineEntry => Boolean(entry && typeof entry === 'object'))
    .map((entry) => {
      const clean: DeliveryTimelineEntry = {
        status: entry.status,
        at: typeof entry.at === 'string' && entry.at ? entry.at : new Date().toISOString(),
      };
      if (typeof entry.note === 'string' && entry.note.trim().length > 0) {
        clean.note = entry.note.trim().slice(0, 300);
      }
      return clean;
    });
}

function sanitizeStatusHistory(entries: unknown): TrackingStatusStep[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((entry): entry is TrackingStatusStep => Boolean(entry && typeof entry === 'object'))
    .map((entry) => {
      const clean: TrackingStatusStep = {
        status: normalizeOrderStatus(entry.status),
        at: typeof entry.at === 'string' && entry.at ? entry.at : new Date().toISOString(),
      };
      if (typeof entry.note === 'string' && entry.note.trim().length > 0) {
        clean.note = entry.note.trim().slice(0, 300);
      }
      return clean;
    });
}

function isTerminalOrderStatusValue(status?: string | null): boolean {
  return status === 'Delivered' || status === 'Cancel Order' || status === 'Cancelled';
}

export function isAllowedPartnerTransition(
  from: DeliveryAssignmentStatus,
  to: DeliveryAssignmentStatus
): boolean {
  if (from === 'Assigned' || from === 'Pending Assignment') {
    return to === 'Accepted' || to === 'Rejected';
  }
  if (from === 'Accepted') return to === 'Picked Up' || to === 'Rejected';
  if (from === 'Picked Up') return to === 'Out for Delivery' || to === 'Returned';
  if (from === 'Out for Delivery') return to === 'Delivered' || to === 'Failed' || to === 'Returned';
  if (from === 'Failed') return to === 'Out for Delivery' || to === 'Returned';
  return false;
}

function resolveSyncedOrderStatus(
  deliveryStatus: DeliveryAssignmentStatus,
  rawOrderStatus: string
): string {
  if (deliveryStatus === 'Picked Up') {
    if (
      rawOrderStatus === 'Pending' ||
      rawOrderStatus === 'Order Confirmed' ||
      rawOrderStatus === 'Confirmed' ||
      rawOrderStatus === 'Processing' ||
      rawOrderStatus === 'Ready for Pickup'
    ) {
      return 'Shipped';
    }
    return rawOrderStatus;
  }
  if (deliveryStatus === 'Out for Delivery') return 'Out for Delivery';
  if (deliveryStatus === 'Delivered') return 'Delivered';
  if (deliveryStatus === 'Failed' || deliveryStatus === 'Returned') return 'Failed Delivery';
  return rawOrderStatus;
}

export function mapDeliveryStatusToOrderStatus(
  deliveryStatus: DeliveryAssignmentStatus,
  currentOrderStatus: string
): OrderStatus {
  const norm = normalizeOrderStatus(currentOrderStatus);
  if (deliveryStatus === 'Picked Up') {
    if (
      norm === 'Pending' ||
      norm === 'Order Confirmed' ||
      norm === 'Processing' ||
      norm === 'Ready for Pickup'
    ) {
      return 'Shipped';
    }
    return norm;
  }
  if (deliveryStatus === 'Out for Delivery') return 'Out for Delivery';
  if (deliveryStatus === 'Delivered') return 'Delivered';
  if (deliveryStatus === 'Failed' || deliveryStatus === 'Returned') return 'Failed Delivery';
  return norm;
}

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function calculatePartnerStats(
  assignments: DeliveryAssignment[],
  payouts: DeliveryPayoutRecord[]
): {
  totalAssigned: number;
  active: number;
  delivered: number;
  failed: number;
  returned: number;
  rejected: number;
  codCollectedCount: number;
  codCollectedTotal: number;
  earned: number;
  paid: number;
  due: number;
} {
  const deliveredRows = assignments.filter((a) => a.status === 'Delivered');
  const failedRows = assignments.filter((a) => a.status === 'Failed');
  const returnedRows = assignments.filter((a) => a.status === 'Returned');
  const rejectedRows = assignments.filter((a) => a.status === 'Rejected');
  const activeRows = assignments.filter((a) =>
    ['Pending Assignment', 'Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'].includes(
      a.status
    )
  );
  const codDelivered = deliveredRows.filter((a) => a.paymentMethod === 'COD');
  const codCollectedTotal = codDelivered.reduce(
    (sum, a) => sum + (typeof a.codCollectedAmount === 'number' ? a.codCollectedAmount : a.orderTotal),
    0
  );
  const earned = deliveredRows.reduce((sum, a) => sum + (a.commissionAmount || 0), 0);
  const paid = payouts.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  return {
    totalAssigned: assignments.length,
    active: activeRows.length,
    delivered: deliveredRows.length,
    failed: failedRows.length,
    returned: returnedRows.length,
    rejected: rejectedRows.length,
    codCollectedCount: codDelivered.length,
    codCollectedTotal,
    earned,
    paid,
    due: Math.max(0, earned - paid),
  };
}

export interface DeliveryStatusUpdateOptions {
  note?: string;
  rejectionReason?: string;
  failureReason?: string;
  returnReason?: string;
  otpInput?: string;
  codCollected?: boolean;
  codCollectedAmount?: number;
  deliveryProofUrl?: string;
  lat?: number;
  lng?: number;
}

export function validateDeliveryStatusInput(
  nextStatus: DeliveryAssignmentStatus,
  options: DeliveryStatusUpdateOptions | undefined,
  paymentMethod: 'UPI' | 'COD',
  orderTotal: number
): {
  ok: boolean;
  error?: string;
  rejectionReason: string;
  failureReason: string;
  returnReason: string;
} {
  let rejectionReason = '';
  let failureReason = '';
  let returnReason = '';

  if (nextStatus === 'Rejected') {
    rejectionReason = (options?.rejectionReason || '').trim().slice(0, 300);
    if (rejectionReason.length < 3) {
      return {
        ok: false,
        error: 'Please enter a rejection reason (at least 3 characters).',
        rejectionReason,
        failureReason,
        returnReason,
      };
    }
  }
  if (nextStatus === 'Failed') {
    failureReason = (options?.failureReason || '').trim().slice(0, 300);
    if (failureReason.length < 3) {
      return {
        ok: false,
        error: 'Please enter a failure reason (at least 3 characters).',
        rejectionReason,
        failureReason,
        returnReason,
      };
    }
  }
  if (nextStatus === 'Returned') {
    returnReason = (options?.returnReason || '').trim().slice(0, 300);
    if (returnReason.length < 3) {
      return {
        ok: false,
        error: 'Please enter a return reason (at least 3 characters).',
        rejectionReason,
        failureReason,
        returnReason,
      };
    }
  }
  if (nextStatus === 'Delivered' && paymentMethod === 'COD') {
    if (!options?.codCollected) {
      return {
        ok: false,
        error: 'Please confirm COD cash/payment collection before marking this order Delivered.',
        rejectionReason,
        failureReason,
        returnReason,
      };
    }
    const collected =
      typeof options.codCollectedAmount === 'number' ? options.codCollectedAmount : orderTotal;
    if (Math.abs(collected - orderTotal) >= 0.01) {
      return {
        ok: false,
        error: `Collected COD amount must match the order total (${orderTotal}).`,
        rejectionReason,
        failureReason,
        returnReason,
      };
    }
  }

  return { ok: true, rejectionReason, failureReason, returnReason };
}

class DeliveryBusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DeliveryBusinessError';
  }
}

export async function updateDeliveryAssignmentStatus(
  assignment: DeliveryAssignment,
  nextStatus: DeliveryAssignmentStatus,
  options?: DeliveryStatusUpdateOptions
): Promise<{ ok: boolean; error?: string; refreshRequired?: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      error: 'You are not signed in. Please sign in with your Delivery Boy ID and password.',
    };
  }

  // Validate required reasons and COD collection before opening the transaction
  const inputCheck = validateDeliveryStatusInput(
    nextStatus,
    options,
    assignment.paymentMethod,
    assignment.orderTotal
  );
  if (!inputCheck.ok) {
    return { ok: false, error: inputCheck.error };
  }
  const { rejectionReason, failureReason, returnReason } = inputCheck;

  const nowIso = new Date().toISOString();
  const partnerRef = doc(db, 'delivery_partners', currentUser.uid);
  const assignmentRef = doc(db, 'delivery_assignments', assignment.id);
  const orderRef = doc(db, 'orders', assignment.orderId);
  const trackingRef = doc(db, 'tracking', assignment.trackingNumber);
  const lookupRef = doc(db, 'customer_order_lookup', assignment.trackingNumber);
  const accessRef = assignment.orderAccessId
    ? doc(db, 'customer_order_access', assignment.orderAccessId)
    : null;
  const historyRef = doc(db, 'order_status_history', makeId('hist'));

  // Probe whether this partner has read access to orders/{orderId} (new assignments store deliveryAssignmentId on order)
  let canSyncOrderDoc = false;
  try {
    const orderProbe = await getDoc(orderRef);
    canSyncOrderDoc = orderProbe.exists();
  } catch {
    canSyncOrderDoc = false;
  }

  try {
    await runTransaction(db, async (tx) => {
      // 1. ALL READS FIRST (Firestore transaction requirement)
      const partnerSnap = await tx.get(partnerRef);
      const latestSnap = await tx.get(assignmentRef);
      const trackingSnap = await tx.get(trackingRef);
      const lookupSnap = await tx.get(lookupRef);
      const orderSnap = canSyncOrderDoc ? await tx.get(orderRef) : null;
      const accessSnap = accessRef ? await tx.get(accessRef) : null;

      // 2. Verify authenticated Delivery Partner account & unique Delivery Boy ID
      if (!partnerSnap.exists()) {
        throw new DeliveryBusinessError('Delivery partner profile not found for this account.');
      }
      const partnerData = partnerSnap.data() as DeliveryPartnerProfile;
      if (partnerData.status !== 'approved') {
        throw new DeliveryBusinessError(
          partnerData.status === 'suspended'
            ? 'Your Delivery Partner account is currently suspended.'
            : 'Your Delivery Partner account is not approved for order updates.'
        );
      }
      const rawPartnerCode = typeof partnerData.partnerCode === 'string' ? partnerData.partnerCode : '';
      const partnerCode = rawPartnerCode.trim().toUpperCase();
      if (!partnerCode || partnerCode.length < 3) {
        throw new DeliveryBusinessError(
          'Your unique Delivery Boy ID is missing. Contact Admin to re-approve your account.'
        );
      }

      // 3. Re-read live assignment atomically to prevent race conditions / unauthorized edits
      if (!latestSnap.exists()) {
        throw new DeliveryBusinessError('This delivery assignment no longer exists.');
      }
      const latest = latestSnap.data() as Omit<DeliveryAssignment, 'id'>;

      if (latest.partnerId !== currentUser.uid) {
        throw new DeliveryBusinessError(
          'This order is assigned to a different Delivery Partner account. Ask Admin to reassign this order.'
        );
      }
      const latestCode = typeof latest.partnerCode === 'string' ? latest.partnerCode.trim().toUpperCase() : '';
      if (latestCode && latestCode !== partnerCode) {
        throw new DeliveryBusinessError(
          `Order Delivery Boy ID (${latestCode}) does not match your account Delivery Boy ID (${partnerCode}). Ask Admin to reassign this order.`
        );
      }

      const currentStatus = latest.status;

      // Re-verify mandatory COD collection against live Firestore paymentMethod/orderTotal
      const liveInputCheck = validateDeliveryStatusInput(
        nextStatus,
        options,
        latest.paymentMethod,
        latest.orderTotal
      );
      if (!liveInputCheck.ok) {
        throw new DeliveryBusinessError(liveInputCheck.error || 'Invalid status update input.');
      }

      // 4. Enforce exact status transition rules with clear messages
      if (nextStatus === 'Accepted') {
        if (currentStatus === 'Accepted') {
          throw new DeliveryBusinessError('This order has already been accepted.');
        }
        if (currentStatus === 'Rejected') {
          throw new DeliveryBusinessError('This order was already rejected and cannot be accepted.');
        }
        if (currentStatus === 'Cancelled') {
          throw new DeliveryBusinessError('This order has been cancelled and cannot be accepted.');
        }
        if (currentStatus === 'Delivered' || currentStatus === 'Returned') {
          throw new DeliveryBusinessError(
            `This order is already ${currentStatus} and cannot be accepted.`
          );
        }
        if (currentStatus !== 'Assigned' && currentStatus !== 'Pending Assignment') {
          throw new DeliveryBusinessError(
            `Order cannot be accepted from its current status (${currentStatus}).`
          );
        }
      } else {
        if (currentStatus === 'Cancelled') {
          throw new DeliveryBusinessError('This order has been cancelled.');
        }
        if (
          currentStatus === 'Delivered' ||
          currentStatus === 'Returned' ||
          currentStatus === 'Rejected'
        ) {
          throw new DeliveryBusinessError(
            `This order is already ${currentStatus} and cannot be modified.`
          );
        }
        if (currentStatus === nextStatus) {
          throw new DeliveryBusinessError(`This order is already marked as ${nextStatus}.`);
        }
        if (!isAllowedPartnerTransition(currentStatus, nextStatus)) {
          throw new DeliveryBusinessError(
            `Cannot change order status from ${currentStatus} to ${nextStatus}.`
          );
        }
      }

      // 5. Build clean Firestore assignment payload (NO undefined fields allowed!)
      const payload: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };

      if (nextStatus === 'Accepted') {
        payload.acceptedAt = serverTimestamp();
        payload.acceptedByPartnerId = currentUser.uid;
        payload.acceptedByPartnerCode = rawPartnerCode.trim();
      }
      if (nextStatus === 'Picked Up') {
        payload.pickedUpAt = serverTimestamp();
      }
      if (nextStatus === 'Out for Delivery') {
        payload.outForDeliveryAt = serverTimestamp();
      }
      if (nextStatus === 'Rejected') {
        payload.rejectionReason = rejectionReason;
      }
      if (nextStatus === 'Failed') {
        payload.failureReason = failureReason;
        payload.failedAt = serverTimestamp();
      }
      if (nextStatus === 'Returned') {
        payload.returnReason = returnReason;
        payload.returnedAt = serverTimestamp();
      }
      // Clean up accidental null optional string fields on legacy assignments so rules pass
      const latestRaw = latest as Record<string, unknown>;
      if (latestRaw.rejectionReason === null && payload.rejectionReason === undefined) {
        payload.rejectionReason = '';
      }
      if (latestRaw.failureReason === null && payload.failureReason === undefined) {
        payload.failureReason = '';
      }
      if (latestRaw.returnReason === null && payload.returnReason === undefined) {
        payload.returnReason = '';
      }
      if (latestRaw.deliveryProofUrl === null && payload.deliveryProofUrl === undefined) {
        payload.deliveryProofUrl = '';
      }
      if (options?.deliveryProofUrl) {
        payload.deliveryProofUrl = options.deliveryProofUrl;
      }
      if (typeof options?.lat === 'number' && typeof options?.lng === 'number') {
        payload.lastLat = options.lat;
        payload.lastLng = options.lng;
        payload.locationUpdatedAt = serverTimestamp();
      }
      if (nextStatus === 'Delivered') {
        const entered = (options?.otpInput || '').trim();
        if (!latest.otpVerified && entered !== latest.deliveryOtp) {
          throw new DeliveryBusinessError(
            'Invalid customer OTP. Ask the customer for the 6-digit Delivery OTP.'
          );
        }
        payload.otpVerified = true;
        payload.otpVerifiedAt = serverTimestamp();
        payload.deliveredAt = serverTimestamp();
        if (latest.paymentMethod === 'COD') {
          payload.codCollected = true;
          payload.codCollectedAmount = latest.orderTotal;
          payload.codCollectedAt = serverTimestamp();
        }
      }

      const partnerLabel = `${partnerData.fullName} (${partnerCode})`.slice(0, 100);
      const rawNote = (
        rejectionReason
          ? `Rejected by ${partnerCode}: ${rejectionReason}`
          : failureReason
          ? `Failed delivery (${partnerCode}): ${failureReason}`
          : returnReason
          ? `Returned (${partnerCode}): ${returnReason}`
          : options?.note
          ? options.note
          : nextStatus === 'Accepted'
          ? `Accepted by ${partnerCode}`
          : nextStatus === 'Picked Up'
          ? `Picked up by ${partnerCode}`
          : nextStatus === 'Out for Delivery'
          ? `Out for delivery with ${partnerCode}`
          : nextStatus === 'Delivered'
          ? latest.paymentMethod === 'COD'
            ? `Delivered by ${partnerCode} · OTP verified · COD collected (${latest.orderTotal})`
            : `Delivered by ${partnerCode} · OTP verified`
          : ''
      )
        .trim()
        .slice(0, 300);

      const nextEntry: DeliveryTimelineEntry = {
        status: nextStatus,
        at: nowIso,
      };
      if (rawNote) {
        nextEntry.note = rawNote;
      }

      payload.timeline = [...sanitizeTimeline(latest.timeline), nextEntry].slice(-40);

      // 6. ALL WRITES (atomic cross-collection sync)
      tx.update(assignmentRef, payload);

      const canUpdateCodPayment = (docPaymentMethod: unknown, docPaymentStatus: unknown): string => {
        if (
          nextStatus === 'Delivered' &&
          docPaymentMethod === 'COD' &&
          typeof docPaymentStatus === 'string'
        ) {
          return 'verified';
        }
        return typeof docPaymentStatus === 'string' ? docPaymentStatus : 'awaiting_verification';
      };

      const appendHistoryStep = (existingHistory: unknown, status: OrderStatus): TrackingStatusStep[] => {
        const entry: TrackingStatusStep = { status, at: nowIso };
        if (rawNote) entry.note = rawNote;
        return [...sanitizeStatusHistory(existingHistory), entry].slice(-30);
      };

      let historyOrderStatus: OrderStatus = mapDeliveryStatusToOrderStatus(nextStatus, 'Processing');
      let historySellerIds: string[] = [];

      const hasValidSellerIds = (d: Record<string, unknown>): boolean =>
        Array.isArray(d.sellerIds) &&
        d.sellerIds.length >= 1 &&
        d.sellerIds.length <= 20 &&
        typeof d.sellerIds[0] === 'string' &&
        d.sellerIds[0].trim().length > 0;

      const hasNoNullStr = (d: Record<string, unknown>, keys: string[]): boolean =>
        keys.every((k) => !(k in d) || typeof d[k] === 'string');

      if (trackingSnap.exists()) {
        const trk = trackingSnap.data() as Record<string, unknown>;
        const trkStatus = String(trk.status || '');
        if (Array.isArray(trk.sellerIds)) {
          historySellerIds = trk.sellerIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        }
        const canBindAssignment =
          !trk.deliveryAssignmentId || trk.deliveryAssignmentId === '' || trk.deliveryAssignmentId === assignment.id;
        const idsMatch =
          trk.orderId === latest.orderId && trk.trackingNumber === latest.trackingNumber;
        const codTotalMatches =
          nextStatus !== 'Delivered' ||
          trk.paymentMethod !== 'COD' ||
          Math.abs((Number(trk.total) || 0) - (Number(latest.orderTotal) || 0)) < 0.01;
        const shapeOk =
          hasValidSellerIds(trk) &&
          typeof trk.itemCount === 'number' &&
          trk.itemCount >= 1 &&
          Array.isArray(trk.itemsSummary) &&
          trk.itemsSummary.length >= 1 &&
          typeof trk.itemsSummary[0] === 'string' &&
          hasNoNullStr(trk, ['carrierTrackingCode', 'cancelReason', 'cancelledBy']);
        if (!isTerminalOrderStatusValue(trkStatus) && canBindAssignment && idsMatch && codTotalMatches && shapeOk) {
          const nextTrkStatus = resolveSyncedOrderStatus(nextStatus, trkStatus);
          historyOrderStatus = normalizeOrderStatus(nextTrkStatus);
          const trkPatch: Record<string, unknown> = {
            status: nextTrkStatus,
            paymentStatus: canUpdateCodPayment(trk.paymentMethod, trk.paymentStatus),
            deliveryPartner: partnerLabel,
            deliveryAssignmentId: assignment.id,
            statusHistory: appendHistoryStep(trk.statusHistory, normalizeOrderStatus(nextTrkStatus)),
            updatedAt: serverTimestamp(),
          };
          if (nextTrkStatus === 'Delivered') trkPatch.deliveredAt = serverTimestamp();
          tx.update(trackingRef, trkPatch);
        }
      }

      if (lookupSnap.exists()) {
        const lkp = lookupSnap.data() as Record<string, unknown>;
        const lkpStatus = String(lkp.status || '');
        if (!historySellerIds.length && Array.isArray(lkp.sellerIds)) {
          historySellerIds = lkp.sellerIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        }
        const canBindAssignment =
          !lkp.deliveryAssignmentId || lkp.deliveryAssignmentId === '' || lkp.deliveryAssignmentId === assignment.id;
        const idsMatch =
          lkp.orderId === latest.orderId && lkp.trackingNumber === latest.trackingNumber;
        const codTotalMatches =
          nextStatus !== 'Delivered' ||
          lkp.paymentMethod !== 'COD' ||
          Math.abs((Number(lkp.total) || 0) - (Number(latest.orderTotal) || 0)) < 0.01;
        const shapeOk =
          hasValidSellerIds(lkp) &&
          Array.isArray(lkp.items) &&
          lkp.items.length >= 1 &&
          hasNoNullStr(lkp, ['carrierTrackingCode', 'cancelReason', 'cancelledBy']);
        if (!isTerminalOrderStatusValue(lkpStatus) && canBindAssignment && idsMatch && codTotalMatches && shapeOk) {
          const nextLkpStatus = resolveSyncedOrderStatus(nextStatus, lkpStatus);
          const lkpPatch: Record<string, unknown> = {
            status: nextLkpStatus,
            paymentStatus: canUpdateCodPayment(lkp.paymentMethod, lkp.paymentStatus),
            deliveryPartner: partnerLabel,
            deliveryAssignmentId: assignment.id,
            statusHistory: appendHistoryStep(lkp.statusHistory, normalizeOrderStatus(nextLkpStatus)),
            updatedAt: serverTimestamp(),
          };
          if (nextLkpStatus === 'Delivered') lkpPatch.deliveredAt = serverTimestamp();
          tx.update(lookupRef, lkpPatch);
        }
      }

      if (accessSnap && accessSnap.exists()) {
        const acc = accessSnap.data() as Record<string, unknown>;
        const accStatus = String(acc.status || '');
        const canBindAssignment =
          !acc.deliveryAssignmentId || acc.deliveryAssignmentId === '' || acc.deliveryAssignmentId === assignment.id;
        const idsMatch =
          acc.orderId === latest.orderId && acc.trackingNumber === latest.trackingNumber;
        const codTotalMatches =
          nextStatus !== 'Delivered' ||
          acc.paymentMethod !== 'COD' ||
          Math.abs((Number(acc.total) || 0) - (Number(latest.orderTotal) || 0)) < 0.01;
        const shapeOk =
          hasValidSellerIds(acc) &&
          Array.isArray(acc.items) &&
          acc.items.length >= 1 &&
          hasNoNullStr(acc, ['carrierTrackingCode', 'cancelReason', 'cancelledBy', 'postalCode']);
        if (!isTerminalOrderStatusValue(accStatus) && canBindAssignment && idsMatch && codTotalMatches && shapeOk && accessRef) {
          const nextAccStatus = resolveSyncedOrderStatus(nextStatus, accStatus);
          const accPatch: Record<string, unknown> = {
            status: nextAccStatus,
            paymentStatus: canUpdateCodPayment(acc.paymentMethod, acc.paymentStatus),
            deliveryPartner: partnerLabel,
            deliveryAssignmentId: assignment.id,
            statusHistory: appendHistoryStep(acc.statusHistory, normalizeOrderStatus(nextAccStatus)),
            updatedAt: serverTimestamp(),
          };
          if (nextAccStatus === 'Delivered') accPatch.deliveredAt = serverTimestamp();
          tx.update(accessRef, accPatch);
        }
      }

      if (orderSnap && orderSnap.exists()) {
        const ord = orderSnap.data() as Record<string, unknown>;
        const ordStatus = String(ord.status || '');
        if (!historySellerIds.length && Array.isArray(ord.sellerIds)) {
          historySellerIds = ord.sellerIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        }
        const canBindAssignment =
          !ord.deliveryAssignmentId || ord.deliveryAssignmentId === '' || ord.deliveryAssignmentId === assignment.id;
        const idsMatch =
          ord.orderId === latest.orderId && ord.trackingNumber === latest.trackingNumber;
        const codTotalMatches =
          nextStatus !== 'Delivered' ||
          ord.paymentMethod !== 'COD' ||
          Math.abs((Number(ord.total) || 0) - (Number(latest.orderTotal) || 0)) < 0.01;
        const shapeOk =
          hasValidSellerIds(ord) &&
          Array.isArray(ord.items) &&
          ord.items.length >= 1 &&
          typeof ord.subtotal === 'number' &&
          typeof ord.discountAmount === 'number' &&
          ord.discountAmount >= 0 &&
          ord.discountAmount <= ord.subtotal &&
          hasNoNullStr(ord, ['carrierTrackingCode', 'cancelReason', 'cancelledBy', 'customerEmail', 'couponCode', 'upiRef', 'deliveryNotes']);
        if (!isTerminalOrderStatusValue(ordStatus) && canBindAssignment && idsMatch && codTotalMatches && shapeOk) {
          const nextOrdStatus = resolveSyncedOrderStatus(nextStatus, ordStatus);
          historyOrderStatus = normalizeOrderStatus(nextOrdStatus);
          const ordPatch: Record<string, unknown> = {
            status: nextOrdStatus,
            paymentStatus: canUpdateCodPayment(ord.paymentMethod, ord.paymentStatus),
            deliveryPartner: partnerLabel,
            deliveryAssignmentId: assignment.id,
            updatedAt: serverTimestamp(),
          };
          if (rawNote) ordPatch.deliveryNotes = rawNote;
          if (nextOrdStatus === 'Delivered') ordPatch.deliveredAt = serverTimestamp();
          tx.update(orderRef, ordPatch);
        }
      }

      if (historySellerIds.length > 0) {
        const histPayload: Record<string, unknown> = {
          orderId: latest.orderId,
          trackingNumber: latest.trackingNumber,
          sellerIds: historySellerIds.slice(0, 20),
          status: historyOrderStatus,
          updatedByUid: currentUser.uid,
          updatedByRole: 'courier',
          deliveryAssignmentId: assignment.id,
          createdAt: serverTimestamp(),
        };
        if (rawNote) histPayload.note = rawNote;
        tx.set(historyRef, histPayload);
      }

      // 7. Calculate & persist delivery earnings STRICTLY after successful Delivered status
      if (nextStatus === 'Delivered') {
        const commission = roundMoney(Number(latest.commissionAmount) || 0);
        tx.update(partnerRef, {
          completedDeliveries: (Number(partnerData.completedDeliveries) || 0) + 1,
          totalEarnings: roundMoney((Number(partnerData.totalEarnings) || 0) + commission),
          walletBalance: roundMoney((Number(partnerData.walletBalance) || 0) + commission),
          lastCompletedAssignmentId: assignment.id,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { ok: true };
  } catch (err) {
    if (err instanceof DeliveryBusinessError) {
      return { ok: false, error: err.message, refreshRequired: true };
    }
    const code = (err as { code?: string })?.code || '';
    const message = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied') {
      // Deep non-sensitive diagnostic check (never logs tokens, passwords, or secrets)
      let diag =
        'Permission denied by database security rules. Verify your Delivery Partner account is approved and this order is assigned to your Delivery Boy ID.';
      try {
        const [pCheck, aCheck] = await Promise.all([
          getDocFromServer(partnerRef),
          getDocFromServer(assignmentRef),
        ]);
        if (!pCheck.exists()) {
          diag = 'Permission denied: No Delivery Partner profile found for this signed-in account.';
        } else {
          const pData = pCheck.data() as DeliveryPartnerProfile;
          const pCode = (pData.partnerCode || '').trim().toUpperCase();
          if (pData.status !== 'approved') {
            diag = `Permission denied: Your Delivery Partner status is "${pData.status}", not "approved".`;
          } else if (!pCode || pCode.length < 3) {
            diag = 'Permission denied: Your account is missing a valid Delivery Boy ID. Ask Admin to re-approve your account.';
          } else if (!aCheck.exists()) {
            diag = 'Permission denied: This order assignment no longer exists or is no longer assigned to you.';
          } else {
            const aData = aCheck.data() as Record<string, unknown>;
            const aPartnerId = String(aData.partnerId || '');
            const aCode = typeof aData.partnerCode === 'string' ? aData.partnerCode.trim().toUpperCase() : '';
            const aStatus = String(aData.status || '');
            const allowedAsgKeys = new Set([
              'assignmentId', 'orderId', 'trackingNumber', 'orderAccessId', 'partnerId', 'partnerCode', 'partnerName',
              'status', 'customerName', 'customerPhone', 'shippingAddress', 'city', 'state', 'postalCode',
              'pickupSummary', 'itemCount', 'itemsSummary', 'orderTotal', 'paymentMethod',
              'codCollected', 'codCollectedAmount', 'codCollectedAt', 'commissionAmount',
              'deliveryOtp', 'otpVerified', 'otpVerifiedAt', 'acceptedAt', 'acceptedByPartnerId', 'acceptedByPartnerCode',
              'pickedUpAt', 'outForDeliveryAt', 'deliveredAt', 'failedAt', 'returnedAt',
              'deliveryProofUrl', 'rejectionReason', 'failureReason', 'returnReason',
              'lastLat', 'lastLng', 'locationUpdatedAt', 'assignedBy', 'timeline', 'createdAt', 'updatedAt',
            ]);
            const extraKeys = Object.keys(aData).filter((k) => !allowedAsgKeys.has(k));
            const invalidOtp = typeof aData.deliveryOtp !== 'string' || aData.deliveryOtp.length !== 6;
            const badNulls = ['orderAccessId', 'partnerCode', 'partnerName', 'customerName', 'customerPhone', 'shippingAddress', 'city', 'state', 'postalCode', 'pickupSummary', 'assignedBy'].filter((k) => aData[k] === null);

            if (aPartnerId !== currentUser.uid) {
              diag = 'Permission denied: This order is assigned to a different Delivery Partner UID. Ask Admin to reassign it.';
            } else if (aCode && aCode !== pCode) {
              diag = `Permission denied: Order Delivery Boy ID (${aCode}) does not match your account Delivery Boy ID (${pCode}). Ask Admin to reassign it.`;
            } else if (extraKeys.length > 0) {
              diag = `Permission denied: delivery_assignments/${assignment.id} contains unexpected field(s): ${extraKeys.join(', ')}.`;
            } else if (badNulls.length > 0) {
              diag = `Permission denied: delivery_assignments/${assignment.id} has null field(s): ${badNulls.join(', ')}.`;
            } else if (invalidOtp) {
              diag = `Permission denied: delivery_assignments/${assignment.id} has an invalid deliveryOtp. Ask Admin to reassign this order.`;
            } else {
              diag = `Permission denied while updating ${assignment.trackingNumber} (${aStatus} → ${nextStatus}). Partner ${pCode} is approved and assigned (${aPartnerId.slice(0, 6)}…).`;
            }
          }
        }
      } catch {
        // Keep clear default message if read-only diagnostic itself is denied
      }
      return {
        ok: false,
        error: diag,
        refreshRequired: true,
      };
    }
    if (code === 'aborted') {
      return {
        ok: false,
        error: 'This order was just updated concurrently. Please refresh and try again.',
        refreshRequired: true,
      };
    }
    if (code === 'failed-precondition') {
      return {
        ok: false,
        error: 'Order state changed before the update completed. Refreshing your assignments.',
        refreshRequired: true,
      };
    }
    if (code === 'unavailable' || message.toLowerCase().includes('offline')) {
      return {
        ok: false,
        error: 'Cannot reach the e MART backend. Check your internet connection and retry.',
      };
    }
    if (code === 'invalid-argument') {
      return {
        ok: false,
        error: 'Invalid status update payload rejected by Firestore. Please refresh and retry.',
      };
    }
    return {
      ok: false,
      error: `Could not update order status (${code || 'unknown error'}). Please refresh and try again.`,
    };
  }
}

export async function pushAssignmentLiveLocation(
  assignmentId: string,
  partnerUid: string,
  lat: number,
  lng: number
): Promise<void> {
  await Promise.all([
    updateDoc(doc(db, 'delivery_assignments', assignmentId), {
      lastLat: lat,
      lastLng: lng,
      locationUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {}),
    updatePartnerAvailabilityAndLocation(partnerUid, {
      sharingLocation: true,
      currentLat: lat,
      currentLng: lng,
    }).catch(() => {}),
  ]);
}

// ============================================================
// APK Release (Read only for Approved Partners & Admin)
// ============================================================
export async function fetchDeliveryAppRelease(): Promise<DeliveryAppRelease | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'delivery_app_releases', 'latest'));
    return snap.exists() ? (snap.data() as DeliveryAppRelease) : null;
  } catch {
    return null;
  }
}

export async function saveDeliveryAppReleaseAdmin(
  release: Omit<DeliveryAppRelease, 'updatedAt' | 'updatedBy'>,
  adminEmail: string
): Promise<void> {
  await setDoc(doc(db, 'delivery_app_releases', 'latest'), {
    version: release.version.trim().slice(0, 40) || '1.0.0',
    apkUrl: release.apkUrl.trim().slice(0, 500),
    fileSizeLabel: (release.fileSizeLabel || '').trim().slice(0, 40),
    sha256: (release.sha256 || '').trim().slice(0, 128),
    releaseNotes: (release.releaseNotes || '').trim().slice(0, 600),
    isReleased: Boolean(release.isReleased && release.apkUrl.trim() && release.buildStatus === 'ready'),
    buildStatus: release.buildStatus,
    updatedBy: adminEmail.slice(0, 200),
    updatedAt: serverTimestamp(),
  });
}

// ============================================================
// Customer Delivery OTP Lookup (Exact Tracking Number)
// ============================================================
export async function fetchCustomerDeliveryOtp(trackingNumber: string): Promise<{
  otp: string;
  partnerName: string;
  partnerCode: string;
} | null> {
  try {
    const snap = await getDoc(doc(db, 'customer_delivery_otp', trackingNumber));
    if (!snap.exists()) return null;
    const d = snap.data() as { otp?: string; partnerName?: string; partnerCode?: string };
    if (!d.otp) return null;
    return {
      otp: d.otp,
      partnerName: d.partnerName || 'Assigned Delivery Partner',
      partnerCode: d.partnerCode || '',
    };
  } catch {
    return null;
  }
}

// ============================================================
// Admin Delivery Management Operations
// ============================================================
export async function fetchAllDeliveryPartnersAdmin(): Promise<DeliveryPartnerProfile[]> {
  const snap = await getDocs(collection(db, 'delivery_partners'));
  return sortByCreatedDesc(snap.docs.map((d) => d.data() as DeliveryPartnerProfile));
}

export async function fetchAllDeliveryDocsAdmin(): Promise<Record<string, DeliveryPartnerDocuments>> {
  const snap = await getDocs(collection(db, 'delivery_documents'));
  const map: Record<string, DeliveryPartnerDocuments> = {};
  snap.docs.forEach((d) => {
    map[d.id] = d.data() as DeliveryPartnerDocuments;
  });
  return map;
}

export async function fetchAllAssignmentsAdmin(): Promise<DeliveryAssignment[]> {
  const snap = await getDocs(collection(db, 'delivery_assignments'));
  return sortByCreatedDesc(
    snap.docs.map((d) => ({ ...(d.data() as Omit<DeliveryAssignment, 'id'>), id: d.id }))
  );
}

export async function fetchAllDeliveryPayoutsAdmin(): Promise<DeliveryPayoutRecord[]> {
  const snap = await getDocs(collection(db, 'delivery_payouts'));
  return sortByCreatedDesc(
    snap.docs.map((d) => ({ ...(d.data() as Omit<DeliveryPayoutRecord, 'id'>), id: d.id }))
  );
}

export async function approveDeliveryPartnerAdmin(
  partner: DeliveryPartnerProfile,
  commissionPerDelivery: number
): Promise<string> {
  const code = (partner.partnerCode || generateDeliveryPartnerCode()).trim().toUpperCase();
  const batch = writeBatch(db);
  batch.update(doc(db, 'delivery_partners', partner.uid), {
    status: 'approved',
    partnerCode: code,
    commissionPerDelivery: Math.max(0, Number(commissionPerDelivery) || 40),
    rejectionReason: '',
    approvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'delivery_id_directory', code), {
    partnerCode: code,
    uid: partner.uid,
    authEmail: partner.email,
    fullName: partner.fullName,
    active: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return code;
}

export async function rejectDeliveryPartnerAdmin(
  partner: DeliveryPartnerProfile,
  reason: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'delivery_partners', partner.uid), {
    status: 'rejected',
    rejectionReason: reason.trim().slice(0, 400) || 'Verification documents incomplete.',
    isOnline: false,
    sharingLocation: false,
    updatedAt: serverTimestamp(),
  });
  if (partner.partnerCode) {
    batch.update(doc(db, 'delivery_id_directory', partner.partnerCode), {
      active: false,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function suspendDeliveryPartnerAdmin(
  partner: DeliveryPartnerProfile,
  reason?: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'delivery_partners', partner.uid), {
    status: 'suspended',
    rejectionReason: (reason || 'Suspended by Admin.').slice(0, 400),
    isOnline: false,
    sharingLocation: false,
    updatedAt: serverTimestamp(),
  });
  if (partner.partnerCode) {
    batch.update(doc(db, 'delivery_id_directory', partner.partnerCode), {
      active: false,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function updatePartnerCommissionAdmin(
  uid: string,
  commissionPerDelivery: number
): Promise<void> {
  await updateDoc(doc(db, 'delivery_partners', uid), {
    commissionPerDelivery: Math.max(0, Math.min(5000, Number(commissionPerDelivery) || 0)),
    updatedAt: serverTimestamp(),
  });
}

export async function assignOrderToPartnerAdmin(
  order: Order,
  partner: DeliveryPartnerProfile,
  adminEmail: string
): Promise<DeliveryAssignment> {
  const assignmentId = makeId('asg');
  const otp = generateDeliveryOtp();
  const sellerNames = Array.from(new Set(order.items.map((i) => i.sellerName))).join(', ');
  const nowIso = new Date().toISOString();
  const normalizedPartnerCode = (partner.partnerCode || '').trim().toUpperCase();
  const partnerLabel = `${partner.fullName} (${normalizedPartnerCode})`.trim().slice(0, 100);

  const data: Record<string, unknown> = {
    assignmentId,
    orderId: order.orderId,
    trackingNumber: order.trackingNumber,
    partnerId: partner.uid,
    partnerCode: normalizedPartnerCode,
    partnerName: partner.fullName,
    status: 'Assigned' as DeliveryAssignmentStatus,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    shippingAddress: order.shippingAddress,
    city: order.city,
    state: order.state,
    postalCode: order.postalCode,
    pickupSummary: sellerNames.slice(0, 300) || 'e MART Hub',
    itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
    itemsSummary: order.items.map((i) => `${i.title} × ${i.quantity}`).slice(0, 30),
    orderTotal: order.total,
    paymentMethod: order.paymentMethod,
    commissionAmount: partner.commissionPerDelivery || 40,
    deliveryOtp: otp,
    otpVerified: false,
    assignedBy: adminEmail.slice(0, 200),
    timeline: [
      {
        status: 'Assigned' as DeliveryAssignmentStatus,
        note: `Assigned to ${partnerLabel}`,
        at: nowIso,
      },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (order.cancelAccessId) {
    data.orderAccessId = order.cancelAccessId;
  }

  const orderSyncPatch = {
    deliveryAssignmentId: assignmentId,
    deliveryPartner: partnerLabel,
    carrierTrackingCode: (partner.partnerCode || '').slice(0, 80),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'delivery_assignments', assignmentId), data);
  batch.set(doc(db, 'customer_delivery_otp', order.trackingNumber), {
    trackingNumber: order.trackingNumber,
    otp,
    partnerName: partner.fullName,
    partnerCode: normalizedPartnerCode,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orders', order.orderId), {
    ...orderSyncPatch,
    deliveryNotes: `Assigned to ${partnerLabel}`.slice(0, 300),
  });
  batch.update(doc(db, 'tracking', order.trackingNumber), orderSyncPatch);
  batch.update(doc(db, 'customer_order_lookup', order.trackingNumber), orderSyncPatch);
  if (order.cancelAccessId) {
    batch.update(doc(db, 'customer_order_access', order.cancelAccessId), orderSyncPatch);
  }
  await batch.commit();

  return { ...(data as Omit<DeliveryAssignment, 'id'>), id: assignmentId };
}

export async function reassignDeliveryAssignmentAdmin(
  assignment: DeliveryAssignment,
  newPartner: DeliveryPartnerProfile,
  adminEmail: string
): Promise<void> {
  const otp = generateDeliveryOtp();
  const nowIso = new Date().toISOString();
  const normalizedNewCode = (newPartner.partnerCode || '').trim().toUpperCase();
  const partnerLabel = `${newPartner.fullName} (${normalizedNewCode})`.trim().slice(0, 100);
  const orderSyncPatch = {
    deliveryAssignmentId: assignment.id,
    deliveryPartner: partnerLabel,
    carrierTrackingCode: normalizedNewCode.slice(0, 80),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'delivery_assignments', assignment.id), {
    partnerId: newPartner.uid,
    partnerCode: normalizedNewCode,
    partnerName: newPartner.fullName,
    status: 'Assigned',
    commissionAmount: newPartner.commissionPerDelivery || assignment.commissionAmount || 40,
    deliveryOtp: otp,
    otpVerified: false,
    otpVerifiedAt: deleteField(),
    acceptedAt: deleteField(),
    acceptedByPartnerId: deleteField(),
    acceptedByPartnerCode: deleteField(),
    pickedUpAt: deleteField(),
    outForDeliveryAt: deleteField(),
    deliveredAt: deleteField(),
    failedAt: deleteField(),
    returnedAt: deleteField(),
    codCollected: deleteField(),
    codCollectedAmount: deleteField(),
    codCollectedAt: deleteField(),
    rejectionReason: '',
    failureReason: '',
    returnReason: '',
    assignedBy: adminEmail.slice(0, 200),
    timeline: [
      ...sanitizeTimeline(assignment.timeline),
      { status: 'Assigned', note: `Reassigned to ${partnerLabel}`, at: nowIso },
    ].slice(-40),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'customer_delivery_otp', assignment.trackingNumber), {
    trackingNumber: assignment.trackingNumber,
    otp,
    partnerName: newPartner.fullName,
    partnerCode: normalizedNewCode,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orders', assignment.orderId), {
    ...orderSyncPatch,
    deliveryNotes: `Reassigned to ${partnerLabel}`.slice(0, 300),
  });
  batch.update(doc(db, 'tracking', assignment.trackingNumber), orderSyncPatch);
  batch.update(doc(db, 'customer_order_lookup', assignment.trackingNumber), orderSyncPatch);
  if (assignment.orderAccessId) {
    batch.update(doc(db, 'customer_order_access', assignment.orderAccessId), orderSyncPatch);
  }
  await batch.commit();
}

export async function syncPartnerDeliveryEarningsAdmin(
  partner: DeliveryPartnerProfile,
  assignments: DeliveryAssignment[],
  payouts: DeliveryPayoutRecord[]
): Promise<{ totalEarned: number; completed: number; totalPaid: number; balanceDue: number }> {
  const delivered = assignments.filter(
    (a) => a.partnerId === partner.uid && a.status === 'Delivered'
  );
  const totalEarned = delivered.reduce((s, a) => s + (a.commissionAmount || 0), 0);
  const totalPaid = payouts
    .filter((p) => p.partnerId === partner.uid && p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);
  const balanceDue = Math.max(0, totalEarned - totalPaid);

  await updateDoc(doc(db, 'delivery_partners', partner.uid), {
    totalEarnings: totalEarned,
    completedDeliveries: delivered.length,
    walletBalance: balanceDue,
    updatedAt: serverTimestamp(),
  });

  return { totalEarned, completed: delivered.length, totalPaid, balanceDue };
}

export async function recordDeliveryPayoutAdmin(input: {
  partner: DeliveryPartnerProfile;
  amount: number;
  reference: string;
  note?: string;
  adminEmail: string;
}): Promise<void> {
  const payoutId = makeId('dpay');
  const nextWallet = Math.max(0, (input.partner.walletBalance || 0) - input.amount);
  const batch = writeBatch(db);
  batch.set(doc(db, 'delivery_payouts', payoutId), {
    payoutId,
    partnerId: input.partner.uid,
    partnerCode: input.partner.partnerCode || '',
    partnerName: input.partner.fullName,
    amount: input.amount,
    reference: input.reference.trim().slice(0, 100),
    note: (input.note || '').trim().slice(0, 300),
    status: 'paid',
    processedBy: input.adminEmail.slice(0, 200),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'delivery_partners', input.partner.uid), {
    walletBalance: nextWallet,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}
