import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { logAdminAction } from './storefront';
import {
  canCustomerCancelOrder,
  CartItem,
  CartItemDoc,
  CustomerDeliveryProfile,
  CustomerOrderAccess,
  DEFAULT_CONFIG_SETTINGS,
  DEFAULT_LOCAL_PREFS,
  LocalUserPreferences,
  MarketplaceConfigSettings,
  normalizeOrderStatus,
  Product,
  SellerPreferences,
  TrackingStatusStep,
} from '../types/marketplace';

const GUEST_CART_ID_KEY = 'emart_cart_id_v1';
const ORDER_ACCESS_KEY = 'emart_order_access_v1';
const ORDER_DELIVERY_LOCAL_KEY = 'emart_order_delivery_local_v1';
const DELIVERY_PROFILE_KEY = 'emart_delivery_profile_v1';
const LOCAL_PREFS_KEY = 'emart_local_prefs_v1';

export interface SavedOrderAccessEntry {
  trackingNumber: string;
  accessId: string;
  createdAt: string;
}

export interface LocalOrderDeliveryNote {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
}

export function generateSecretHex(byteCount = 16): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function makeCancelHistoryId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `hst-c-${Date.now().toString(36)}-${rand}`;
}

// ------------------------------------------------------------
// Isolated Customer Cart Persistence (Firestore + localStorage)
// ------------------------------------------------------------
export function getOrCreateCartId(uid?: string | null): string {
  if (uid && /^[a-zA-Z0-9_-]{1,100}$/.test(uid)) {
    return `usr-${uid}`;
  }
  try {
    const existing = localStorage.getItem(GUEST_CART_ID_KEY);
    if (existing && /^gst-[a-f0-9]{24,64}$/.test(existing)) {
      return existing;
    }
    const created = `gst-${generateSecretHex(16)}`;
    localStorage.setItem(GUEST_CART_ID_KEY, created);
    return created;
  } catch {
    return `gst-${generateSecretHex(16)}`;
  }
}

export async function loadCartFromDb(cartId: string): Promise<CartItem[]> {
  try {
    const snap = await getDocs(queryLimitItems(cartId));
    return snap.docs.map((d) => {
      const data = d.data() as CartItemDoc;
      const product: Product = {
        id: data.productId,
        sellerId: data.sellerId,
        sellerName: data.sellerName,
        title: data.title,
        description: '',
        categoryId: data.categoryId,
        categoryName: data.categoryName,
        price: data.price,
        mrp: data.mrp,
        discountPercent: data.discountPercent,
        stock: data.stock,
        images: data.image ? [data.image] : [],
        returnable: data.returnable,
        ratingAvg: 0,
        reviewCount: 0,
        unitsSold: 0,
        active: true,
        status: data.stock > 0 ? 'live' : 'out_of_stock',
      };
      return { product, quantity: Math.max(1, Math.min(99, data.quantity)) };
    });
  } catch {
    return [];
  }
}

function queryLimitItems(cartId: string) {
  return collection(db, 'carts', cartId, 'items');
}

export async function upsertCartItemDb(
  cartId: string,
  product: Product,
  quantity: number,
  totalItemCount: number,
  ownerUid?: string | null
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const header: Record<string, unknown> = {
      cartId,
      ownerType: ownerUid ? 'user' : 'guest',
      itemCount: Math.max(0, Math.min(200, Math.floor(totalItemCount))),
      updatedAt: serverTimestamp(),
    };
    if (ownerUid) header.ownerUid = ownerUid;
    batch.set(doc(db, 'carts', cartId), header, { merge: true });

    const safeQty = Math.max(1, Math.min(99, Math.floor(quantity)));
    batch.set(doc(db, 'carts', cartId, 'items', product.id), {
      productId: product.id,
      quantity: safeQty,
      title: (product.title || 'Product').trim().slice(0, 160),
      sellerId: product.sellerId,
      sellerName: (product.sellerName || 'Seller').trim().slice(0, 100),
      categoryId: (product.categoryId || 'general').slice(0, 80),
      categoryName: (product.categoryName || 'General').slice(0, 80),
      price: Math.max(1, Number(product.price) || 1),
      mrp: Math.max(0, Number(product.mrp) || Number(product.price) || 1),
      discountPercent: Math.max(0, Math.min(95, Number(product.discountPercent) || 0)),
      stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
      image: (product.images[0] || '').slice(0, 220000),
      returnable: product.returnable !== false,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Keep UI responsive offline; localStorage mirror remains in sync
  }
}

export async function removeCartItemDb(
  cartId: string,
  productId: string,
  nextTotalCount: number,
  ownerUid?: string | null
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'carts', cartId, 'items', productId));
    const header: Record<string, unknown> = {
      cartId,
      ownerType: ownerUid ? 'user' : 'guest',
      itemCount: Math.max(0, Math.min(200, Math.floor(nextTotalCount))),
      updatedAt: serverTimestamp(),
    };
    if (ownerUid) header.ownerUid = ownerUid;
    batch.set(doc(db, 'carts', cartId), header, { merge: true });
    await batch.commit();
  } catch {
    // non-fatal
  }
}

export async function clearCartDb(cartId: string, ownerUid?: string | null): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'carts', cartId, 'items'));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    const header: Record<string, unknown> = {
      cartId,
      ownerType: ownerUid ? 'user' : 'guest',
      itemCount: 0,
      updatedAt: serverTimestamp(),
    };
    if (ownerUid) header.ownerUid = ownerUid;
    batch.set(doc(db, 'carts', cartId), header, { merge: true });
    await batch.commit();
  } catch {
    try {
      await deleteDoc(doc(db, 'carts', cartId));
    } catch {
      // ignore
    }
  }
}

// ------------------------------------------------------------
// Guest Order Access Vault (My Orders without login)
// ------------------------------------------------------------
export function getSavedOrderAccessEntries(): SavedOrderAccessEntry[] {
  try {
    const raw = localStorage.getItem(ORDER_ACCESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedOrderAccessEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrderAccessEntry(entry: SavedOrderAccessEntry): void {
  try {
    const cur = getSavedOrderAccessEntries();
    const next = [
      entry,
      ...cur.filter((e) => e.trackingNumber !== entry.trackingNumber && e.accessId !== entry.accessId),
    ].slice(0, 50);
    localStorage.setItem(ORDER_ACCESS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function saveLocalOrderDeliveryNote(
  trackingNumber: string,
  note: LocalOrderDeliveryNote
): void {
  try {
    const raw = localStorage.getItem(ORDER_DELIVERY_LOCAL_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LocalOrderDeliveryNote>) : {};
    map[trackingNumber.toUpperCase()] = note;
    localStorage.setItem(ORDER_DELIVERY_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getLocalOrderDeliveryNote(
  trackingNumber: string
): LocalOrderDeliveryNote | null {
  try {
    const raw = localStorage.getItem(ORDER_DELIVERY_LOCAL_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LocalOrderDeliveryNote>;
    return map[trackingNumber.toUpperCase()] || null;
  } catch {
    return null;
  }
}

export async function fetchOrderAccessByToken(
  accessId: string
): Promise<CustomerOrderAccess | null> {
  const safe = accessId.trim();
  if (!safe || !/^[a-zA-Z0-9_-]{8,128}$/.test(safe)) return null;
  try {
    const snap = await getDoc(doc(db, 'customer_order_access', safe));
    if (!snap.exists()) return null;
    const data = snap.data() as CustomerOrderAccess;
    return { ...data, status: normalizeOrderStatus(data.status) };
  } catch {
    return null;
  }
}

export async function fetchMyOrdersByTokens(
  entries: SavedOrderAccessEntry[]
): Promise<CustomerOrderAccess[]> {
  const results = await Promise.all(
    entries.slice(0, 40).map((e) => fetchOrderAccessByToken(e.accessId))
  );
  return results.filter((r): r is CustomerOrderAccess => Boolean(r));
}

export async function cancelOrderByCustomer(input: {
  access: CustomerOrderAccess;
  reason: string;
}): Promise<CustomerOrderAccess> {
  const currentStatus = normalizeOrderStatus(input.access.status);
  if (!canCustomerCancelOrder(currentStatus)) {
    throw new Error('This order has already been shipped and can no longer be cancelled.');
  }

  const cleanReason =
    input.reason.trim().slice(0, 300) || 'Cancelled by customer before shipment';
  const nextStep: TrackingStatusStep = {
    status: 'Cancel Order',
    note: `Cancelled by customer: ${cleanReason}`.slice(0, 200),
    at: new Date().toISOString(),
  };
  const nextHistory: TrackingStatusStep[] = [
    ...(input.access.statusHistory || []),
    nextStep,
  ].slice(-30);

  const historyId = makeCancelHistoryId();
  const batch = writeBatch(db);

  // 1. Update secret access document first (proof of knowledge of 128-bit accessId)
  batch.update(doc(db, 'customer_order_access', input.access.accessId), {
    status: 'Cancel Order',
    cancelledBy: 'customer',
    cancelReason: cleanReason,
    statusHistory: nextHistory,
    updatedAt: serverTimestamp(),
  });

  // 2. Update orders document (validated via getAfter on customer_order_access)
  batch.update(doc(db, 'orders', input.access.orderId), {
    status: 'Cancel Order',
    cancelledBy: 'customer',
    cancelReason: cleanReason,
    updatedAt: serverTimestamp(),
  });

  // 3. Update public non-PII tracking projection
  batch.update(doc(db, 'tracking', input.access.trackingNumber), {
    status: 'Cancel Order',
    cancelledBy: 'customer',
    cancelReason: cleanReason,
    statusHistory: nextHistory,
    updatedAt: serverTimestamp(),
  });

  // 4. Update customer_order_lookup projection if it exists
  const lookupSnap = await getDoc(
    doc(db, 'customer_order_lookup', input.access.trackingNumber)
  );
  if (lookupSnap.exists()) {
    batch.update(doc(db, 'customer_order_lookup', input.access.trackingNumber), {
      status: 'Cancel Order',
      cancelledBy: 'customer',
      cancelReason: cleanReason,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  }

  // 5. Append immutable status history record
  batch.set(doc(db, 'order_status_history', historyId), {
    orderId: input.access.orderId,
    trackingNumber: input.access.trackingNumber,
    sellerIds: input.access.sellerIds,
    status: 'Cancel Order',
    note: cleanReason,
    updatedByUid: 'customer',
    updatedByRole: 'customer',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...input.access,
      status: 'Cancel Order',
      cancelledBy: 'customer',
      cancelReason: cleanReason,
      statusHistory: nextHistory,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `customer_order_access/${input.access.accessId}`
    );
  }
}

// ------------------------------------------------------------
// Saved Customer Delivery Details & Local Preferences
// ------------------------------------------------------------
export function loadDeliveryProfile(): CustomerDeliveryProfile {
  try {
    const raw = localStorage.getItem(DELIVERY_PROFILE_KEY);
    if (!raw) {
      return {
        fullName: '',
        email: '',
        phone: '',
        shippingAddress: '',
        city: '',
        state: '',
        postalCode: '',
      };
    }
    return JSON.parse(raw) as CustomerDeliveryProfile;
  } catch {
    return {
      fullName: '',
      email: '',
      phone: '',
      shippingAddress: '',
      city: '',
      state: '',
      postalCode: '',
    };
  }
}

export function saveDeliveryProfile(profile: CustomerDeliveryProfile): void {
  try {
    localStorage.setItem(DELIVERY_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function clearDeliveryProfile(): void {
  try {
    localStorage.removeItem(DELIVERY_PROFILE_KEY);
  } catch {
    // ignore
  }
}

export function clearLocalDeviceData(): void {
  try {
    localStorage.removeItem(DELIVERY_PROFILE_KEY);
    localStorage.removeItem(LOCAL_PREFS_KEY);
    localStorage.removeItem('emart_wishlist_v1');
    localStorage.removeItem('emart_cart_v1');
  } catch {
    // ignore
  }
}

export function loadLocalPreferences(): LocalUserPreferences {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_LOCAL_PREFS;
    return { ...DEFAULT_LOCAL_PREFS, ...(JSON.parse(raw) as Partial<LocalUserPreferences>) };
  } catch {
    return DEFAULT_LOCAL_PREFS;
  }
}

export function saveLocalPreferences(prefs: LocalUserPreferences): void {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

// ------------------------------------------------------------
// Marketplace Config Settings (marketplace_settings/config)
// ------------------------------------------------------------
export async function fetchMarketplaceConfig(): Promise<MarketplaceConfigSettings> {
  try {
    const snap = await getDoc(doc(db, 'marketplace_settings', 'config'));
    if (!snap.exists()) return DEFAULT_CONFIG_SETTINGS;
    return {
      ...DEFAULT_CONFIG_SETTINGS,
      ...(snap.data() as Partial<MarketplaceConfigSettings>),
    };
  } catch {
    return DEFAULT_CONFIG_SETTINGS;
  }
}

export async function saveMarketplaceConfig(
  cfg: MarketplaceConfigSettings
): Promise<void> {
  const payload = {
    brandName: (cfg.brandName || 'e MART').trim().slice(0, 60),
    tagline: (cfg.tagline || 'Shop Smart, Live Better').trim().slice(0, 120),
    announcement: (cfg.announcement || '').trim().slice(0, 240),
    maintenanceMode: Boolean(cfg.maintenanceMode),
    supportEmail: (cfg.supportEmail || '').trim().slice(0, 160),
    supportPhone: (cfg.supportPhone || '').trim().slice(0, 40),
    orderPrefix: (cfg.orderPrefix || 'EM').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'EM',
    allowCustomerCancelBeforeShipment: Boolean(cfg.allowCustomerCancelBeforeShipment),
    returnWindowHours: Math.max(1, Math.min(720, Number(cfg.returnWindowHours) || 24)),
    activeCouriers: (cfg.activeCouriers || []).filter(Boolean).slice(0, 20),
    maxProductPhotos: Math.max(1, Math.min(10, Number(cfg.maxProductPhotos) || 6)),
    defaultLanguage: (cfg.defaultLanguage || 'en').slice(0, 16),
    aboutText: (cfg.aboutText || '').trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'marketplace_settings', 'config'), payload);
    await logAdminAction(
      'UPDATE_MARKETPLACE_CONFIG',
      'config',
      `Updated global settings (prefix=${payload.orderPrefix}, return=${payload.returnWindowHours}h, cancelBeforeShip=${payload.allowCustomerCancelBeforeShipment})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'marketplace_settings/config');
  }
}

// ------------------------------------------------------------
// Private Seller Preferences (seller_preferences/{uid})
// ------------------------------------------------------------
export async function fetchSellerPreferences(uid: string): Promise<SellerPreferences> {
  const fallback: SellerPreferences = {
    uid,
    lowStockThreshold: 5,
    orderAlerts: true,
    returnAlerts: true,
    vacationMode: false,
    language: 'en',
  };
  try {
    const snap = await getDoc(doc(db, 'seller_preferences', uid));
    if (!snap.exists()) return fallback;
    return { ...fallback, ...(snap.data() as Partial<SellerPreferences>) };
  } catch {
    return fallback;
  }
}

export async function saveSellerPreferences(prefs: SellerPreferences): Promise<void> {
  try {
    await setDoc(doc(db, 'seller_preferences', prefs.uid), {
      uid: prefs.uid,
      lowStockThreshold: Math.max(0, Math.min(1000, Math.floor(Number(prefs.lowStockThreshold) || 0))),
      orderAlerts: Boolean(prefs.orderAlerts),
      returnAlerts: Boolean(prefs.returnAlerts),
      vacationMode: Boolean(prefs.vacationMode),
      language: (prefs.language || 'en').slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `seller_preferences/${prefs.uid}`);
  }
}

export async function fetchAdminOrderAccessCount(): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'customer_order_access'));
    return snap.size;
  } catch {
    return 0;
  }
}
