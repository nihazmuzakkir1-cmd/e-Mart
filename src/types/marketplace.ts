export type OrderStatus =
  | 'Pending'
  | 'Order Confirmed'
  | 'Processing'
  | 'Ready for Pickup'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Failed Delivery'
  | 'Cancel Order';

export type LegacyOrderStatus = OrderStatus | 'Confirmed' | 'Cancelled';

export type ProductStatus =
  | 'draft'
  | 'pending_approval'
  | 'live'
  | 'blocked'
  | 'out_of_stock';

export type PaymentMethod = 'UPI' | 'COD';

export type PaymentStatus =
  | 'awaiting_verification'
  | 'pending_cod'
  | 'verified'
  | 'failed'
  | 'refunded';

export type PaymentRecordStatus =
  | 'awaiting_verification'
  | 'pending_cod'
  | 'verified'
  | 'rejected'
  | 'refunded';

export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'refunded';

export type RefundStatus = 'none' | 'pending' | 'processing' | 'completed' | 'rejected';

export type ReviewRequestStatus = 'pending' | 'approved' | 'rejected';

export type ExpenseCategory =
  | 'Marketing'
  | 'Logistics'
  | 'Operations'
  | 'Technology'
  | 'Tax'
  | 'Other';

export type EmployeeRole =
  | 'Operations'
  | 'Finance'
  | 'Support'
  | 'Catalog Manager'
  | 'Delivery Coordinator';

export const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Order Confirmed',
  'Processing',
  'Ready for Pickup',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Failed Delivery',
  'Cancel Order',
];

export const SELLER_ALLOWED_STATUSES: OrderStatus[] = [
  'Order Confirmed',
  'Processing',
  'Ready for Pickup',
  'Cancel Order',
];

export const ADMIN_DELIVERY_STATUSES: OrderStatus[] = [
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Failed Delivery',
];

// Customer-facing 6-step delivery progress bar
export const FULFILLMENT_STEPS: OrderStatus[] = [
  'Order Confirmed',
  'Processing',
  'Ready for Pickup',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

// Strictly enforced Seller transitions (NO delivery status updates allowed)
export const SELLER_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Order Confirmed', 'Cancel Order'],
  'Order Confirmed': ['Processing', 'Ready for Pickup', 'Cancel Order'],
  Processing: ['Ready for Pickup', 'Cancel Order'],
  'Ready for Pickup': [],
  Shipped: [],
  'Out for Delivery': [],
  Delivered: [],
  'Failed Delivery': [],
  'Cancel Order': [],
};

// Admin / authorized courier API transitions
export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Order Confirmed', 'Processing', 'Ready for Pickup', 'Shipped', 'Cancel Order'],
  'Order Confirmed': ['Processing', 'Ready for Pickup', 'Shipped', 'Cancel Order'],
  Processing: ['Ready for Pickup', 'Shipped', 'Cancel Order'],
  'Ready for Pickup': ['Shipped', 'Out for Delivery', 'Delivered', 'Cancel Order'],
  Shipped: ['Out for Delivery', 'Delivered', 'Failed Delivery'],
  'Out for Delivery': ['Delivered', 'Failed Delivery'],
  Delivered: [],
  'Failed Delivery': ['Out for Delivery', 'Delivered', 'Cancel Order'],
  'Cancel Order': [],
};

export function normalizeOrderStatus(raw?: string | null): OrderStatus {
  switch (raw) {
    case 'Pending':
      return 'Pending';
    case 'Order Confirmed':
    case 'Confirmed':
      return 'Order Confirmed';
    case 'Processing':
      return 'Processing';
    case 'Ready for Pickup':
      return 'Ready for Pickup';
    case 'Shipped':
      return 'Shipped';
    case 'Out for Delivery':
      return 'Out for Delivery';
    case 'Delivered':
      return 'Delivered';
    case 'Failed Delivery':
      return 'Failed Delivery';
    case 'Cancel Order':
    case 'Cancelled':
      return 'Cancel Order';
    default:
      return 'Pending';
  }
}

export function canCustomerCancelOrder(status?: string | null): boolean {
  const norm = normalizeOrderStatus(status);
  return norm === 'Pending' || norm === 'Order Confirmed' || norm === 'Processing';
}

export function isDeliveredOrder(status?: string | null): boolean {
  return normalizeOrderStatus(status) === 'Delivered';
}

export function isCancelledOrder(status?: string | null): boolean {
  return normalizeOrderStatus(status) === 'Cancel Order';
}

export function isActiveOrder(status?: string | null): boolean {
  const norm = normalizeOrderStatus(status);
  return norm !== 'Delivered' && norm !== 'Cancel Order';
}

export function isTerminalOrderStatus(status?: string | null): boolean {
  return !isActiveOrder(status);
}

export function isSellerAllowedStatus(status?: string | null): boolean {
  const norm = normalizeOrderStatus(status);
  return SELLER_ALLOWED_STATUSES.includes(norm);
}

export function canSellerTransitionOrderStatus(from: string, to: OrderStatus): boolean {
  const normFrom = normalizeOrderStatus(from);
  return (SELLER_ORDER_TRANSITIONS[normFrom] || []).includes(to);
}

export function canTransitionOrderStatus(from: string, to: OrderStatus): boolean {
  const normFrom = normalizeOrderStatus(from);
  if (normFrom === to) return true;
  return (VALID_ORDER_TRANSITIONS[normFrom] || []).includes(to);
}

export function generateCarrierTrackingCode(partner?: string): string {
  const prefix = (partner || 'EM')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3) || 'AWB';
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${ts}${rand}`;
}

export const BLOCK_REASONS = [
  'Suspicious pricing',
  'Misleading product information',
  'Incorrect product images',
  'Policy violation',
  'Quality concern',
  'Other',
] as const;

export const ALLOWED_RETURN_REASONS = [
  'Damaged product delivered',
  'Wrong product delivered',
] as const;

export const RETURN_WINDOW_MS = 24 * 60 * 60 * 1000;

export const DELIVERY_PARTNERS = [
  'BlueDart Express',
  'Delhivery Surface',
  'DTDC Priority',
  'Ecom Express',
  'e MART Fleet',
  'XpressBees',
];

export const BRAND_LOGO_PATH =
  '/assets/aistudio/file_000000009ce092129ac81bf0985aca13_06e0cb8d.png';

export const LIMITS = {
  id: 128,
  title: 160,
  description: 2000,
  shortText: 120,
  longNote: 500,
  address: 300,
  maxImages: 6,
  maxEvidencePhotos: 3,
  maxAttributes: 12,
  maxItems: 30,
  maxSellersPerOrder: 20,
  maxPermissions: 12,
  maxImageBytes: 180000,
};

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  sortOrder?: number;
  active: boolean;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  active: boolean;
}

export interface ProductAttribute {
  key: string;
  value: string;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  brand?: string;
  categoryId: string;
  categoryName: string;
  subcategoryId?: string;
  subcategoryName?: string;
  attributes?: ProductAttribute[];
  sku?: string;
  price: number;
  mrp: number;
  discountPercent: number;
  stock: number;
  images: string[];
  returnable?: boolean;
  returnPolicyNote?: string;
  status?: ProductStatus;
  blockReason?: string;
  blockNote?: string;
  blockedAt?: unknown;
  blockedBy?: string;
  ratingAvg: number;
  reviewCount: number;
  unitsSold: number;
  featured?: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getEffectiveProductStatus(product: Product): ProductStatus {
  if (product.status === 'blocked') return 'blocked';
  if (product.status === 'pending_approval') return 'pending_approval';
  if (product.status === 'draft' || (!product.active && product.status !== 'out_of_stock')) {
    return 'draft';
  }
  if (product.stock <= 0) return 'out_of_stock';
  return 'live';
}

export function getProductStatusMeta(status: ProductStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'live':
      return {
        label: 'Live',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'pending_approval':
      return {
        label: 'Pending Approval',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'blocked':
      return {
        label: 'Blocked',
        className: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'out_of_stock':
      return {
        label: 'Out of Stock',
        className: 'bg-orange-50 text-orange-800 border-orange-200',
      };
    default:
      return {
        label: 'Draft',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export interface ProductBlockLog {
  id: string;
  productId: string;
  productTitle: string;
  sellerId: string;
  action: 'blocked' | 'unblocked';
  reason: string;
  note?: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface ProductReviewRequest {
  id: string;
  productId: string;
  productTitle: string;
  sellerId: string;
  sellerName: string;
  sellerNote: string;
  previousBlockReason?: string;
  status: ReviewRequestStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  createdAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  title: string;
  sellerId: string;
  sellerName: string;
  price: number;
  mrp: number;
  quantity: number;
  image: string;
  returnable?: boolean;
}

export interface OrderItemDoc extends OrderItem {
  id: string;
  orderId: string;
  trackingNumber: string;
  fulfillmentStatus: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  trackingNumber: string;
  sellerIds: string[];
  status: OrderStatus;
  note?: string;
  updatedByUid?: string;
  updatedByRole: 'system' | 'admin' | 'seller' | 'courier' | 'customer';
  deliveryAssignmentId?: string;
  createdAt?: unknown;
}

export interface Order {
  id: string;
  orderId: string;
  trackingNumber: string;
  cancelAccessId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
  items: OrderItem[];
  sellerIds: string[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  vatRate: number;
  vatAmount: number;
  shippingFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiRef?: string;
  status: OrderStatus;
  cancelledBy?: 'customer' | 'seller' | 'admin';
  cancelReason?: string;
  deliveryPartner?: string;
  carrierTrackingCode?: string;
  deliveryAssignmentId?: string;
  deliveryNotes?: string;
  deliveredAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  paymentId: string;
  orderId: string;
  trackingNumber: string;
  method: PaymentMethod;
  amount: number;
  upiRef?: string;
  status: PaymentRecordStatus;
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrackingStatusStep {
  status: OrderStatus;
  note?: string;
  at: string;
}

export interface TrackingRecord {
  trackingNumber: string;
  orderId: string;
  sellerIds: string[];
  status: OrderStatus;
  cancelledBy?: 'customer' | 'seller' | 'admin';
  cancelReason?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryPartner?: string;
  carrierTrackingCode?: string;
  deliveryAssignmentId?: string;
  city: string;
  state: string;
  total: number;
  itemCount: number;
  itemsSummary: string[];
  deliveredAt?: unknown;
  statusHistory?: TrackingStatusStep[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerOrderLookupItem {
  productId: string;
  title: string;
  sellerId: string;
  sellerName: string;
  price: number;
  quantity: number;
  image: string;
  returnable: boolean;
}

export interface CustomerOrderLookup {
  trackingNumber: string;
  orderId: string;
  phoneLast4: string;
  sellerIds: string[];
  status: OrderStatus;
  cancelledBy?: 'customer' | 'seller' | 'admin';
  cancelReason?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryPartner?: string;
  carrierTrackingCode?: string;
  deliveryAssignmentId?: string;
  city: string;
  state: string;
  total: number;
  items: CustomerOrderLookupItem[];
  deliveredAt?: unknown;
  statusHistory?: TrackingStatusStep[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerOrderAccess {
  accessId: string;
  orderId: string;
  trackingNumber: string;
  phoneLast4: string;
  sellerIds: string[];
  status: OrderStatus;
  cancelledBy?: 'customer' | 'seller' | 'admin';
  cancelReason?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryPartner?: string;
  carrierTrackingCode?: string;
  city: string;
  state: string;
  postalCode?: string;
  subtotal: number;
  discountAmount: number;
  vatAmount: number;
  shippingFee: number;
  total: number;
  items: CustomerOrderLookupItem[];
  deliveredAt?: unknown;
  statusHistory?: TrackingStatusStep[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartDoc {
  cartId: string;
  ownerType: 'guest' | 'user';
  ownerUid?: string;
  itemCount: number;
  updatedAt?: unknown;
}

export interface CartItemDoc {
  productId: string;
  quantity: number;
  title: string;
  sellerId: string;
  sellerName: string;
  categoryId: string;
  categoryName: string;
  price: number;
  mrp: number;
  discountPercent: number;
  stock: number;
  image: string;
  returnable: boolean;
  updatedAt?: unknown;
}

export interface CustomerDeliveryProfile {
  fullName: string;
  email: string;
  phone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface MarketplaceConfigSettings {
  brandName: string;
  tagline: string;
  announcement: string;
  maintenanceMode: boolean;
  supportEmail: string;
  supportPhone: string;
  orderPrefix: string;
  allowCustomerCancelBeforeShipment: boolean;
  returnWindowHours: number;
  activeCouriers: string[];
  maxProductPhotos: number;
  defaultLanguage: string;
  aboutText: string;
  updatedAt?: unknown;
}

export const DEFAULT_CONFIG_SETTINGS: MarketplaceConfigSettings = {
  brandName: 'e MART',
  tagline: 'Shop Smart, Live Better',
  announcement: '',
  maintenanceMode: false,
  supportEmail: 'support@emart.store',
  supportPhone: '',
  orderPrefix: 'EM',
  allowCustomerCancelBeforeShipment: true,
  returnWindowHours: 24,
  activeCouriers: DELIVERY_PARTNERS,
  maxProductPhotos: 6,
  defaultLanguage: 'en',
  aboutText:
    'e MART is a multi-vendor online marketplace designed for fast guest checkout, UPI Dynamic QR and Cash on Delivery payments, real-time order tracking, and independent verified sellers.',
};

export interface SellerPreferences {
  uid: string;
  lowStockThreshold: number;
  orderAlerts: boolean;
  returnAlerts: boolean;
  vacationMode: boolean;
  language: string;
  updatedAt?: unknown;
}

export interface LocalUserPreferences {
  language: string;
  orderUpdateAlerts: boolean;
  promoAlerts: boolean;
}

export const DEFAULT_LOCAL_PREFS: LocalUserPreferences = {
  language: 'en',
  orderUpdateAlerts: true,
  promoAlerts: false,
};

export interface CustomerAccountProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  photoUrl: string;
  language: string;
  orderUpdateAlerts: boolean;
  deliveryAlerts: boolean;
  promoAlerts: boolean;
  wishlistIds: string[];
  authProvider?: string;
  emailVerified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerOrderRef {
  orderId: string;
  trackingNumber: string;
  accessId: string;
  status?: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: string;
  total: number;
  itemCount: number;
  itemsSummary?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerReturnRef {
  returnId: string;
  orderId?: string;
  trackingNumber: string;
  productTitle?: string;
  reason: string;
  refundAmount?: number;
  createdAt?: unknown;
}

export interface SellerProfile {
  uid: string;
  sellerCode?: string;
  storeName: string;
  ownerName: string;
  email: string;
  phone: string;
  businessCategory: string;
  address?: string;
  state?: string;
  district?: string;
  pinCode?: string;
  profilePhotoUrl?: string;
  storeLogoUrl?: string;
  status: SellerStatus;
  rejectionReason?: string;
  commissionRate: number;
  walletBalance: number;
  totalEarnings: number;
  approvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SellerDocument {
  uid: string;
  bankAccountHolder: string;
  bankAccountNumber: string;
  ifscCode: string;
  gstNumber?: string;
  panNumber?: string;
  businessDocUrl?: string;
  businessDocName?: string;
  idProofUrl?: string;
  idProofName?: string;
  updatedAt?: unknown;
}

export interface SellerPaymentSettings {
  uid: string;
  displayName: string;
  upiId: string;
  qrCodeUrl?: string;
  instructions?: string;
  updatedAt?: unknown;
}

export interface AdminPaymentSettings {
  brandName: string;
  paymentName: string;
  upiId: string;
  qrCodeUrl?: string;
  instructions?: string;
  upiEnabled: boolean;
  codEnabled: boolean;
  vatRate: number;
  shippingFee: number;
  freeShippingThreshold: number;
  currencySymbol: string;
  defaultCommissionRate: number;
  supportEmail: string;
  updatedAt?: unknown;
}

export type MarketplaceSettings = AdminPaymentSettings;

export interface SellerSession {
  sessionId: string;
  sellerId: string;
  deviceLabel: string;
  active: boolean;
  createdAt?: unknown;
  lastActiveAt?: unknown;
}

export interface SellerNotification {
  id: string;
  sellerId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AdminActivityLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discountType: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount?: number;
  usageLimit?: number;
  usedCount?: number;
  active: boolean;
  expiresAt?: string;
}

export interface Campaign {
  id: string;
  title: string;
  subtitle?: string;
  couponCode?: string;
  discountLabel?: string;
  active: boolean;
  startDate?: string;
  endDate?: string;
}

export interface Advertisement {
  id: string;
  title: string;
  placement: 'catalog_strip' | 'category_header' | 'checkout_note';
  targetCategory?: string;
  copy: string;
  ctaText?: string;
  budget?: number;
  active: boolean;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes?: string;
  createdAt?: unknown;
}

export interface Payout {
  id: string;
  sellerId: string;
  sellerName: string;
  amount: number;
  status: 'requested' | 'processed' | 'rejected';
  reference?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: EmployeeRole;
  permissions: string[];
  active: boolean;
  createdAt?: unknown;
}

export interface ReturnRequest {
  id: string;
  orderId?: string;
  trackingNumber: string;
  productId?: string;
  productTitle?: string;
  sellerId?: string;
  reason: string;
  customerNote?: string;
  evidencePhotos?: string[];
  refundAmount?: number;
  refundStatus?: RefundStatus;
  adminNote?: string;
  status: ReturnStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReturnStatusProjection {
  trackingNumber: string;
  latestReturnId: string;
  productTitle?: string;
  reason: string;
  status: ReturnStatus;
  refundStatus: RefundStatus;
  refundAmount?: number;
  adminNote?: string;
  updatedAt?: unknown;
}

export interface RefundRecord {
  id: string;
  returnId: string;
  orderId: string;
  trackingNumber: string;
  sellerId?: string;
  amount: number;
  method: 'UPI' | 'COD' | 'Original Source';
  status: RefundStatus;
  reference?: string;
  note?: string;
  processedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_SETTINGS: AdminPaymentSettings = {
  brandName: 'e MART',
  paymentName: 'e MART Official Payments',
  upiId: '',
  qrCodeUrl: '',
  instructions: 'Scan the UPI QR code or pay to the UPI ID shown, then submit your 12-digit UTR reference number for admin verification.',
  upiEnabled: true,
  codEnabled: true,
  vatRate: 18,
  shippingFee: 79,
  freeShippingThreshold: 999,
  currencySymbol: '₹',
  defaultCommissionRate: 10,
  supportEmail: 'support@emart.store',
};

export type AppView =
  | 'store'
  | 'product'
  | 'wishlist'
  | 'checkout'
  | 'track'
  | 'my-orders'
  | 'profile'
  | 'settings'
  | 'seller'
  | 'admin'
  | 'delivery-register'
  | 'delivery-app';

export function formatMoney(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function timestampToMillis(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'string') {
    const t = Date.parse(ts);
    return Number.isNaN(t) ? null : t;
  }
  if (typeof ts === 'number') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().getTime();
  }
  return null;
}

export function getReturnWindowInfo(deliveredAt: unknown): {
  eligible: boolean;
  expired: boolean;
  remainingMs: number;
  remainingLabel: string;
} {
  const ms = timestampToMillis(deliveredAt);
  if (!ms) {
    return {
      eligible: false,
      expired: false,
      remainingMs: 0,
      remainingLabel: 'Available after delivery',
    };
  }
  const elapsed = Date.now() - ms;
  const remaining = RETURN_WINDOW_MS - elapsed;
  if (remaining <= 0) {
    return {
      eligible: false,
      expired: true,
      remainingMs: 0,
      remainingLabel: '24-hour return window expired',
    };
  }
  const hours = Math.floor(remaining / (60 * 60 * 1000));
  const mins = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
  return {
    eligible: true,
    expired: false,
    remainingMs: remaining,
    remainingLabel: `${hours}h ${mins}m remaining`,
  };
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime())
      ? ts
      : d.toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Recent';
}

export function generateTrackingNumber(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `EM-${new Date().getFullYear()}-${rand}`;
}

export function generateSellerCode(): string {
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `EM-SEL-${rand}`;
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) return true;
  if (url.startsWith('data:image/')) {
    return /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url) && url.length <= 210000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function compressUploadFile(file: File, maxDim = 640, targetLen = 150000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.78;
        let out = canvas.toDataURL('image/jpeg', quality);
        while (out.length > targetLen && quality > 0.35) {
          quality -= 0.12;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Device';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Safari/i.test(ua)
    ? 'Safari'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : 'Browser';
  return `${os} · ${browser}`;
}

// ============================================================
// e MART Delivery Partner App Types (Isolated Module)
// ============================================================

export type DeliveryPartnerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type DeliveryAssignmentStatus =
  | 'Pending Assignment'
  | 'Assigned'
  | 'Accepted'
  | 'Rejected'
  | 'Picked Up'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Failed'
  | 'Returned'
  | 'Cancelled';

export interface DeliveryPartnerProfile {
  uid: string;
  partnerCode?: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  vehicleType: 'Bike' | 'Scooter' | 'Bicycle' | 'Van' | 'Other';
  vehicleNumber?: string;
  photoUrl?: string;
  status: DeliveryPartnerStatus;
  rejectionReason?: string;
  isOnline: boolean;
  sharingLocation: boolean;
  currentLat?: number;
  currentLng?: number;
  locationUpdatedAt?: unknown;
  commissionPerDelivery: number;
  walletBalance: number;
  totalEarnings: number;
  completedDeliveries: number;
  lastCompletedAssignmentId?: string;
  approvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryPartnerDocuments {
  uid: string;
  idProofType: string;
  idProofNumber: string;
  idProofUrl?: string;
  idProofName?: string;
  licenseNumber?: string;
  licenseDocUrl?: string;
  licenseDocName?: string;
  updatedAt?: unknown;
}

export interface DeliveryIdDirectoryEntry {
  partnerCode: string;
  uid: string;
  authEmail: string;
  fullName: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface DeliverySessionRecord {
  sessionId: string;
  partnerUid: string;
  deviceLabel: string;
  active: boolean;
  createdAt?: unknown;
  lastActiveAt?: unknown;
}

export interface DeliveryTimelineEntry {
  status: DeliveryAssignmentStatus;
  note?: string;
  at: string;
}

export interface DeliveryAssignment {
  id: string;
  assignmentId: string;
  orderId: string;
  trackingNumber: string;
  orderAccessId?: string;
  partnerId: string;
  partnerCode: string;
  partnerName: string;
  status: DeliveryAssignmentStatus;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  postalCode: string;
  pickupSummary: string;
  itemCount: number;
  itemsSummary: string[];
  orderTotal: number;
  paymentMethod: 'UPI' | 'COD';
  codCollected?: boolean;
  codCollectedAmount?: number;
  codCollectedAt?: unknown;
  commissionAmount: number;
  deliveryOtp: string;
  otpVerified: boolean;
  otpVerifiedAt?: unknown;
  acceptedAt?: unknown;
  acceptedByPartnerId?: string;
  acceptedByPartnerCode?: string;
  pickedUpAt?: unknown;
  outForDeliveryAt?: unknown;
  deliveredAt?: unknown;
  failedAt?: unknown;
  returnedAt?: unknown;
  deliveryProofUrl?: string;
  rejectionReason?: string;
  failureReason?: string;
  returnReason?: string;
  lastLat?: number;
  lastLng?: number;
  locationUpdatedAt?: unknown;
  assignedBy: string;
  timeline: DeliveryTimelineEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryPayoutRecord {
  id: string;
  payoutId: string;
  partnerId: string;
  partnerCode: string;
  partnerName: string;
  amount: number;
  reference: string;
  note?: string;
  status: 'paid' | 'pending';
  processedBy: string;
  createdAt?: unknown;
}

export interface DeliveryAppRelease {
  version: string;
  apkUrl: string;
  fileSizeLabel?: string;
  sha256?: string;
  releaseNotes?: string;
  isReleased: boolean;
  buildStatus: 'not_built' | 'ready';
  updatedBy?: string;
  updatedAt?: unknown;
}

export function generateDeliveryPartnerCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `EMD-${rand}`;
}

export function generateDeliveryOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export function buildGoogleMapsNavUrl(address: string, lat?: number, lng?: number): string {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

