import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  User,
} from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Home,
  ImagePlus,
  Lock,
  LogOut,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { auth } from '../lib/firebase';
import {
  AdminPaymentSettings,
  canSellerTransitionOrderStatus,
  Category,
  compressUploadFile,
  formatMoney,
  formatTimestamp,
  FULFILLMENT_STEPS,
  getEffectiveProductStatus,
  getProductStatusMeta,
  isActiveOrder,
  isCancelledOrder,
  isDeliveredOrder,
  isSafeImageUrl,
  normalizeOrderStatus,
  Order,
  OrderStatus,
  OrderStatusHistoryEntry,
  Payout,
  Product,
  ProductReviewRequest,
  RefundRecord,
  ReturnRequest,
  SellerNotification,
  SellerPaymentSettings,
  SellerProfile,
  SellerSession,
  Subcategory,
} from '../types/marketplace';
import {
  createPayoutRequest,
  deleteProduct,
  fetchSellerNotifications,
  fetchSellerOrders,
  fetchSellerPaymentSettings,
  fetchSellerPayouts,
  fetchSellerProducts,
  fetchSellerProfile,
  fetchSellerSessions,
  markSellerNotificationRead,
  registerOrTouchSellerSession,
  revokeSellerSession,
  saveSellerPaymentSettings,
  updateOrderStatusAndDelivery,
  upsertProduct,
} from '../lib/storefront';
import {
  fetchSellerOrderStatusHistory,
  fetchSellerRefundRecords,
  fetchSellerReturnRequests,
  fetchSellerReviewRequests,
  submitProductReviewRequest,
  toggleSellerProductPublish,
} from '../lib/marketplaceOps';
import { ProductFormModal } from './ProductFormModal';
import { ProductImage } from './ProductImage';
import { SellerRegistrationForm } from './SellerRegistrationForm';

interface SellerPanelProps {
  user: User | null;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  categories: Category[];
  subcategories?: Subcategory[];
  settings: AdminPaymentSettings;
  onCatalogMutated: () => void;
  onBackHome: () => void;
}

type SellerTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'returns'
  | 'upi'
  | 'earnings'
  | 'sessions';

export function SellerPanel({
  user,
  authLoading,
  onSignIn,
  onSignOut,
  categories,
  subcategories = [],
  settings,
  onCatalogMutated,
  onBackHome,
}: SellerPanelProps) {
  const [tab, setTab] = useState<SellerTab>('overview');
  const [orderBucket, setOrderBucket] = useState<'active' | 'delivered' | 'cancelled'>('active');
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderStatusHistoryEntry[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [refundRecords, setRefundRecords] = useState<RefundRecord[]>([]);
  const [reviewRequests, setReviewRequests] = useState<ProductReviewRequest[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [notifications, setNotifications] = useState<SellerNotification[]>([]);
  const [sessions, setSessions] = useState<SellerSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState('');
  const [feedback, setFeedback] = useState('');

  const [paySettings, setPaySettings] = useState<SellerPaymentSettings>({
    uid: '',
    displayName: '',
    upiId: '',
    qrCodeUrl: '',
    instructions: '',
  });
  const [savingPay, setSavingPay] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [reviewProduct, setReviewProduct] = useState<Product | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');

  const loadSellerData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [prof, notifs, sess] = await Promise.all([
        fetchSellerProfile(user.uid),
        fetchSellerNotifications(user.uid).catch(() => []),
        registerOrTouchSellerSession(user.uid).catch(() => null),
      ]);

      if (sess && !sess.active) {
        setFeedback('This device session was revoked remotely. Signing out.');
        await onSignOut();
        return;
      }
      if (sess) setCurrentSessionId(sess.sessionId);

      setProfile(prof);
      setNotifications(notifs);

      if (prof) {
        const [pSet, allSess] = await Promise.all([
          fetchSellerPaymentSettings(user.uid).catch(() => null),
          fetchSellerSessions(user.uid).catch(() => []),
        ]);
        if (pSet) setPaySettings(pSet);
        else {
          setPaySettings({
            uid: user.uid,
            displayName: prof.storeName,
            upiId: '',
            qrCodeUrl: '',
            instructions: '',
          });
        }
        setSessions(allSess);

        if (prof.status === 'approved') {
          const [prods, ords, hist, rets, rfds, revs, pays] = await Promise.all([
            fetchSellerProducts(user.uid),
            fetchSellerOrders(user.uid),
            fetchSellerOrderStatusHistory(user.uid).catch(() => []),
            fetchSellerReturnRequests(user.uid).catch(() => []),
            fetchSellerRefundRecords(user.uid).catch(() => []),
            fetchSellerReviewRequests(user.uid).catch(() => []),
            fetchSellerPayouts(user.uid),
          ]);
          setProducts(prods);
          setOrders(ords);
          setOrderHistory(hist);
          setReturnRequests(rets);
          setRefundRecords(rfds);
          setReviewRequests(revs);
          setPayouts(pays);
        }
      }
    } catch {
      setFeedback('Could not load seller account data.');
    } finally {
      setLoading(false);
    }
  }, [user, onSignOut]);

  useEffect(() => {
    loadSellerData();
  }, [loadSellerData]);

  const sellerStats = useMemo(() => {
    if (!user) {
      return {
        gross: 0,
        net: 0,
        orderCount: 0,
        chartData: [] as { name: string; revenue: number }[],
      };
    }
    const commissionRate = profile?.commissionRate ?? settings.defaultCommissionRate;
    let gross = 0;
    const byStatus: Record<string, number> = {};
    for (const ord of orders) {
      if (isCancelledOrder(ord.status)) continue;
      const myTotal = ord.items
        .filter((i) => i.sellerId === user.uid)
        .reduce((s, i) => s + i.price * i.quantity, 0);
      gross += myTotal;
      const st = normalizeOrderStatus(ord.status);
      byStatus[st] = (byStatus[st] || 0) + myTotal;
    }
    const net = gross * (1 - commissionRate / 100);
    const chartData = FULFILLMENT_STEPS.map((st) => ({
      name: st,
      revenue: Number((byStatus[st] || 0).toFixed(2)),
    }));
    return { gross, net, orderCount: orders.length, chartData };
  }, [orders, user, profile, settings.defaultCommissionRate]);

  const productSalesMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!user) return map;
    for (const ord of orders) {
      if (isCancelledOrder(ord.status)) continue;
      for (const item of ord.items) {
        if (item.sellerId === user.uid) {
          map.set(item.productId, (map.get(item.productId) || 0) + item.quantity);
        }
      }
    }
    return map;
  }, [orders, user]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    setResetMsg('');
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code.includes('operation-not-allowed')) {
        setLoginErr(
          'Email/Password sign-in is not yet enabled in Firebase Console Authentication providers. Please use Google Sign-In below or enable Email/Password.'
        );
      } else {
        setLoginErr('Invalid email or password.');
      }
    }
  };

  const handlePasswordReset = async () => {
    setLoginErr('');
    setResetMsg('');
    if (!loginEmail.trim()) {
      setLoginErr('Enter your registered email address first.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, loginEmail.trim());
      setResetMsg('Password reset link sent to your verified email.');
    } catch {
      setLoginErr('Could not send reset email. Ensure Email/Password auth is enabled.');
    }
  };

  const handleSaveSellerUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingPay(true);
    try {
      await saveSellerPaymentSettings({ ...paySettings, uid: user.uid });
      setFeedback('Your private seller UPI & QR payment settings were saved.');
    } catch {
      setFeedback('Failed to save seller UPI settings.');
    } finally {
      setSavingPay(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    await revokeSellerSession(sessionId);
    if (sessionId === currentSessionId) {
      await onSignOut();
      return;
    }
    setFeedback('Device session revoked.');
    await loadSellerData();
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Syncing seller workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-10 space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </button>
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center">
              <Store className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Seller Login</h1>
            <p className="text-xs text-slate-500 mt-1">
              Multi-device synced seller account — access your products and orders from any phone.
            </p>
          </div>

          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white font-display font-semibold text-sm transition-colors cursor-pointer"
          >
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <div className="h-px bg-slate-200 flex-1" />
            <span>or email & password</span>
            <div className="h-px bg-slate-200 flex-1" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-3">
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="Registered seller email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
            >
              Sign in with Email
            </button>
          </form>

          <button
            type="button"
            onClick={handlePasswordReset}
            className="w-full text-xs text-[#0D9488] font-medium hover:underline cursor-pointer"
          >
            Forgot password? Send reset email
          </button>

          {loginErr && <p className="text-xs text-red-600">{loginErr}</p>}
          {resetMsg && <p className="text-xs text-[#0F766E]">{resetMsg}</p>}
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 pt-6 space-y-2">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </button>
        <SellerRegistrationForm
          user={user}
          defaultCommissionRate={settings.defaultCommissionRate}
          onRegistered={loadSellerData}
          onSignOut={onSignOut}
        />
      </div>
    );
  }

  const unreadNotifs = notifications.filter((n) => !n.read);

  if (profile.status !== 'approved') {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </button>
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Store className="w-10 h-10 text-[#0D9488] mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#0B1F3A]">{profile.storeName}</h1>
          <p className="text-sm text-slate-600">
            Status:{' '}
            <strong className="capitalize text-[#0B1F3A]">
              {profile.status === 'pending' ? 'Pending Approval' : profile.status}
            </strong>
          </p>
          {profile.rejectionReason && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 text-left">
              <strong>Admin note:</strong> {profile.rejectionReason}
            </div>
          )}
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={loadSellerData}
              className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              Refresh Status
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: SellerTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'products', label: `Products (${products.length})`, icon: Package },
    { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
    { id: 'returns', label: `Returns (${returnRequests.length})`, icon: RotateCcw },
    { id: 'upi', label: 'UPI & QR Settings', icon: QrCode },
    { id: 'earnings', label: 'Earnings', icon: Wallet },
    {
      id: 'sessions',
      label: `Devices (${sessions.filter((s) => s.active).length})`,
      icon: Smartphone,
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Persistent Side Navigation with Back to Home */}
        <aside className="w-full lg:w-60 shrink-0 bg-white border border-slate-200 rounded-xl p-3 lg:sticky lg:top-20 space-y-2">
          <button
            type="button"
            onClick={onBackHome}
            className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F4F7FA] hover:bg-slate-200 text-[#0B1F3A] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Home className="w-3.5 h-3.5 text-[#0D9488]" />
            Back to Home
          </button>

          <div className="hidden lg:block pt-2 pb-2 border-b border-slate-100 px-1">
            <p className="font-display text-sm font-bold text-[#0B1F3A] truncate">
              {profile.storeName}
            </p>
            <p className="text-[11px] font-mono text-slate-500">
              {profile.sellerCode || 'Seller'} · {profile.commissionRate}% fee
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto scrollbar-none">
            {navItems.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    tab === t.id
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Main Seller Content */}
        <div className="flex-1 min-w-0 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              {profile.storeLogoUrl && isSafeImageUrl(profile.storeLogoUrl) ? (
                <img
                  src={profile.storeLogoUrl}
                  alt={profile.storeName}
                  className="w-11 h-11 rounded-xl object-cover border border-slate-200"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-[#0B1F3A] text-[#14B8A6] flex items-center justify-center">
                  <Store className="w-5 h-5" />
                </div>
              )}
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                  {profile.storeName}
                </h1>
                <p className="text-xs text-slate-500 font-mono">
                  Seller ID: {profile.sellerCode || 'Assigned'} · Commission{' '}
                  {profile.commissionRate}%
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0B1F3A] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>

          {unreadNotifs.length > 0 && (
            <div className="mb-4 space-y-2">
              {unreadNotifs.map((n) => (
                <div
                  key={n.id}
                  className="bg-[#F0FDFA] border border-teal-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    <Bell className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#0B1F3A]">{n.title}</p>
                      <p className="text-slate-700">{n.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await markSellerNotificationRead(n.id);
                      setNotifications((prev) =>
                        prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                      );
                    }}
                    className="text-xs font-semibold text-[#0F766E] cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
            </div>
          )}

          {feedback && (
            <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-medium text-[#0F766E]">
              {feedback}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Gross Sales',
                    val: formatMoney(sellerStats.gross, settings.currencySymbol),
                  },
                  {
                    label: 'Net Earnings',
                    val: formatMoney(sellerStats.net, settings.currencySymbol),
                  },
                  { label: 'Orders Received', val: String(sellerStats.orderCount) },
                  {
                    label: 'Live Listings',
                    val: String(
                      products.filter((p) => getEffectiveProductStatus(p) === 'live').length
                    ),
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 mb-1">{kpi.label}</p>
                    <p className="font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="font-display text-sm font-semibold text-[#0B1F3A] mb-4">
                  Sales by Fulfillment Status
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sellerStats.chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[780px]">
                  <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Product</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Price</th>
                      <th className="py-3 px-4 font-semibold text-right">Stock / Sold</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                          No products uploaded yet. Click Add Product to publish your first item.
                        </td>
                      </tr>
                    ) : (
                      products.map((p) => {
                        const eff = getEffectiveProductStatus(p);
                        const meta = getProductStatusMeta(eff);
                        const sold = productSalesMap.get(p.id) || 0;
                        return (
                          <tr key={p.id}>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                                  <ProductImage
                                    src={p.images[0]}
                                    alt={p.title}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#0B1F3A] truncate max-w-[240px]">
                                    {p.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {p.categoryName}
                                    {p.subcategoryName ? ` › ${p.subcategoryName}` : ''} ·{' '}
                                    {p.returnable !== false ? '24h Return' : 'No Return'}
                                  </p>
                                  {eff === 'blocked' && (
                                    <p className="text-[11px] text-red-600 font-semibold mt-0.5">
                                      Blocked: {p.blockReason || 'Policy violation'}
                                      {p.blockNote ? ` — ${p.blockNote}` : ''}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                              {formatMoney(p.price, settings.currencySymbol)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                              {p.stock} / <span className="text-[#0F766E]">{sold}</span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                              {eff === 'blocked' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewProduct(p);
                                    setReviewNote('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  Request Review
                                </button>
                              ) : eff === 'live' || eff === 'out_of_stock' ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await toggleSellerProductPublish(p, false);
                                    await loadSellerData();
                                    onCatalogMutated();
                                    setFeedback(`Moved "${p.title}" to Draft.`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <EyeOff className="w-3.5 h-3.5" />
                                  Unpublish
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await toggleSellerProductPublish(p, true);
                                    await loadSellerData();
                                    onCatalogMutated();
                                    setFeedback(`Published "${p.title}" to Live storefront.`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Publish
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct(p);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
                                aria-label="Edit product"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteProduct(p.id, false);
                                  await loadSellerData();
                                  onCatalogMutated();
                                  setFeedback(`Deleted "${p.title}".`);
                                }}
                                className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer"
                                aria-label="Delete product"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {reviewRequests.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">
                    Your Review Requests
                  </h3>
                  <div className="divide-y divide-slate-100 text-xs">
                    {reviewRequests.map((req) => (
                      <div key={req.id} className="py-2 flex flex-wrap justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#0B1F3A]">{req.productTitle}</p>
                          <p className="text-slate-600">{req.sellerNote}</p>
                          {req.adminNote && (
                            <p className="text-[#0F766E] mt-0.5">
                              Admin response: {req.adminNote}
                            </p>
                          )}
                        </div>
                        <span className="capitalize font-semibold text-slate-700">
                          {req.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'orders' && (() => {
            const activeList = orders.filter((o) => isActiveOrder(o.status));
            const deliveredList = orders.filter((o) => isDeliveredOrder(o.status));
            const cancelledList = orders.filter((o) => isCancelledOrder(o.status));
            const list =
              orderBucket === 'active'
                ? activeList
                : orderBucket === 'delivered'
                ? deliveredList
                : cancelledList;
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'active' as const, label: `Active Orders (${activeList.length})` },
                    {
                      id: 'delivered' as const,
                      label: `Delivered Orders Archive (${deliveredList.length})`,
                    },
                    {
                      id: 'cancelled' as const,
                      label: `Cancelled Orders (${cancelledList.length})`,
                    },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setOrderBucket(b.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        orderBucket === b.id
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {b.id === 'delivered' && <Archive className="w-3.5 h-3.5" />}
                      {b.label}
                    </button>
                  ))}
                </div>

                {orderBucket === 'delivered' && (
                  <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    Delivered orders containing your products are automatically archived here and
                    never deleted.
                  </div>
                )}

                {list.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    {orderBucket === 'active'
                      ? 'No active orders containing your products.'
                      : orderBucket === 'delivered'
                      ? 'No delivered orders archived yet.'
                      : 'No cancelled orders.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {list.map((ord) => (
                      <SellerOrderCard
                        key={ord.id}
                        order={ord}
                        history={orderHistory.filter((h) => h.orderId === ord.id)}
                        sellerId={user.uid}
                        currency={settings.currencySymbol}
                        onAction={async (order, nextStatus, note) => {
                          await updateOrderStatusAndDelivery(
                            order,
                            {
                              status: nextStatus,
                              statusNote: note,
                            },
                            false
                          );
                          setFeedback(`Order ${order.trackingNumber} updated to ${nextStatus}.`);
                          await loadSellerData();
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'returns' && (
            <div className="space-y-5">
              <div className="space-y-3">
                {returnRequests.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                    No return requests for your products yet.
                  </div>
                ) : (
                  returnRequests.map((ret) => (
                    <div
                      key={ret.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-2"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                            {ret.trackingNumber}
                          </p>
                          <p className="text-xs text-slate-700">
                            <strong>{ret.productTitle || 'Item'}</strong> · {ret.reason}
                          </p>
                          {ret.customerNote && (
                            <p className="text-xs text-slate-500">{ret.customerNote}</p>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 h-fit rounded-full text-xs font-semibold capitalize bg-[#F0FDFA] text-[#0F766E] border border-teal-200">
                          {ret.status}
                        </span>
                      </div>
                      {ret.evidencePhotos && ret.evidencePhotos.length > 0 && (
                        <div className="flex gap-2 pt-1">
                          {ret.evidencePhotos.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`Evidence ${idx + 1}`}
                              className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                            />
                          ))}
                        </div>
                      )}
                      {ret.adminNote && (
                        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2">
                          Admin note: {ret.adminNote}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {refundRecords.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-[#0B1F3A]">
                    Refund Records
                  </div>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F8FAFC] text-slate-500">
                      <tr>
                        <th className="py-2 px-4">Tracking</th>
                        <th className="py-2 px-4">Status</th>
                        <th className="py-2 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {refundRecords.map((rf) => (
                        <tr key={rf.id}>
                          <td className="py-2 px-4 font-mono">{rf.trackingNumber}</td>
                          <td className="py-2 px-4 capitalize">{rf.status}</td>
                          <td className="py-2 px-4 text-right font-mono">
                            {formatMoney(rf.amount, settings.currencySymbol)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'upi' && (
            <form
              onSubmit={handleSaveSellerUpi}
              className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5"
            >
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                  Your Private Seller UPI & QR Code
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Kept strictly separate from global marketplace checkout UPI settings. Only you and
                  e MART administrators can view or review these details.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={paySettings.displayName}
                    onChange={(e) =>
                      setPaySettings({ ...paySettings, displayName: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Seller UPI ID *
                  </label>
                  <input
                    required
                    type="text"
                    value={paySettings.upiId}
                    onChange={(e) => setPaySettings({ ...paySettings, upiId: e.target.value })}
                    placeholder="yourstore@upi"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payout Instructions
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={paySettings.instructions || ''}
                  onChange={(e) =>
                    setPaySettings({ ...paySettings, instructions: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-5 p-4 bg-[#F4F7FA] rounded-xl border border-slate-200">
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  {paySettings.qrCodeUrl && isSafeImageUrl(paySettings.qrCodeUrl) ? (
                    <img
                      src={paySettings.qrCodeUrl}
                      alt="Seller UPI QR"
                      className="w-28 h-28 object-contain"
                    />
                  ) : paySettings.upiId ? (
                    <QRCodeSVG
                      value={`upi://pay?pa=${encodeURIComponent(paySettings.upiId)}&pn=${encodeURIComponent(paySettings.displayName)}`}
                      size={112}
                    />
                  ) : (
                    <div className="w-28 h-28 flex items-center justify-center text-xs text-slate-400">
                      No QR
                    </div>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#0D9488]" />
                  Upload Custom QR Image
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const out = await compressUploadFile(f, 480, 120000);
                        setPaySettings((prev) => ({ ...prev, qrCodeUrl: out }));
                      }
                    }}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingPay}
                className="px-6 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
              >
                {savingPay ? 'Saving...' : 'Save Seller Payment Settings'}
              </button>
            </form>
          )}

          {tab === 'earnings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                  Request Payout
                </h2>
                <p className="text-sm text-slate-600">
                  Net Earned:{' '}
                  <strong className="font-mono text-[#0B1F3A]">
                    {formatMoney(sellerStats.net, settings.currencySymbol)}
                  </strong>
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const amt = Number(payoutAmount);
                    if (!amt || amt <= 0) return;
                    await createPayoutRequest({
                      sellerId: user.uid,
                      sellerName: profile.storeName,
                      amount: amt,
                    });
                    setPayoutAmount('');
                    setFeedback('Payout request submitted.');
                    await loadSellerData();
                  }}
                  className="space-y-3"
                >
                  <input
                    required
                    type="number"
                    min={1}
                    step="0.01"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Amount"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
                  >
                    Submit Payout Request
                  </button>
                </form>
              </div>
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Ref</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payouts.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {formatTimestamp(pay.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatMoney(pay.amount, settings.currencySymbol)}
                        </td>
                        <td className="py-3 px-4 capitalize text-xs font-semibold text-[#0F766E]">
                          {pay.status}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">
                          {pay.reference || '—'}
                        </td>
                      </tr>
                    ))}
                    {payouts.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                          No payout requests yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'sessions' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                  Active Devices & Sessions
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Synced through the cloud database across every phone and browser where you sign
                  in. Revoke any device to end its access.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <div key={s.sessionId} className="py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0B1F3A]">
                        {s.deviceLabel}
                        {s.sessionId === currentSessionId && (
                          <span className="text-xs font-medium text-[#0F766E] ml-2">
                            (This device)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        Last active: {formatTimestamp(s.lastActiveAt)} ·{' '}
                        {s.active ? 'Active' : 'Revoked'}
                      </p>
                    </div>
                    {s.active && (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.sessionId)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        {s.sessionId === currentSessionId ? 'Sign out device' : 'Revoke'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <ProductFormModal
          key={editingProduct?.id || 'new'}
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          initialProduct={editingProduct}
          categories={categories}
          subcategories={subcategories}
          sellerId={user.uid}
          sellerName={profile.storeName}
          isAdmin={false}
          onSave={async (payload) => {
            await upsertProduct(payload, Boolean(payload.id), false);
            await loadSellerData();
            onCatalogMutated();
            setFeedback(
              editingProduct?.status === 'blocked'
                ? 'Corrections saved. Click Request Review to notify admin.'
                : 'Product saved.'
            );
          }}
        />
      )}

      {/* Blocked Product Request Review Modal */}
      {reviewProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#0B1F3A]/50"
            onClick={() => setReviewProduct(null)}
          />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (reviewNote.trim().length < 3) return;
              setSubmittingAppeal(true);
              try {
                await submitProductReviewRequest(reviewProduct, profile.storeName, reviewNote);
                setReviewProduct(null);
                setReviewNote('');
                await loadSellerData();
                setFeedback('Review request sent to admin.');
              } catch {
                setFeedback('Could not submit review request.');
              } finally {
                setSubmittingAppeal(false);
              }
            }}
            className="relative z-10 w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#0B1F3A]">
                Request Review
              </h3>
              <button
                type="button"
                onClick={() => setReviewProduct(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 space-y-1">
              <p className="font-semibold">{reviewProduct.title}</p>
              <p>
                <strong>Admin reason:</strong> {reviewProduct.blockReason || 'Policy violation'}
              </p>
              {reviewProduct.blockNote && <p>{reviewProduct.blockNote}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Describe what you corrected *
              </label>
              <textarea
                required
                minLength={3}
                maxLength={500}
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="e.g., Updated pricing and replaced incorrect product image..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewProduct(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAppeal}
                className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingAppeal ? 'Sending...' : 'Submit Appeal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function SellerOrderCard({
  order,
  history,
  sellerId,
  currency,
  onAction,
}: {
  order: Order;
  history: OrderStatusHistoryEntry[];
  sellerId: string;
  currency: string;
  onAction: (order: Order, nextStatus: OrderStatus, note: string) => Promise<void>;
}) {
  const normStatus = normalizeOrderStatus(order.status);
  const [note, setNote] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [showHist, setShowHist] = useState(false);
  const [saving, setSaving] = useState(false);

  const myItems = order.items.filter((i) => i.sellerId === sellerId);
  const myTotal = myItems.reduce((s, i) => s + i.price * i.quantity, 0);

  const canAccept = canSellerTransitionOrderStatus(normStatus, 'Order Confirmed');
  const canProcess = canSellerTransitionOrderStatus(normStatus, 'Processing');
  const canReady = canSellerTransitionOrderStatus(normStatus, 'Ready for Pickup');
  const canReject = canSellerTransitionOrderStatus(normStatus, 'Cancel Order');
  const canSellerAct = canAccept || canProcess || canReady || canReject;
  const isHandedOff =
    normStatus === 'Ready for Pickup' ||
    normStatus === 'Shipped' ||
    normStatus === 'Out for Delivery' ||
    normStatus === 'Failed Delivery';

  const runAction = async (nextStatus: OrderStatus, reasonText?: string) => {
    setActionError('');
    const finalNote = (reasonText !== undefined ? reasonText : note).trim();
    if (nextStatus === 'Cancel Order' && finalNote.length < 3) {
      setActionError('Please enter a rejection reason (at least 3 characters).');
      return;
    }
    setSaving(true);
    try {
      await onAction(order, nextStatus, finalNote);
      setNote('');
      setRejectReason('');
      setRejectOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Could not update order status. You may not have permission for this transition.'
      );
    } finally {
      setSaving(false);
    }
  };

  const statusBadgeStyle =
    normStatus === 'Delivered'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : normStatus === 'Cancel Order'
      ? 'bg-red-50 text-red-700 border-red-200'
      : normStatus === 'Failed Delivery'
      ? 'bg-orange-50 text-orange-800 border-orange-200'
      : normStatus === 'Ready for Pickup'
      ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
      : normStatus === 'Shipped' || normStatus === 'Out for Delivery'
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : 'bg-[#F0FDFA] text-[#0F766E] border-teal-200';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-bold text-[#0B1F3A]">{order.trackingNumber}</p>
          <p className="text-xs text-slate-500">
            {order.customerName} · {order.city}, {order.state} · {order.paymentMethod} (
            {order.paymentStatus.replace(/_/g, ' ')})
          </p>
          <p className="text-[11px] text-slate-400">Placed {formatTimestamp(order.createdAt)}</p>
        </div>
        <div className="text-right space-y-1">
          <span className="font-mono font-bold text-sm text-[#0B1F3A] tabular-nums block">
            {formatMoney(myTotal, currency)}
          </span>
          <span
            className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusBadgeStyle}`}
          >
            {normStatus}
          </span>
        </div>
      </div>

      {normStatus === 'Delivered' && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
          Archived — Delivered {order.deliveredAt ? formatTimestamp(order.deliveredAt) : ''}.
        </div>
      )}
      {normStatus === 'Failed Delivery' && (
        <div className="px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-medium text-orange-800">
          Delivery attempt failed. Admin and courier are coordinating redelivery.
        </div>
      )}
      {normStatus === 'Cancel Order' && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
          <strong>Cancelled</strong>
          {order.cancelledBy ? ` (${order.cancelledBy})` : ''}
          {order.cancelReason ? `: ${order.cancelReason}` : ''}
        </div>
      )}

      <ul className="text-xs text-slate-700 space-y-0.5">
        {myItems.map((it, idx) => (
          <li key={idx}>
            {it.title} × {it.quantity}{' '}
            <span className="text-slate-400">
              ({it.returnable !== false ? 'Returnable 24h' : 'No Return'})
            </span>
          </li>
        ))}
      </ul>

      {/* Read-only Courier & Shipment Information */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-[#F4F7FA] border border-slate-200 text-xs">
        <div className="flex items-start gap-2">
          <Truck className="w-3.5 h-3.5 text-[#0D9488] mt-0.5 shrink-0" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Courier Company
            </p>
            <p className="font-medium text-[#0B1F3A]">
              {order.deliveryPartner || 'Pending Admin assignment'}
            </p>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Tracking ID (AWB)
          </p>
          <p className="font-mono font-medium text-[#0B1F3A]">
            {order.carrierTrackingCode || 'Not generated yet'}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Delivery Status
          </p>
          <p className="font-medium text-[#0B1F3A]">
            {normStatus}
            {order.deliveredAt ? ` · ${formatTimestamp(order.deliveredAt)}` : ''}
          </p>
        </div>
      </div>

      {/* Seller Fulfillment Actions (NO delivery status permissions) */}
      {canSellerAct ? (
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Fulfillment note (optional)..."
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
            <div className="flex flex-wrap gap-2">
              {canAccept && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void runAction('Order Confirmed')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Accept Order
                </button>
              )}
              {canProcess && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void runAction('Processing')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Start Processing
                </button>
              )}
              {canReady && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void runAction('Ready for Pickup')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Package className="w-3.5 h-3.5" />
                  Mark Ready for Pickup
                </button>
              )}
              {canReject && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setRejectOpen((v) => !v);
                    setActionError('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Reject Order
                </button>
              )}
            </div>
          </div>

          {rejectOpen && canReject && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2">
              <label className="block text-[11px] font-semibold text-red-800">
                Rejection Reason * (required, min 3 characters)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g., Out of stock, damaged inventory..."
                  className="flex-1 px-3 py-2 rounded-lg bg-white border border-red-200 text-xs focus:outline-none focus:ring-2 focus:ring-red-400"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void runAction('Cancel Order', rejectReason)}
                  className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Rejecting...' : 'Confirm Reject'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectOpen(false);
                    setRejectReason('');
                    setActionError('');
                  }}
                  className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <Lock className="w-3 h-3 shrink-0" />
            Delivery statuses (Shipped, Out for Delivery, Delivered) and courier details are managed
            exclusively by Admin.
          </p>
        </div>
      ) : (
        isHandedOff && (
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            Handed off — only Admin or Courier can update delivery status and tracking details.
          </div>
        )
      )}

      {actionError && (
        <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {actionError}
        </p>
      )}

      {history.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowHist((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] cursor-pointer"
          >
            <Clock className="w-3 h-3" />
            {showHist ? 'Hide' : 'Show'} Status History ({history.length})
          </button>
          {showHist && (
            <div className="mt-2 space-y-1 border-l-2 border-slate-200 pl-3 text-[11px] text-slate-600">
              {history.map((h) => (
                <p key={h.id}>
                  <strong className="text-[#0B1F3A]">{h.status}</strong> ·{' '}
                  {formatTimestamp(h.createdAt)} · {h.updatedByRole}
                  {h.note ? ` — ${h.note}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
