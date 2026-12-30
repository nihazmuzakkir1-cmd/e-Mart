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
import { logAdminAction } from './storefront';
import {
  ALLOWED_RETURN_REASONS,
  Category,
  CustomerOrderLookup,
  normalizeOrderStatus,
  Order,
  OrderStatusHistoryEntry,
  Product,
  ProductBlockLog,
  ProductReviewRequest,
  ProductStatus,
  RefundRecord,
  RefundStatus,
  ReturnRequest,
  ReturnStatus,
  ReturnStatusProjection,
  ReviewRequestStatus,
  Subcategory,
} from '../types/marketplace';
import {
  DEFAULT_CATEGORY_SUGGESTIONS,
  DEFAULT_SUBCATEGORY_SUGGESTIONS,
} from '../data/seedCatalog';

function makeOpId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// ------------------------------------------------------------
// Direct Single-Product Lookup (supports blocked product links)
// ------------------------------------------------------------
export async function fetchProductById(productId: string): Promise<Product | null> {
  const safe = productId.trim();
  if (!safe || !/^[a-zA-Z0-9_-]{1,128}$/.test(safe)) return null;
  try {
    const snap = await getDoc(doc(db, 'products', safe));
    if (!snap.exists()) return null;
    return { ...(snap.data() as Product), id: snap.id };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// Subcategories & Taxonomy Sync
// ------------------------------------------------------------
export async function fetchSubcategories(): Promise<Subcategory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'subcategories'), limit(300)));
    return snap.docs.map((d) => ({ ...(d.data() as Subcategory), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subcategories');
  }
}

export async function saveSubcategory(sub: Subcategory): Promise<void> {
  const safeId = sub.id
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 120);
  try {
    await setDoc(doc(db, 'subcategories', safeId), {
      id: safeId,
      categoryId: sub.categoryId.trim().slice(0, 80),
      name: sub.name.trim().slice(0, 100),
      slug: (sub.slug || safeId).trim().toLowerCase().slice(0, 100),
      active: Boolean(sub.active),
    });
    await logAdminAction(
      'SAVE_SUBCATEGORY',
      safeId,
      `Saved subcategory "${sub.name}" under ${sub.categoryId}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subcategories/${safeId}`);
  }
}

export async function deleteSubcategory(subcategoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subcategories', subcategoryId));
    await logAdminAction(
      'DELETE_SUBCATEGORY',
      subcategoryId,
      `Deleted subcategory ${subcategoryId}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subcategories/${subcategoryId}`);
  }
}

export async function syncDefaultTaxonomyAdmin(
  categories: Category[] = DEFAULT_CATEGORY_SUGGESTIONS,
  subcategories: Subcategory[] = DEFAULT_SUBCATEGORY_SUGGESTIONS
): Promise<void> {
  const chunks: Array<Array<{ col: 'categories' | 'subcategories'; id: string; data: Record<string, unknown> }>> = [];
  const allOps: Array<{ col: 'categories' | 'subcategories'; id: string; data: Record<string, unknown> }> = [
    ...categories.map((c) => ({
      col: 'categories' as const,
      id: c.id,
      data: {
        id: c.id,
        name: c.name.slice(0, 80),
        slug: c.slug.slice(0, 80),
        description: (c.description || '').slice(0, 240),
        icon: (c.icon || 'Package').slice(0, 40),
        sortOrder: c.sortOrder ?? 1,
        active: Boolean(c.active),
      },
    })),
    ...subcategories.map((s) => ({
      col: 'subcategories' as const,
      id: s.id,
      data: {
        id: s.id,
        categoryId: s.categoryId,
        name: s.name.slice(0, 100),
        slug: s.slug.slice(0, 100),
        active: Boolean(s.active),
      },
    })),
  ];

  for (let i = 0; i < allOps.length; i += 400) {
    chunks.push(allOps.slice(i, i + 400));
  }

  for (const chunk of chunks) {
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(doc(db, op.col, op.id), op.data, { merge: true });
    }
    await batch.commit();
  }

  await logAdminAction(
    'SYNC_TAXONOMY',
    'categories',
    `Synced ${categories.length} main categories and ${subcategories.length} subcategories`
  );
}

// ------------------------------------------------------------
// Product Moderation: Block, Unblock, Approve, Review Requests
// ------------------------------------------------------------
export async function blockProductAdmin(
  product: Product,
  reason: string,
  note: string
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required');
  const cleanReason = reason.trim().slice(0, 120) || 'Policy violation';
  const cleanNote = note.trim().slice(0, 500);
  const logId = makeOpId('blk');
  const notifId = makeOpId('ntf');

  const batch = writeBatch(db);
  batch.update(doc(db, 'products', product.id), {
    status: 'blocked',
    active: false,
    blockReason: cleanReason,
    blockNote: cleanNote,
    blockedAt: serverTimestamp(),
    blockedBy: (actor.email || 'admin').slice(0, 200),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'product_block_logs', logId), {
    productId: product.id,
    productTitle: product.title.slice(0, 160),
    sellerId: product.sellerId,
    action: 'blocked',
    reason: cleanReason,
    note: cleanNote,
    actorUid: actor.uid,
    actorEmail: (actor.email || 'admin').slice(0, 200),
    createdAt: serverTimestamp(),
  });
  if (product.sellerId !== actor.uid) {
    batch.set(doc(db, 'seller_notifications', notifId), {
      sellerId: product.sellerId,
      title: `Product Blocked: ${product.title.slice(0, 90)}`,
      message: `Reason: ${cleanReason}.${cleanNote ? ` Details: ${cleanNote}` : ''} Update the product and click Request Review.`,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await logAdminAction(
      'BLOCK_PRODUCT',
      product.id,
      `Blocked "${product.title}" — ${cleanReason}${cleanNote ? `: ${cleanNote}` : ''}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function unblockProductAdmin(
  product: Product,
  note = '',
  publishLive = true
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required');
  const nextStatus: ProductStatus =
    publishLive ? (product.stock > 0 ? 'live' : 'out_of_stock') : 'draft';
  const cleanNote = note.trim().slice(0, 500);
  const logId = makeOpId('ublk');
  const notifId = makeOpId('ntf');

  const batch = writeBatch(db);
  batch.update(doc(db, 'products', product.id), {
    status: nextStatus,
    active: publishLive,
    blockReason: '',
    blockNote: '',
    blockedAt: null,
    blockedBy: '',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'product_block_logs', logId), {
    productId: product.id,
    productTitle: product.title.slice(0, 160),
    sellerId: product.sellerId,
    action: 'unblocked',
    reason: 'Admin unblocked product after review',
    note: cleanNote,
    actorUid: actor.uid,
    actorEmail: (actor.email || 'admin').slice(0, 200),
    createdAt: serverTimestamp(),
  });
  if (product.sellerId !== actor.uid) {
    batch.set(doc(db, 'seller_notifications', notifId), {
      sellerId: product.sellerId,
      title: `Product Unblocked: ${product.title.slice(0, 90)}`,
      message: `Your product has been unblocked and is now ${publishLive ? 'Live' : 'Draft'}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await logAdminAction(
      'UNBLOCK_PRODUCT',
      product.id,
      `Unblocked "${product.title}" -> ${nextStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function setProductLifecycleAdmin(
  product: Product,
  status: 'live' | 'draft' | 'pending_approval'
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required');
  const nextActive = status === 'live';
  const storedStatus: ProductStatus =
    status === 'live' && product.stock <= 0 ? 'out_of_stock' : status;

  try {
    await updateDoc(doc(db, 'products', product.id), {
      status: storedStatus,
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      'SET_PRODUCT_STATUS',
      product.id,
      `Set "${product.title}" status -> ${storedStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function toggleSellerProductPublish(
  product: Product,
  publish: boolean
): Promise<void> {
  if (product.status === 'blocked') {
    throw new Error('Blocked products cannot be published. Submit a review request first.');
  }
  const nextStatus: ProductStatus = publish
    ? product.stock > 0
      ? 'live'
      : 'out_of_stock'
    : 'draft';
  try {
    await updateDoc(doc(db, 'products', product.id), {
      status: nextStatus,
      active: publish,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function submitProductReviewRequest(
  product: Product,
  sellerName: string,
  sellerNote: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  const id = makeOpId('prv');
  try {
    await setDoc(doc(db, 'product_review_requests', id), {
      productId: product.id,
      productTitle: product.title.slice(0, 160),
      sellerId: user.uid,
      sellerName: sellerName.slice(0, 100),
      sellerNote: sellerNote.trim().slice(0, 500),
      previousBlockReason: (product.blockReason || 'Policy violation').slice(0, 120),
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `product_review_requests/${id}`);
  }
}

export async function fetchProductReviewRequestsAdmin(): Promise<ProductReviewRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'product_review_requests'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ProductReviewRequest, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_review_requests');
  }
}

export async function fetchSellerReviewRequests(
  sellerId: string
): Promise<ProductReviewRequest[]> {
  try {
    const q = query(
      collection(db, 'product_review_requests'),
      where('sellerId', '==', sellerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ProductReviewRequest, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_review_requests');
  }
}

export async function decideProductReviewRequestAdmin(
  request: ProductReviewRequest,
  decision: Exclude<ReviewRequestStatus, 'pending'>,
  adminNote: string
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign in required');
  const cleanNote = adminNote.trim().slice(0, 500);
  const notifId = makeOpId('ntf');
  const batch = writeBatch(db);

  batch.update(doc(db, 'product_review_requests', request.id), {
    status: decision,
    adminNote: cleanNote,
    reviewedBy: (actor.email || 'admin').slice(0, 200),
    updatedAt: serverTimestamp(),
  });

  if (decision === 'approved') {
    const prodSnap = await getDoc(doc(db, 'products', request.productId));
    const stock = prodSnap.exists() ? Number((prodSnap.data() as Product).stock || 0) : 0;
    const logId = makeOpId('ublk');
    batch.update(doc(db, 'products', request.productId), {
      status: stock > 0 ? 'live' : 'out_of_stock',
      active: true,
      blockReason: '',
      blockNote: '',
      blockedAt: null,
      blockedBy: '',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'product_block_logs', logId), {
      productId: request.productId,
      productTitle: request.productTitle.slice(0, 160),
      sellerId: request.sellerId,
      action: 'unblocked',
      reason: 'Review request approved',
      note: cleanNote,
      actorUid: actor.uid,
      actorEmail: (actor.email || 'admin').slice(0, 200),
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'seller_notifications', notifId), {
    sellerId: request.sellerId,
    title: `Review Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
    message: `"${request.productTitle}": ${
      decision === 'approved'
        ? 'Your product has been unblocked and restored to the marketplace.'
        : 'Your review request was rejected and the product remains blocked.'
    }${cleanNote ? ` Admin note: ${cleanNote}` : ''}`,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await logAdminAction(
      `REVIEW_REQ_${decision.toUpperCase()}`,
      request.productId,
      `${decision} appeal for "${request.productTitle}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_review_requests/${request.id}`);
  }
}

export async function fetchProductBlockLogsAdmin(): Promise<ProductBlockLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'product_block_logs'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ProductBlockLog, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_block_logs');
  }
}

export async function fetchSellerBlockLogs(sellerId: string): Promise<ProductBlockLog[]> {
  try {
    const q = query(
      collection(db, 'product_block_logs'),
      where('sellerId', '==', sellerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ProductBlockLog, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_block_logs');
  }
}

// ------------------------------------------------------------
// Order Status History & Secure Guest Lookup
// ------------------------------------------------------------
export async function fetchOrderStatusHistoryAdmin(): Promise<OrderStatusHistoryEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'order_status_history'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<OrderStatusHistoryEntry, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'order_status_history');
  }
}

export async function fetchSellerOrderStatusHistory(
  sellerId: string
): Promise<OrderStatusHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'order_status_history'),
      where('sellerIds', 'array-contains', sellerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<OrderStatusHistoryEntry, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'order_status_history');
  }
}

export async function lookupCustomerOrder(
  trackingNumber: string
): Promise<CustomerOrderLookup | null> {
  const code = trackingNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return null;
  try {
    const snap = await getDoc(doc(db, 'customer_order_lookup', code));
    if (!snap.exists()) return null;
    const data = snap.data() as CustomerOrderLookup;
    return { ...data, status: normalizeOrderStatus(data.status) };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// 24-Hour Return Requests & Refund Records
// ------------------------------------------------------------
export async function submitStrictReturnRequest(input: {
  orderId?: string;
  trackingNumber: string;
  productId?: string;
  productTitle?: string;
  sellerId?: string;
  reason: (typeof ALLOWED_RETURN_REASONS)[number];
  customerNote?: string;
  evidencePhotos?: string[];
  refundAmount?: number;
}): Promise<string> {
  const returnId = makeOpId('ret');
  const code = input.trackingNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanPhotos = (input.evidencePhotos || []).filter(Boolean).slice(0, 3);

  const batch = writeBatch(db);
  batch.set(doc(db, 'return_requests', returnId), {
    orderId: (input.orderId || '').slice(0, 128),
    trackingNumber: code,
    productId: (input.productId || '').slice(0, 128),
    productTitle: (input.productTitle || '').slice(0, 160),
    sellerId: (input.sellerId || '').slice(0, 128),
    reason: input.reason,
    customerNote: (input.customerNote || '').trim().slice(0, 500),
    evidencePhotos: cleanPhotos,
    refundAmount: Math.max(0, Number(input.refundAmount) || 0),
    refundStatus: 'none',
    adminNote: '',
    status: 'requested',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Check if public return_status projection exists (only create once on first request to respect security rule)
  const statusSnap = await getDoc(doc(db, 'return_status', code));
  if (!statusSnap.exists()) {
    batch.set(doc(db, 'return_status', code), {
      trackingNumber: code,
      latestReturnId: returnId,
      productTitle: (input.productTitle || '').slice(0, 160),
      reason: input.reason.slice(0, 120),
      status: 'requested',
      refundStatus: 'none',
      refundAmount: Math.max(0, Number(input.refundAmount) || 0),
      adminNote: '',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return returnId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `return_requests/${returnId}`);
  }
}

export async function fetchReturnStatusByTracking(
  trackingNumber: string
): Promise<ReturnStatusProjection | null> {
  const code = trackingNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return null;
  try {
    const snap = await getDoc(doc(db, 'return_status', code));
    if (!snap.exists()) return null;
    return snap.data() as ReturnStatusProjection;
  } catch {
    return null;
  }
}

export async function fetchReturnRequestsAdmin(): Promise<ReturnRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'return_requests'), orderBy('createdAt', 'desc'), limit(150))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ReturnRequest, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'return_requests');
  }
}

export async function fetchSellerReturnRequests(sellerId: string): Promise<ReturnRequest[]> {
  try {
    const q = query(
      collection(db, 'return_requests'),
      where('sellerId', '==', sellerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ReturnRequest, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'return_requests');
  }
}

export async function decideReturnRequestAdmin(
  ret: ReturnRequest,
  decision: ReturnStatus,
  adminNote: string,
  refundOptions?: {
    amount: number;
    method: 'UPI' | 'COD' | 'Original Source';
    reference?: string;
  }
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign in required');
  const cleanNote = adminNote.trim().slice(0, 500);
  const refundStatus: RefundStatus =
    decision === 'refunded'
      ? 'completed'
      : decision === 'approved'
      ? 'processing'
      : decision === 'rejected'
      ? 'rejected'
      : 'none';
  const amount = Math.max(0, Number(refundOptions?.amount ?? ret.refundAmount ?? 0));

  const batch = writeBatch(db);
  batch.update(doc(db, 'return_requests', ret.id), {
    status: decision,
    refundStatus,
    refundAmount: amount,
    adminNote: cleanNote,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'return_status', ret.trackingNumber),
    {
      trackingNumber: ret.trackingNumber,
      latestReturnId: ret.id,
      productTitle: (ret.productTitle || '').slice(0, 160),
      reason: ret.reason.slice(0, 120),
      status: decision,
      refundStatus,
      refundAmount: amount,
      adminNote: cleanNote,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  if (decision === 'approved' || decision === 'refunded') {
    const refundId = `rfd-${ret.id}`;
    batch.set(
      doc(db, 'refund_records', refundId),
      {
        returnId: ret.id,
        orderId: (ret.orderId || ret.trackingNumber).slice(0, 128),
        trackingNumber: ret.trackingNumber,
        sellerId: (ret.sellerId || '').slice(0, 128),
        amount,
        method: refundOptions?.method || 'Original Source',
        status: refundStatus,
        reference: (refundOptions?.reference || '').trim().slice(0, 100),
        note: cleanNote,
        processedBy: (actor.email || 'admin').slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (decision === 'refunded' && ret.orderId) {
      batch.update(doc(db, 'orders', ret.orderId), {
        paymentStatus: 'refunded',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'tracking', ret.trackingNumber), {
        paymentStatus: 'refunded',
        updatedAt: serverTimestamp(),
      });
      const lookupSnap = await getDoc(doc(db, 'customer_order_lookup', ret.trackingNumber));
      if (lookupSnap.exists()) {
        batch.update(doc(db, 'customer_order_lookup', ret.trackingNumber), {
          paymentStatus: 'refunded',
          updatedAt: serverTimestamp(),
        });
      }
      const orderSnap = await getDoc(doc(db, 'orders', ret.orderId));
      if (orderSnap.exists()) {
        const cancelAccessId = (orderSnap.data() as Order).cancelAccessId;
        if (cancelAccessId) {
          batch.update(doc(db, 'customer_order_access', cancelAccessId), {
            paymentStatus: 'refunded',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  }

  try {
    await batch.commit();
    await logAdminAction(
      `RETURN_${decision.toUpperCase()}`,
      ret.trackingNumber,
      `${decision} return request (${ret.productTitle || 'Order'}) — ${cleanNote || 'no note'}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `return_requests/${ret.id}`);
  }
}

export async function fetchRefundRecordsAdmin(): Promise<RefundRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'refund_records'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<RefundRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'refund_records');
  }
}

export async function fetchSellerRefundRecords(sellerId: string): Promise<RefundRecord[]> {
  try {
    const q = query(
      collection(db, 'refund_records'),
      where('sellerId', '==', sellerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<RefundRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'refund_records');
  }
}
