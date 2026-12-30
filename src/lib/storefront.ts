import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { generateSecretHex } from './cartAndOrders';
import {
  AdminActivityLog,
  AdminPaymentSettings,
  Advertisement,
  Campaign,
  canSellerTransitionOrderStatus,
  canTransitionOrderStatus,
  Category,
  Coupon,
  DEFAULT_SETTINGS,
  Employee,
  Expense,
  generateSellerCode,
  getDeviceLabel,
  isTerminalOrderStatus,
  normalizeOrderStatus,
  Order,
  OrderStatus,
  PaymentRecord,
  PaymentRecordStatus,
  PaymentStatus,
  Payout,
  Product,
  ProductAttribute,
  ProductReview,
  ProductStatus,
  ReturnRequest,
  ReturnStatus,
  SellerDocument,
  SellerNotification,
  SellerPaymentSettings,
  SellerProfile,
  SellerSession,
  SellerStatus,
  TrackingRecord,
  TrackingStatusStep,
} from '../types/marketplace';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// Admin Activity Audit Log
export async function logAdminAction(
  action: string,
  targetId: string,
  details: string
): Promise<void> {
  const u = auth.currentUser;
  if (!u) return;
  const id = makeDocId('log');
  try {
    await setDoc(doc(db, 'admin_activity_logs', id), {
      actorUid: u.uid,
      actorEmail: (u.email || 'admin').slice(0, 200),
      action: action.slice(0, 100),
      targetId: (targetId || 'system').slice(0, 128),
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write activity log:', err);
  }
}

export async function fetchAdminActivityLogs(): Promise<AdminActivityLog[]> {
  try {
    const q = query(
      collection(db, 'admin_activity_logs'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<AdminActivityLog, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_activity_logs');
  }
}

// User Profile Sync
export async function syncUserProfile(input: {
  uid: string;
  email: string;
  fullName: string;
  role: 'seller' | 'admin';
  avatarUrl?: string;
}): Promise<void> {
  try {
    await setDoc(
      doc(db, 'profiles', input.uid),
      {
        uid: input.uid,
        email: input.email.slice(0, 200),
        fullName: (input.fullName || 'User').slice(0, 120),
        role: input.role,
        ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Profile sync skipped:', err);
  }
}

// Global Admin Payment Settings (admin_payment_settings/global)
export async function fetchAdminPaymentSettings(): Promise<AdminPaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'admin_payment_settings', 'global'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AdminPaymentSettings>) };
  } catch (error) {
    console.warn('Using default payment settings:', error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveAdminPaymentSettings(
  settings: AdminPaymentSettings
): Promise<void> {
  const payload = {
    brandName: (settings.brandName || 'e MART').trim().slice(0, 60),
    paymentName: (settings.paymentName || 'e MART Official Payments').trim().slice(0, 120),
    upiId: (settings.upiId || '').trim().slice(0, 100),
    qrCodeUrl: (settings.qrCodeUrl || '').trim().slice(0, 220000),
    instructions: (settings.instructions || '').trim().slice(0, 500),
    upiEnabled: Boolean(settings.upiEnabled),
    codEnabled: Boolean(settings.codEnabled),
    vatRate: Math.max(0, Math.min(50, Number(settings.vatRate) || 0)),
    shippingFee: Math.max(0, Math.min(5000, Number(settings.shippingFee) || 0)),
    freeShippingThreshold: Math.max(0, Number(settings.freeShippingThreshold) || 0),
    currencySymbol: (settings.currencySymbol || '₹').trim().slice(0, 8),
    defaultCommissionRate: Math.max(
      0,
      Math.min(60, Number(settings.defaultCommissionRate) || 10)
    ),
    supportEmail: (settings.supportEmail || '').trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'admin_payment_settings', 'global'), payload);
    await logAdminAction(
      'UPDATE_PAYMENT_SETTINGS',
      'global',
      `Updated UPI (${payload.upiId || 'unset'}), UPI=${payload.upiEnabled}, COD=${payload.codEnabled}, VAT=${payload.vatRate}%`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_payment_settings/global');
  }
}

// Categories
export async function fetchCategories(): Promise<Category[]> {
  try {
    const q = query(collection(db, 'categories'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Category), id: d.id }))
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function saveCategory(cat: Category): Promise<void> {
  const safeId = cat.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 80);
  try {
    await setDoc(doc(db, 'categories', safeId), {
      id: safeId,
      name: cat.name.trim().slice(0, 80),
      slug: (cat.slug || safeId).trim().toLowerCase().slice(0, 80),
      description: (cat.description || '').trim().slice(0, 240),
      icon: (cat.icon || 'Package').trim().slice(0, 40),
      sortOrder: Number(cat.sortOrder) || 1,
      active: Boolean(cat.active),
    });
    await logAdminAction('SAVE_CATEGORY', safeId, `Saved category "${cat.name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${safeId}`);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
    await logAdminAction('DELETE_CATEGORY', categoryId, `Deleted category ${categoryId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

// Products
export async function fetchActiveProducts(): Promise<Product[]> {
  try {
    const q = query(collection(db, 'products'), where('active', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Product), id: d.id }))
      .filter(
        (p) =>
          p.status !== 'blocked' &&
          p.status !== 'draft' &&
          p.status !== 'pending_approval'
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  try {
    const q = query(collection(db, 'products'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchSellerProducts(sellerId: string): Promise<Product[]> {
  try {
    const q = query(collection(db, 'products'), where('sellerId', '==', sellerId), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function upsertProduct(
  product: Partial<Product> & {
    sellerId: string;
    sellerName: string;
    title: string;
    description: string;
    categoryId: string;
    categoryName: string;
    price: number;
    mrp: number;
    stock: number;
    images: string[];
    active: boolean;
    attributes?: ProductAttribute[];
  },
  isExisting: boolean,
  isAdminAction = false
): Promise<string> {
  const id = product.id || makeDocId('prod');
  const price = Math.max(1, Number(product.price) || 1);
  const mrp = Math.max(price, Number(product.mrp) || price);
  const discountPercent = Math.min(95, Math.max(0, Math.round(((mrp - price) / mrp) * 100)));
  const stock = Math.max(0, Math.floor(Number(product.stock) || 0));
  const cleanImages = (product.images || []).filter(Boolean).slice(0, 6);
  const cleanAttributes = (product.attributes || [])
    .filter((a) => a.key.trim() && a.value.trim())
    .slice(0, 12)
    .map((a) => ({
      key: a.key.trim().slice(0, 60),
      value: a.value.trim().slice(0, 120),
    }));

  const isSellerEditingBlocked = isExisting && !isAdminAction && product.status === 'blocked';

  if (isSellerEditingBlocked) {
    // Rules allow sellers to fix content fields of blocked products without touching status/active/block fields.
    const blockedFixPayload = {
      title: product.title.trim().slice(0, 160),
      description: product.description.trim().slice(0, 2000),
      brand: (product.brand || '').trim().slice(0, 80),
      categoryId: product.categoryId.trim().slice(0, 80),
      categoryName: product.categoryName.trim().slice(0, 80),
      subcategoryId: (product.subcategoryId || '').trim().slice(0, 120),
      subcategoryName: (product.subcategoryName || '').trim().slice(0, 100),
      attributes: cleanAttributes,
      sku: (product.sku || id.toUpperCase()).trim().slice(0, 60),
      price,
      mrp,
      discountPercent,
      stock,
      images: cleanImages,
      returnable: product.returnable !== false,
      returnPolicyNote: (product.returnPolicyNote || '').trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(doc(db, 'products', id), blockedFixPayload);
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${id}`);
    }
  }

  let computedStatus: ProductStatus;
  let computedActive = Boolean(product.active);
  if (isAdminAction && product.status === 'blocked') {
    computedStatus = 'blocked';
    computedActive = false;
  } else if (product.status === 'pending_approval') {
    computedStatus = 'pending_approval';
    computedActive = false;
  } else if (product.status === 'draft' || !computedActive) {
    computedStatus = 'draft';
    computedActive = false;
  } else if (stock <= 0) {
    computedStatus = 'out_of_stock';
    computedActive = true;
  } else {
    computedStatus = 'live';
    computedActive = true;
  }

  const basePayload: Record<string, unknown> = {
    title: product.title.trim().slice(0, 160),
    description: product.description.trim().slice(0, 2000),
    brand: (product.brand || '').trim().slice(0, 80),
    categoryId: product.categoryId.trim().slice(0, 80),
    categoryName: product.categoryName.trim().slice(0, 80),
    subcategoryId: (product.subcategoryId || '').trim().slice(0, 120),
    subcategoryName: (product.subcategoryName || '').trim().slice(0, 100),
    attributes: cleanAttributes,
    sku: (product.sku || id.toUpperCase()).trim().slice(0, 60),
    price,
    mrp,
    discountPercent,
    stock,
    images: cleanImages,
    returnable: product.returnable !== false,
    returnPolicyNote: (product.returnPolicyNote || '').trim().slice(0, 240),
    status: computedStatus,
    featured: Boolean(product.featured),
    active: computedActive,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExisting) {
      await updateDoc(doc(db, 'products', id), basePayload);
    } else {
      await setDoc(doc(db, 'products', id), {
        ...basePayload,
        id,
        sellerId: product.sellerId,
        sellerName: product.sellerName.trim().slice(0, 100),
        ratingAvg: Number(product.ratingAvg ?? 0),
        reviewCount: Number(product.reviewCount ?? 0),
        unitsSold: Number(product.unitsSold ?? 0),
        createdAt: serverTimestamp(),
      });
    }
    if (isAdminAction) {
      await logAdminAction(
        isExisting ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
        id,
        `${basePayload.title} (${computedStatus})`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `products/${id}`
    );
  }
}

export async function deleteProduct(productId: string, isAdminAction = false): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
    if (isAdminAction) {
      await logAdminAction('DELETE_PRODUCT', productId, `Deleted product ${productId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

// Product Reviews
export async function fetchProductReviews(productId: string): Promise<ProductReview[]> {
  try {
    const q = query(
      collection(db, 'products', productId, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<ProductReview, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `products/${productId}/reviews`);
  }
}

export async function addProductReview(
  productId: string,
  review: { authorName: string; rating: number; title?: string; comment: string }
): Promise<void> {
  const reviewId = makeDocId('rev');
  try {
    await setDoc(doc(db, 'products', productId, 'reviews', reviewId), {
      authorName: review.authorName.trim().slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.round(review.rating))),
      title: (review.title || '').trim().slice(0, 120),
      comment: review.comment.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}/reviews/${reviewId}`);
  }
}

// Campaigns & Ads
export async function fetchCampaigns(): Promise<Campaign[]> {
  try {
    const snap = await getDocs(query(collection(db, 'campaigns'), limit(30)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Campaign, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'campaigns');
  }
}

export async function saveCampaign(c: Omit<Campaign, 'id'> & { id?: string }): Promise<void> {
  const id = c.id || makeDocId('cmp');
  try {
    await setDoc(doc(db, 'campaigns', id), {
      title: c.title.trim().slice(0, 120),
      subtitle: (c.subtitle || '').trim().slice(0, 240),
      couponCode: (c.couponCode || '').trim().toUpperCase().slice(0, 40),
      discountLabel: (c.discountLabel || '').trim().slice(0, 60),
      active: Boolean(c.active),
      startDate: (c.startDate || '').slice(0, 30),
      endDate: (c.endDate || '').slice(0, 30),
    });
    await logAdminAction('SAVE_CAMPAIGN', id, `Campaign "${c.title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `campaigns/${id}`);
  }
}

export async function deleteCampaign(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'campaigns', id));
    await logAdminAction('DELETE_CAMPAIGN', id, `Deleted campaign ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `campaigns/${id}`);
  }
}

export async function fetchAdvertisements(): Promise<Advertisement[]> {
  try {
    const snap = await getDocs(query(collection(db, 'advertisements'), limit(30)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Advertisement, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'advertisements');
  }
}

export async function saveAdvertisement(
  ad: Omit<Advertisement, 'id'> & { id?: string }
): Promise<void> {
  const id = ad.id || makeDocId('ad');
  try {
    await setDoc(doc(db, 'advertisements', id), {
      title: ad.title.trim().slice(0, 120),
      placement: ad.placement,
      targetCategory: (ad.targetCategory || '').trim().slice(0, 80),
      copy: ad.copy.trim().slice(0, 200),
      ctaText: (ad.ctaText || '').trim().slice(0, 40),
      budget: Math.max(0, Number(ad.budget) || 0),
      active: Boolean(ad.active),
    });
    await logAdminAction('SAVE_AD', id, `Advertisement "${ad.title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `advertisements/${id}`);
  }
}

export async function deleteAdvertisement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'advertisements', id));
    await logAdminAction('DELETE_AD', id, `Deleted advertisement ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `advertisements/${id}`);
  }
}

// Coupons
export async function lookupCoupon(rawCode: string): Promise<Coupon | null> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return null;
  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<Coupon, 'id'>;
    if (!data.active) return null;
    return { ...data, id: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `coupons/${code}`);
  }
}

export async function fetchCouponsAdmin(): Promise<Coupon[]> {
  try {
    const snap = await getDocs(query(collection(db, 'coupons'), limit(50)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Coupon, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coupons');
  }
}

export async function saveCoupon(c: Omit<Coupon, 'id'>): Promise<void> {
  const code = c.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
  try {
    await setDoc(doc(db, 'coupons', code), {
      code,
      description: (c.description || '').trim().slice(0, 200),
      discountType: c.discountType,
      value: Math.max(1, Number(c.value) || 1),
      minOrder: Math.max(0, Number(c.minOrder) || 0),
      maxDiscount: Math.max(0, Number(c.maxDiscount) || 0),
      usageLimit: Math.max(0, Math.floor(Number(c.usageLimit) || 0)),
      usedCount: Math.max(0, Math.floor(Number(c.usedCount) || 0)),
      active: Boolean(c.active),
      expiresAt: (c.expiresAt || '').slice(0, 40),
    });
    await logAdminAction('SAVE_COUPON', code, `Saved coupon ${code}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupons/${code}`);
  }
}

export async function deleteCoupon(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', code));
    await logAdminAction('DELETE_COUPON', code, `Deleted coupon ${code}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `coupons/${code}`);
  }
}

// Guest Checkout (Atomic Order + Public Non-PII Tracking + Payment Verification Record)
export async function placeGuestOrder(input: {
  trackingNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
  items: Order['items'];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  vatRate: number;
  vatAmount: number;
  shippingFee: number;
  total: number;
  paymentMethod: 'UPI' | 'COD';
  upiRef?: string;
}): Promise<{ orderId: string; trackingNumber: string; paymentId: string; accessId: string }> {
  const orderId = makeDocId('ord');
  const paymentId = makeDocId('pmt');
  const historyId = makeDocId('hst');
  const accessId = `acc-${generateSecretHex(16)}`;
  const safeItems = input.items.slice(0, 30);
  const sellerIds = Array.from(new Set(safeItems.map((i) => i.sellerId))).slice(0, 20);
  const paymentStatus: PaymentStatus =
    input.paymentMethod === 'UPI' ? 'awaiting_verification' : 'pending_cod';
  const itemCount = safeItems.reduce((sum, i) => sum + i.quantity, 0);
  const itemsSummary = safeItems.map((i) => `${i.title} × ${i.quantity}`);
  const digitsOnly = input.customerPhone.replace(/\D/g, '');
  const phoneLast4 = digitsOnly.slice(-4) || '0000';
  const initialHistory: TrackingStatusStep[] = [
    {
      status: 'Pending',
      note: 'Order placed successfully',
      at: new Date().toISOString(),
    },
  ];
  const lookupItems = safeItems.map((i) => ({
    productId: i.productId,
    title: i.title.trim().slice(0, 160),
    sellerId: i.sellerId,
    sellerName: i.sellerName.trim().slice(0, 100),
    price: Number(i.price),
    quantity: Math.max(1, Math.floor(i.quantity)),
    image: (i.image || '').slice(0, 220000),
    returnable: i.returnable !== false,
  }));

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    orderId,
    trackingNumber: input.trackingNumber,
    cancelAccessId: accessId,
    customerName: input.customerName.trim().slice(0, 120),
    customerEmail: (input.customerEmail || '').trim().slice(0, 200),
    customerPhone: input.customerPhone.trim().slice(0, 30),
    shippingAddress: input.shippingAddress.trim().slice(0, 300),
    city: input.city.trim().slice(0, 80),
    state: input.state.trim().slice(0, 80),
    postalCode: input.postalCode.trim().slice(0, 20),
    items: safeItems.map((i) => ({
      ...i,
      returnable: i.returnable !== false,
    })),
    sellerIds,
    subtotal: Number(input.subtotal.toFixed(2)),
    discountAmount: Number(input.discountAmount.toFixed(2)),
    couponCode: (input.couponCode || '').trim().toUpperCase().slice(0, 40),
    vatRate: input.vatRate,
    vatAmount: Number(input.vatAmount.toFixed(2)),
    shippingFee: Number(input.shippingFee.toFixed(2)),
    total: Number(input.total.toFixed(2)),
    paymentMethod: input.paymentMethod,
    paymentStatus,
    upiRef: (input.upiRef || '').trim().slice(0, 80),
    status: 'Pending',
    deliveryPartner: '',
    carrierTrackingCode: '',
    deliveryNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  safeItems.forEach((item, idx) => {
    const itemDocId = `${orderId}-item-${idx}`;
    batch.set(doc(db, 'order_items', itemDocId), {
      orderId,
      trackingNumber: input.trackingNumber,
      productId: item.productId,
      title: item.title.trim().slice(0, 160),
      sellerId: item.sellerId,
      sellerName: item.sellerName.trim().slice(0, 100),
      price: Number(item.price),
      mrp: Number(item.mrp ?? item.price),
      quantity: Math.max(1, Math.floor(item.quantity)),
      image: (item.image || '').slice(0, 220000),
      returnable: item.returnable !== false,
      fulfillmentStatus: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  batch.set(doc(db, 'order_status_history', historyId), {
    orderId,
    trackingNumber: input.trackingNumber,
    sellerIds,
    status: 'Pending',
    note: 'Order placed',
    updatedByUid: 'guest',
    updatedByRole: 'system',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tracking', input.trackingNumber), {
    trackingNumber: input.trackingNumber,
    orderId,
    sellerIds,
    status: 'Pending',
    paymentMethod: input.paymentMethod,
    paymentStatus,
    deliveryPartner: '',
    carrierTrackingCode: '',
    city: input.city.trim().slice(0, 80),
    state: input.state.trim().slice(0, 80),
    total: Number(input.total.toFixed(2)),
    itemCount,
    itemsSummary,
    statusHistory: initialHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'customer_order_lookup', input.trackingNumber), {
    trackingNumber: input.trackingNumber,
    orderId,
    phoneLast4,
    sellerIds,
    status: 'Pending',
    paymentMethod: input.paymentMethod,
    paymentStatus,
    deliveryPartner: '',
    carrierTrackingCode: '',
    city: input.city.trim().slice(0, 80),
    state: input.state.trim().slice(0, 80),
    total: Number(input.total.toFixed(2)),
    items: lookupItems,
    statusHistory: initialHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'customer_order_access', accessId), {
    accessId,
    orderId,
    trackingNumber: input.trackingNumber,
    phoneLast4,
    sellerIds,
    status: 'Pending',
    paymentMethod: input.paymentMethod,
    paymentStatus,
    deliveryPartner: '',
    carrierTrackingCode: '',
    city: input.city.trim().slice(0, 80),
    state: input.state.trim().slice(0, 80),
    postalCode: input.postalCode.trim().slice(0, 20),
    subtotal: Number(input.subtotal.toFixed(2)),
    discountAmount: Number(input.discountAmount.toFixed(2)),
    vatAmount: Number(input.vatAmount.toFixed(2)),
    shippingFee: Number(input.shippingFee.toFixed(2)),
    total: Number(input.total.toFixed(2)),
    items: lookupItems,
    statusHistory: initialHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'payments', paymentId), {
    paymentId,
    orderId,
    trackingNumber: input.trackingNumber,
    method: input.paymentMethod,
    amount: Number(input.total.toFixed(2)),
    upiRef: (input.upiRef || '').trim().slice(0, 80),
    status: paymentStatus,
    reviewNote: '',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { orderId, trackingNumber: input.trackingNumber, paymentId, accessId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function lookupTracking(trackingNumber: string): Promise<TrackingRecord | null> {
  const code = trackingNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return null;
  try {
    const snap = await getDoc(doc(db, 'tracking', code));
    if (!snap.exists()) return null;
    const data = snap.data() as TrackingRecord;
    return { ...data, status: normalizeOrderStatus(data.status) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `tracking/${code}`);
  }
}

// Payments Verification (Admin Only)
export async function fetchPaymentsAdmin(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function reviewPaymentAdmin(
  payment: PaymentRecord,
  decision: PaymentRecordStatus,
  reviewNote: string
): Promise<void> {
  const reviewer = auth.currentUser?.email || 'admin';
  const orderPaymentStatus: PaymentStatus =
    decision === 'rejected' ? 'failed' : (decision as PaymentStatus);

  const batch = writeBatch(db);
  batch.update(doc(db, 'payments', payment.paymentId), {
    status: decision,
    reviewNote: reviewNote.trim().slice(0, 300),
    reviewedBy: reviewer.slice(0, 200),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orders', payment.orderId), {
    paymentStatus: orderPaymentStatus,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'tracking', payment.trackingNumber), {
    paymentStatus: orderPaymentStatus,
    updatedAt: serverTimestamp(),
  });
  const lookupSnap = await getDoc(doc(db, 'customer_order_lookup', payment.trackingNumber));
  if (lookupSnap.exists()) {
    batch.update(doc(db, 'customer_order_lookup', payment.trackingNumber), {
      paymentStatus: orderPaymentStatus,
      updatedAt: serverTimestamp(),
    });
  }
  const orderSnapForAccess = await getDoc(doc(db, 'orders', payment.orderId));
  if (orderSnapForAccess.exists()) {
    const cancelAccessId = (orderSnapForAccess.data() as Order).cancelAccessId;
    if (cancelAccessId) {
      batch.update(doc(db, 'customer_order_access', cancelAccessId), {
        paymentStatus: orderPaymentStatus,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    await logAdminAction(
      'REVIEW_PAYMENT',
      payment.trackingNumber,
      `Marked payment ${decision} (${payment.method} ${payment.amount})${reviewNote ? ` — ${reviewNote}` : ''}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.paymentId}`);
  }
}

// Orders
export async function fetchOrdersAdmin(): Promise<Order[]> {
  try {
    const q = query(collection(db, 'orders'), limit(200));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as Omit<Order, 'id'>;
      return { ...data, id: d.id, status: normalizeOrderStatus(data.status) };
    });
    return list.sort((a, b) => {
      const toMs = (v: unknown): number => {
        if (!v) return 0;
        if (typeof v === 'object' && v !== null && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
          return (v as { toMillis: () => number }).toMillis();
        }
        if (typeof v === 'string') return Date.parse(v) || 0;
        return 0;
      };
      const tb = toMs(b.updatedAt) || toMs(b.createdAt);
      const ta = toMs(a.updatedAt) || toMs(a.createdAt);
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchSellerOrders(sellerId: string): Promise<Order[]> {
  try {
    const q = query(
      collection(db, 'orders'),
      where('sellerIds', 'array-contains', sellerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Omit<Order, 'id'>;
      return { ...data, id: d.id, status: normalizeOrderStatus(data.status) };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function updateOrderStatusAndDelivery(
  order: Order,
  updates: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    deliveryPartner?: string;
    carrierTrackingCode?: string;
    deliveryNotes?: string;
    statusNote?: string;
  },
  isAdminAction: boolean
): Promise<void> {
  const currentStatus = normalizeOrderStatus(order.status);
  const nextStatus = updates.status ? normalizeOrderStatus(updates.status) : currentStatus;
  const statusChanged = Boolean(updates.status && nextStatus !== currentStatus);

  if (!isAdminAction) {
    // Sellers can ONLY perform Accept, Reject (with reason), Processing, and Ready for Pickup.
    if (!statusChanged) {
      throw new Error('Sellers cannot modify courier or delivery details.');
    }
    if (!canSellerTransitionOrderStatus(currentStatus, nextStatus)) {
      throw new Error(
        `Permission denied: sellers cannot move orders from ${currentStatus} to ${nextStatus}. Only Admin can update delivery statuses.`
      );
    }
    if (nextStatus === 'Cancel Order' && (!updates.statusNote || updates.statusNote.trim().length < 3)) {
      throw new Error('Please provide a rejection reason (at least 3 characters).');
    }
  } else if (updates.status && !canTransitionOrderStatus(currentStatus, nextStatus)) {
    throw new Error(`Invalid transition: ${currentStatus} → ${nextStatus}`);
  }

  const actorUid = auth.currentUser?.uid || 'unknown';
  const trackingRef = doc(db, 'tracking', order.trackingNumber);
  const lookupRef = doc(db, 'customer_order_lookup', order.trackingNumber);
  const accessRef = order.cancelAccessId
    ? doc(db, 'customer_order_access', order.cancelAccessId)
    : null;

  const [trackingSnap, lookupSnap, accessSnap] = await Promise.all([
    getDoc(trackingRef),
    getDoc(lookupRef),
    accessRef ? getDoc(accessRef) : Promise.resolve(null),
  ]);

  const existingHistory: TrackingStatusStep[] = trackingSnap.exists()
    ? ((trackingSnap.data() as TrackingRecord).statusHistory || [])
    : [];
  const nextHistory: TrackingStatusStep[] = statusChanged
    ? [
        ...existingHistory,
        {
          status: nextStatus,
          note: (updates.statusNote || updates.deliveryNotes || `Status updated to ${nextStatus}`)
            .trim()
            .slice(0, 200),
          at: new Date().toISOString(),
        },
      ].slice(-30)
    : existingHistory;

  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', order.id);

  const orderPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const trackingPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const lookupPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const accessPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.status !== undefined) {
    orderPatch.status = nextStatus;
    trackingPatch.status = nextStatus;
    lookupPatch.status = nextStatus;
    accessPatch.status = nextStatus;
    if (nextStatus === 'Cancel Order' && statusChanged) {
      const actor = isAdminAction ? 'admin' : 'seller';
      orderPatch.cancelledBy = actor;
      trackingPatch.cancelledBy = actor;
      lookupPatch.cancelledBy = actor;
      accessPatch.cancelledBy = actor;
      if (updates.statusNote) {
        const cleanReason = updates.statusNote.trim().slice(0, 300);
        orderPatch.cancelReason = cleanReason;
        trackingPatch.cancelReason = cleanReason;
        lookupPatch.cancelReason = cleanReason;
        accessPatch.cancelReason = cleanReason;
      }
    }
    if (isAdminAction && nextStatus === 'Delivered' && !order.deliveredAt) {
      orderPatch.deliveredAt = serverTimestamp();
      trackingPatch.deliveredAt = serverTimestamp();
      lookupPatch.deliveredAt = serverTimestamp();
      accessPatch.deliveredAt = serverTimestamp();
    }
  }
  if (statusChanged) {
    trackingPatch.statusHistory = nextHistory;
    lookupPatch.statusHistory = nextHistory;
    accessPatch.statusHistory = nextHistory;
  }
  // Courier company, tracking ID, delivery notes, and payment status are strictly Admin-only
  if (isAdminAction) {
    if (updates.deliveryPartner !== undefined) {
      const partner = updates.deliveryPartner.trim().slice(0, 100);
      orderPatch.deliveryPartner = partner;
      trackingPatch.deliveryPartner = partner;
      lookupPatch.deliveryPartner = partner;
      accessPatch.deliveryPartner = partner;
    }
    if (updates.carrierTrackingCode !== undefined) {
      const code = updates.carrierTrackingCode.trim().slice(0, 80);
      orderPatch.carrierTrackingCode = code;
      trackingPatch.carrierTrackingCode = code;
      lookupPatch.carrierTrackingCode = code;
      accessPatch.carrierTrackingCode = code;
    }
    if (updates.deliveryNotes !== undefined) {
      orderPatch.deliveryNotes = updates.deliveryNotes.trim().slice(0, 300);
    }
    if (updates.paymentStatus !== undefined) {
      orderPatch.paymentStatus = updates.paymentStatus;
      trackingPatch.paymentStatus = updates.paymentStatus;
      lookupPatch.paymentStatus = updates.paymentStatus;
      accessPatch.paymentStatus = updates.paymentStatus;
    }
  }

  batch.update(orderRef, orderPatch);
  batch.update(trackingRef, trackingPatch);
  if (lookupSnap.exists()) {
    batch.update(lookupRef, lookupPatch);
  }
  if (accessRef && accessSnap?.exists()) {
    batch.update(accessRef, accessPatch);
  }

  if (statusChanged) {
    const historyId = makeDocId('hst');
    batch.set(doc(db, 'order_status_history', historyId), {
      orderId: order.id,
      trackingNumber: order.trackingNumber,
      sellerIds: order.sellerIds,
      status: nextStatus,
      note: (updates.statusNote || updates.deliveryNotes || `Updated to ${nextStatus}`)
        .trim()
        .slice(0, 300),
      updatedByUid: actorUid,
      updatedByRole: isAdminAction ? 'admin' : 'seller',
      createdAt: serverTimestamp(),
    });
  }

  // Sync per-item fulfillment status docs if present
  if (statusChanged) {
    try {
      const itemsQuery = isAdminAction
        ? query(collection(db, 'order_items'), where('orderId', '==', order.id), limit(30))
        : query(
            collection(db, 'order_items'),
            where('sellerId', '==', actorUid),
            limit(100)
          );
      const itemSnap = await getDocs(itemsQuery);
      itemSnap.docs.forEach((d) => {
        const data = d.data() as { orderId?: string; fulfillmentStatus?: string };
        if (
          data.orderId === order.id &&
          data.fulfillmentStatus &&
          normalizeOrderStatus(data.fulfillmentStatus) !== nextStatus &&
          !isTerminalOrderStatus(data.fulfillmentStatus) &&
          (isAdminAction
            ? canTransitionOrderStatus(data.fulfillmentStatus, nextStatus)
            : canSellerTransitionOrderStatus(data.fulfillmentStatus, nextStatus))
        ) {
          batch.update(d.ref, {
            fulfillmentStatus: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch {
      // Non-blocking for legacy orders without order_items projection docs
    }
  }

  try {
    await batch.commit();
    if (isAdminAction) {
      await logAdminAction(
        'UPDATE_ORDER',
        order.trackingNumber,
        `Status=${nextStatus}, Partner=${updates.deliveryPartner || order.deliveryPartner || 'none'}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// Sellers, Private Documents & Seller-Specific UPI/QR Settings
export async function fetchSellerProfile(uid: string): Promise<SellerProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'sellers', uid));
    if (!snap.exists()) return null;
    return snap.data() as SellerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `sellers/${uid}`);
  }
}

export async function fetchSellerDocument(uid: string): Promise<SellerDocument | null> {
  try {
    const snap = await getDoc(doc(db, 'seller_documents', uid));
    if (!snap.exists()) return null;
    return snap.data() as SellerDocument;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `seller_documents/${uid}`);
  }
}

export async function fetchSellerPaymentSettings(
  uid: string
): Promise<SellerPaymentSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'seller_payment_settings', uid));
    if (!snap.exists()) return null;
    return snap.data() as SellerPaymentSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `seller_payment_settings/${uid}`);
  }
}

export async function saveSellerPaymentSettings(
  settings: SellerPaymentSettings
): Promise<void> {
  try {
    await setDoc(doc(db, 'seller_payment_settings', settings.uid), {
      uid: settings.uid,
      displayName: settings.displayName.trim().slice(0, 120),
      upiId: settings.upiId.trim().slice(0, 100),
      qrCodeUrl: (settings.qrCodeUrl || '').trim().slice(0, 220000),
      instructions: (settings.instructions || '').trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `seller_payment_settings/${settings.uid}`
    );
  }
}

export async function registerCompleteSeller(input: {
  uid: string;
  ownerName: string;
  storeName: string;
  phone: string;
  email: string;
  address: string;
  state: string;
  district: string;
  pinCode: string;
  businessCategory: string;
  profilePhotoUrl?: string;
  storeLogoUrl?: string;
  bankAccountHolder: string;
  bankAccountNumber: string;
  ifscCode: string;
  gstNumber?: string;
  panNumber?: string;
  businessDocUrl?: string;
  businessDocName?: string;
  idProofUrl?: string;
  idProofName?: string;
  upiId: string;
  qrCodeUrl?: string;
  defaultCommissionRate: number;
}): Promise<void> {
  const batch = writeBatch(db);

  batch.set(doc(db, 'sellers', input.uid), {
    uid: input.uid,
    storeName: input.storeName.trim().slice(0, 100),
    ownerName: input.ownerName.trim().slice(0, 100),
    email: input.email.trim().slice(0, 200),
    phone: input.phone.trim().slice(0, 30),
    businessCategory: input.businessCategory.trim().slice(0, 60),
    address: input.address.trim().slice(0, 300),
    state: input.state.trim().slice(0, 80),
    district: input.district.trim().slice(0, 80),
    pinCode: input.pinCode.trim().slice(0, 20),
    profilePhotoUrl: (input.profilePhotoUrl || '').slice(0, 220000),
    storeLogoUrl: (input.storeLogoUrl || '').slice(0, 220000),
    status: 'pending',
    rejectionReason: '',
    commissionRate: input.defaultCommissionRate,
    walletBalance: 0,
    totalEarnings: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'seller_documents', input.uid), {
    uid: input.uid,
    bankAccountHolder: input.bankAccountHolder.trim().slice(0, 120),
    bankAccountNumber: input.bankAccountNumber.trim().slice(0, 60),
    ifscCode: input.ifscCode.trim().toUpperCase().slice(0, 30),
    gstNumber: (input.gstNumber || '').trim().toUpperCase().slice(0, 40),
    panNumber: (input.panNumber || '').trim().toUpperCase().slice(0, 30),
    businessDocUrl: (input.businessDocUrl || '').slice(0, 220000),
    businessDocName: (input.businessDocName || '').slice(0, 120),
    idProofUrl: (input.idProofUrl || '').slice(0, 220000),
    idProofName: (input.idProofName || '').slice(0, 120),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'seller_payment_settings', input.uid), {
    uid: input.uid,
    displayName: input.storeName.trim().slice(0, 120),
    upiId: input.upiId.trim().slice(0, 100),
    qrCodeUrl: (input.qrCodeUrl || '').slice(0, 220000),
    instructions: '',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'profiles', input.uid), {
    uid: input.uid,
    email: input.email.trim().slice(0, 200),
    fullName: input.ownerName.trim().slice(0, 120),
    role: 'seller',
    avatarUrl: (input.profilePhotoUrl || '').slice(0, 220000),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sellers/${input.uid}`);
  }
}

export async function fetchAllSellersAdmin(): Promise<SellerProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'sellers'), limit(150)));
    return snap.docs.map((d) => d.data() as SellerProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sellers');
  }
}

export async function fetchAllSellerPaymentSettingsAdmin(): Promise<SellerPaymentSettings[]> {
  try {
    const snap = await getDocs(query(collection(db, 'seller_payment_settings'), limit(150)));
    return snap.docs.map((d) => d.data() as SellerPaymentSettings);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'seller_payment_settings');
  }
}

export async function updateSellerStatusAdmin(
  seller: SellerProfile,
  status: SellerStatus,
  options?: { rejectionReason?: string; commissionRate?: number }
): Promise<string | undefined> {
  const sellerCode =
    status === 'approved' ? seller.sellerCode || generateSellerCode() : seller.sellerCode;

  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (sellerCode) patch.sellerCode = sellerCode;
  if (status === 'approved' && !seller.approvedAt) patch.approvedAt = serverTimestamp();
  if (options?.rejectionReason !== undefined) {
    patch.rejectionReason = options.rejectionReason.trim().slice(0, 400);
  }
  if (options?.commissionRate !== undefined) {
    patch.commissionRate = Math.max(0, Math.min(60, options.commissionRate));
  }

  const notifId = makeDocId('ntf');
  const titleMap: Record<SellerStatus, string> = {
    approved: 'Seller Application Approved',
    rejected: 'Seller Application Rejected',
    suspended: 'Seller Account Suspended',
    pending: 'Seller Application Under Review',
  };
  const msgMap: Record<SellerStatus, string> = {
    approved: `Your store "${seller.storeName}" is approved! Your unique Seller ID is ${sellerCode}. You can now publish products and manage orders.`,
    rejected: `Your application for "${seller.storeName}" was rejected.${options?.rejectionReason ? ` Reason: ${options.rejectionReason}` : ''}`,
    suspended: `Your store "${seller.storeName}" has been suspended.${options?.rejectionReason ? ` Reason: ${options.rejectionReason}` : ' Contact support for review.'}`,
    pending: `Your application for "${seller.storeName}" is pending review.`,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'sellers', seller.uid), patch);
  batch.set(doc(db, 'seller_notifications', notifId), {
    sellerId: seller.uid,
    title: titleMap[status],
    message: msgMap[status].slice(0, 500),
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await logAdminAction(
      `SELLER_${status.toUpperCase()}`,
      seller.uid,
      `${seller.storeName} (${sellerCode || 'no ID'})${options?.rejectionReason ? ` — ${options.rejectionReason}` : ''}`
    );
    return sellerCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sellers/${seller.uid}`);
  }
}

// Seller Notifications
export async function fetchSellerNotifications(
  sellerId: string
): Promise<SellerNotification[]> {
  try {
    const q = query(
      collection(db, 'seller_notifications'),
      where('sellerId', '==', sellerId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<SellerNotification, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'seller_notifications');
  }
}

export async function markSellerNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'seller_notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `seller_notifications/${id}`);
  }
}

// Multi-Device Seller Sessions
const SESSION_KEY_PREFIX = 'emart_device_session_';

export async function registerOrTouchSellerSession(sellerId: string): Promise<SellerSession> {
  let sessionId = '';
  try {
    sessionId = localStorage.getItem(`${SESSION_KEY_PREFIX}${sellerId}`) || '';
  } catch {
    sessionId = '';
  }
  if (!sessionId) {
    sessionId = makeDocId('sess');
    try {
      localStorage.setItem(`${SESSION_KEY_PREFIX}${sellerId}`, sessionId);
    } catch {
      // ignore
    }
  }
  const ref = doc(db, 'seller_sessions', sessionId);
  const existing = await getDoc(ref);
  const label = getDeviceLabel();

  if (existing.exists()) {
    const data = existing.data() as SellerSession;
    if (!data.active) {
      return data; // Revoked remotely!
    }
    await updateDoc(ref, { lastActiveAt: serverTimestamp(), deviceLabel: label });
    return { ...data, deviceLabel: label };
  }

  const record = {
    sessionId,
    sellerId,
    deviceLabel: label,
    active: true,
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  };
  await setDoc(ref, record);
  return { sessionId, sellerId, deviceLabel: label, active: true };
}

export async function fetchSellerSessions(sellerId: string): Promise<SellerSession[]> {
  try {
    const q = query(
      collection(db, 'seller_sessions'),
      where('sellerId', '==', sellerId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SellerSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'seller_sessions');
  }
}

export async function revokeSellerSession(sessionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'seller_sessions', sessionId), {
      active: false,
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `seller_sessions/${sessionId}`);
  }
}

// Returns & Refunds
export async function submitReturnRequest(input: {
  trackingNumber: string;
  reason: string;
  customerNote?: string;
}): Promise<string> {
  const id = makeDocId('ret');
  const code = input.trackingNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  try {
    await setDoc(doc(db, 'returns', id), {
      trackingNumber: code,
      reason: input.reason.trim().slice(0, 240),
      customerNote: (input.customerNote || '').trim().slice(0, 500),
      refundAmount: 0,
      status: 'requested',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `returns/${id}`);
  }
}

export async function fetchReturnsAdmin(): Promise<ReturnRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'returns'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<ReturnRequest, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'returns');
  }
}

export async function updateReturnAdmin(
  id: string,
  status: ReturnStatus,
  refundAmount?: number
): Promise<void> {
  const patch: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
  if (refundAmount !== undefined) patch.refundAmount = Math.max(0, Number(refundAmount) || 0);
  try {
    await updateDoc(doc(db, 'returns', id), patch);
    await logAdminAction('UPDATE_RETURN', id, `Return status -> ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `returns/${id}`);
  }
}

// Expenses
export async function fetchExpensesAdmin(): Promise<Expense[]> {
  try {
    const snap = await getDocs(query(collection(db, 'expenses'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Expense, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenses');
  }
}

export async function addExpenseAdmin(exp: Omit<Expense, 'id' | 'createdAt'>): Promise<void> {
  const id = makeDocId('exp');
  try {
    await setDoc(doc(db, 'expenses', id), {
      title: exp.title.trim().slice(0, 120),
      category: exp.category,
      amount: Math.max(0, Number(exp.amount) || 0),
      date: exp.date.slice(0, 30),
      notes: (exp.notes || '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
    await logAdminAction('ADD_EXPENSE', id, `${exp.title} (${exp.amount})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function deleteExpenseAdmin(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', id));
    await logAdminAction('DELETE_EXPENSE', id, `Deleted expense ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
  }
}

// Payouts
export async function fetchPayoutsAdmin(): Promise<Payout[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payouts'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Payout, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payouts');
  }
}

export async function fetchSellerPayouts(sellerId: string): Promise<Payout[]> {
  try {
    const q = query(collection(db, 'payouts'), where('sellerId', '==', sellerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Payout, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payouts');
  }
}

export async function createPayoutRequest(input: {
  sellerId: string;
  sellerName: string;
  amount: number;
}): Promise<void> {
  const id = makeDocId('pay');
  try {
    await setDoc(doc(db, 'payouts', id), {
      sellerId: input.sellerId,
      sellerName: input.sellerName.trim().slice(0, 100),
      amount: Math.max(1, Number(input.amount) || 1),
      status: 'requested',
      reference: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payouts/${id}`);
  }
}

export async function updatePayoutStatusAdmin(
  id: string,
  status: 'requested' | 'processed' | 'rejected',
  reference?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payouts', id), {
      status,
      reference: (reference || '').trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction('UPDATE_PAYOUT', id, `Payout ${status} ${reference || ''}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payouts/${id}`);
  }
}

// Employees
export async function fetchEmployeesAdmin(): Promise<Employee[]> {
  try {
    const snap = await getDocs(query(collection(db, 'employees'), limit(50)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Employee, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'employees');
  }
}

export async function saveEmployeeAdmin(
  emp: Omit<Employee, 'id' | 'createdAt'> & { id?: string }
): Promise<void> {
  const id = emp.id || makeDocId('emp');
  try {
    await setDoc(doc(db, 'employees', id), {
      name: emp.name.trim().slice(0, 100),
      email: emp.email.trim().slice(0, 200),
      role: emp.role,
      permissions: emp.permissions.slice(0, 12),
      active: Boolean(emp.active),
      createdAt: serverTimestamp(),
    });
    await logAdminAction('SAVE_EMPLOYEE', id, `${emp.name} (${emp.role})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${id}`);
  }
}

export async function deleteEmployeeAdmin(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', id));
    await logAdminAction('DELETE_EMPLOYEE', id, `Removed employee ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employees/${id}`);
  }
}
