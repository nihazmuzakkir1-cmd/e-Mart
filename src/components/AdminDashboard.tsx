import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bike,
  Clock,
  CreditCard,
  FolderTree,
  History,
  Home,
  LogOut,
  Megaphone,
  Package,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AdminActivityLog,
  Advertisement,
  Campaign,
  Category,
  Coupon,
  DELIVERY_PARTNERS,
  Employee,
  Expense,
  formatMoney,
  formatTimestamp,
  generateCarrierTrackingCode,
  isActiveOrder,
  isCancelledOrder,
  isDeliveredOrder,
  isTerminalOrderStatus,
  MarketplaceSettings,
  normalizeOrderStatus,
  Order,
  ORDER_STATUSES,
  OrderStatus,
  OrderStatusHistoryEntry,
  PaymentRecord,
  PaymentStatus,
  Payout,
  Product,
  ProductBlockLog,
  ProductReviewRequest,
  RefundRecord,
  ReturnRequest,
  SellerPaymentSettings,
  SellerProfile,
  Subcategory,
  timestampToMillis,
  VALID_ORDER_TRANSITIONS,
} from '../types/marketplace';
import {
  fetchAdminActivityLogs,
  fetchAdvertisements,
  fetchAllProductsAdmin,
  fetchAllSellerPaymentSettingsAdmin,
  fetchAllSellersAdmin,
  fetchCampaigns,
  fetchCategories,
  fetchCouponsAdmin,
  fetchEmployeesAdmin,
  fetchExpensesAdmin,
  fetchOrdersAdmin,
  fetchPaymentsAdmin,
  fetchPayoutsAdmin,
  fetchReturnsAdmin,
  syncUserProfile,
  updateOrderStatusAndDelivery,
  upsertProduct,
} from '../lib/storefront';
import {
  fetchOrderStatusHistoryAdmin,
  fetchProductBlockLogsAdmin,
  fetchProductReviewRequestsAdmin,
  fetchRefundRecordsAdmin,
  fetchReturnRequestsAdmin,
  fetchSubcategories,
} from '../lib/marketplaceOps';
import { ProductFormModal } from './ProductFormModal';
import { AdminCategoriesTab, AdminMarketingTab } from './AdminCommerceTabs';
import { AdminFinanceTab, AdminSettingsTab, AdminTeamTab } from './AdminFinanceTabs';
import {
  AdminActivityLogsTab,
  AdminPaymentsTab,
  AdminSellersReviewTab,
} from './AdminSellerReviewTabs';
import {
  AdminProductsTab,
  AdminReturnsRefundsTab,
  AdminReviewRequestsTab,
} from './AdminProductModerationTabs';

import { AdminDeliveryTab } from './AdminDeliveryTab';

type AdminTab =
  | 'analytics'
  | 'orders'
  | 'delivery'
  | 'payments'
  | 'returns'
  | 'products'
  | 'moderation'
  | 'categories'
  | 'sellers'
  | 'marketing'
  | 'finance'
  | 'team'
  | 'logs'
  | 'settings';

interface AdminDashboardProps {
  user: User | null;
  isVerifiedAdmin: boolean;
  authLoading: boolean;
  onSignOut: () => Promise<void>;
  settings: MarketplaceSettings;
  onSettingsUpdated: (next: MarketplaceSettings) => void;
  onCatalogMutated: () => void;
  onBackHome: () => void;
  onOpenSettings?: () => void;
}

export function AdminDashboard({
  user,
  isVerifiedAdmin,
  authLoading,
  onSignOut,
  settings,
  onSettingsUpdated,
  onCatalogMutated,
  onBackHome,
  onOpenSettings,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderStatusHistoryEntry[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [sellerPayments, setSellerPayments] = useState<SellerPaymentSettings[]>([]);
  const [reviewRequests, setReviewRequests] = useState<ProductReviewRequest[]>([]);
  const [blockLogs, setBlockLogs] = useState<ProductBlockLog[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [refundRecords, setRefundRecords] = useState<RefundRecord[]>([]);
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);

  // Order filters: status, seller, product, date from/to
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');
  const [orderSellerFilter, setOrderSellerFilter] = useState<string>('all');
  const [orderProductFilter, setOrderProductFilter] = useState<string>('');
  const [orderDateFrom, setOrderDateFrom] = useState<string>('');
  const [orderDateTo, setOrderDateTo] = useState<string>('');
  const [orderBucket, setOrderBucket] = useState<'active' | 'failed' | 'delivered' | 'cancelled'>('active');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const loadAll = useCallback(async () => {
    if (!isVerifiedAdmin || !user) return;
    setLoading(true);
    try {
      const [
        ords,
        ordHist,
        pmts,
        prods,
        cats,
        subs,
        sells,
        sellPays,
        revReqs,
        blkLogs,
        coups,
        camps,
        advs,
        exps,
        pays,
        emps,
        strictRets,
        legacyRets,
        rfds,
        actLogs,
      ] = await Promise.all([
        fetchOrdersAdmin(),
        fetchOrderStatusHistoryAdmin().catch(() => []),
        fetchPaymentsAdmin(),
        fetchAllProductsAdmin(),
        fetchCategories(),
        fetchSubcategories().catch(() => []),
        fetchAllSellersAdmin(),
        fetchAllSellerPaymentSettingsAdmin(),
        fetchProductReviewRequestsAdmin().catch(() => []),
        fetchProductBlockLogsAdmin().catch(() => []),
        fetchCouponsAdmin(),
        fetchCampaigns(),
        fetchAdvertisements(),
        fetchExpensesAdmin(),
        fetchPayoutsAdmin(),
        fetchEmployeesAdmin(),
        fetchReturnRequestsAdmin().catch(() => []),
        fetchReturnsAdmin().catch(() => []),
        fetchRefundRecordsAdmin().catch(() => []),
        fetchAdminActivityLogs(),
      ]);
      setOrders(ords);
      setOrderHistory(ordHist);
      setPayments(pmts);
      setProducts(prods);
      setCategories(cats);
      setSubcategories(subs);
      setSellers(sells);
      setSellerPayments(sellPays);
      setReviewRequests(revReqs);
      setBlockLogs(blkLogs);
      setCoupons(coups);
      setCampaigns(camps);
      setAds(advs);
      setExpenses(exps);
      setPayouts(pays);
      setEmployees(emps);
      // Merge strict return_requests with any legacy returns docs (avoiding dupes)
      const seen = new Set(strictRets.map((r) => r.id));
      setReturnRequests([...strictRets, ...legacyRets.filter((r) => !seen.has(r.id))]);
      setRefundRecords(rfds);
      setLogs(actLogs);
    } catch {
      setFeedback('Some admin records could not load. Please check database permissions.');
    } finally {
      setLoading(false);
    }
  }, [isVerifiedAdmin, user]);

  useEffect(() => {
    if (isVerifiedAdmin && user && user.email) {
      syncUserProfile({
        uid: user.uid,
        email: user.email,
        fullName: user.displayName || 'Administrator',
        role: 'admin',
        avatarUrl: user.photoURL || undefined,
      });
    }
    loadAll();
  }, [isVerifiedAdmin, user, loadAll]);

  const analytics = useMemo(() => {
    const valid = orders.filter((o) => !isCancelledOrder(o.status));
    const totalSales = valid.reduce((s, o) => s + o.total, 0);
    const verifiedRevenue = valid
      .filter((o) => o.paymentStatus === 'verified')
      .reduce((s, o) => s + o.total, 0);
    const uniqueCustomers = new Set(orders.map((o) => o.customerPhone || o.customerEmail)).size;

    const statusCounts = ORDER_STATUSES.map((st) => ({
      status: st,
      orders: orders.filter((o) => normalizeOrderStatus(o.status) === st).length,
      sales: Number(
        orders
          .filter((o) => normalizeOrderStatus(o.status) === st)
          .reduce((s, o) => s + o.total, 0)
          .toFixed(2)
      ),
    }));

    const soldMap = new Map<string, { title: string; qty: number; revenue: number }>();
    for (const ord of valid) {
      for (const item of ord.items) {
        const cur = soldMap.get(item.productId) || { title: item.title, qty: 0, revenue: 0 };
        cur.qty += item.quantity;
        cur.revenue += item.price * item.quantity;
        soldMap.set(item.productId, cur);
      }
    }
    const topSelling = Array.from(soldMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
    const topRated = [...products]
      .sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0))
      .slice(0, 5);

    return { totalSales, verifiedRevenue, uniqueCustomers, statusCounts, topSelling, topRated };
  }, [orders, products]);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; email: string; city: string; orders: number; spend: number }
    >();
    for (const o of orders) {
      const key = o.customerPhone || o.customerName;
      const cur = map.get(key) || {
        name: o.customerName,
        phone: o.customerPhone,
        email: o.customerEmail || '',
        city: o.city,
        orders: 0,
        spend: 0,
      };
      cur.orders += 1;
      if (!isCancelledOrder(o.status)) cur.spend += o.total;
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [orders]);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => isActiveOrder(o.status)).length,
    [orders]
  );
  const failedOrdersCount = useMemo(
    () => orders.filter((o) => normalizeOrderStatus(o.status) === 'Failed Delivery').length,
    [orders]
  );
  const deliveredOrdersCount = useMemo(
    () => orders.filter((o) => isDeliveredOrder(o.status)).length,
    [orders]
  );
  const cancelledOrdersCount = useMemo(
    () => orders.filter((o) => isCancelledOrder(o.status)).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const prodQ = orderProductFilter.trim().toLowerCase();
    const fromMs = orderDateFrom ? new Date(`${orderDateFrom}T00:00:00`).getTime() : null;
    const toMs = orderDateTo ? new Date(`${orderDateTo}T23:59:59`).getTime() : null;
    return orders.filter((o) => {
      if (orderBucket === 'active' && !isActiveOrder(o.status)) return false;
      if (orderBucket === 'failed' && normalizeOrderStatus(o.status) !== 'Failed Delivery') return false;
      if (orderBucket === 'delivered' && !isDeliveredOrder(o.status)) return false;
      if (orderBucket === 'cancelled' && !isCancelledOrder(o.status)) return false;
      if (orderStatusFilter !== 'All' && normalizeOrderStatus(o.status) !== orderStatusFilter) {
        return false;
      }
      if (orderSellerFilter !== 'all' && !o.sellerIds.includes(orderSellerFilter)) return false;
      if (
        prodQ &&
        !o.items.some((i) => i.title.toLowerCase().includes(prodQ)) &&
        !o.trackingNumber.toLowerCase().includes(prodQ)
      ) {
        return false;
      }
      if (fromMs !== null || toMs !== null) {
        const ms = timestampToMillis(o.createdAt);
        if (ms !== null) {
          if (fromMs !== null && ms < fromMs) return false;
          if (toMs !== null && ms > toMs) return false;
        }
      }
      return true;
    });
  }, [
    orders,
    orderBucket,
    orderStatusFilter,
    orderSellerFilter,
    orderProductFilter,
    orderDateFrom,
    orderDateTo,
  ]);

  const sellerOptions = useMemo(() => {
    const map = new Map<string, string>();
    sellers.forEach((s) => map.set(s.uid, s.storeName));
    orders.forEach((o) =>
      o.items.forEach((i) => {
        if (!map.has(i.sellerId)) map.set(i.sellerId, i.sellerName);
      })
    );
    return Array.from(map.entries());
  }, [sellers, orders]);

  const awaitingPayments = payments.filter((p) => p.status === 'awaiting_verification').length;
  const pendingAppeals = reviewRequests.filter((r) => r.status === 'pending').length;

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Verifying permissions...
      </div>
    );
  }

  if (!user || !isVerifiedAdmin) {
    return null;
  }

  const navItems: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
    {
      id: 'payments',
      label:
        awaitingPayments > 0
          ? `Payments (${awaitingPayments} due)`
          : `Payments (${payments.length})`,
      icon: CreditCard,
    },
    { id: 'returns', label: `Returns (${returnRequests.length})`, icon: RotateCcw },
    { id: 'products', label: `Products (${products.length})`, icon: Package },
    {
      id: 'moderation',
      label: pendingAppeals > 0 ? `Reviews (${pendingAppeals} due)` : 'Block Logs & Appeals',
      icon: ShieldAlert,
    },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'sellers', label: `Sellers (${sellers.length})`, icon: Users },
    { id: 'delivery', label: 'Delivery Management', icon: Bike },
    { id: 'marketing', label: 'Marketing', icon: Megaphone },
    { id: 'finance', label: 'Finance & VAT', icon: Wallet },
    { id: 'team', label: 'Employees', icon: ShieldCheck },
    { id: 'logs', label: 'Activity Logs', icon: History },
    { id: 'settings', label: 'UPI & Settings', icon: Settings },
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

          <nav className="flex lg:flex-col gap-1 overflow-x-auto scrollbar-none">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    tab === item.id
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block pt-2 border-t border-slate-100 space-y-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#0D9488]" />
                Settings
              </button>
            )}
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

        {/* Main Admin Content */}
        <div className="flex-1 min-w-0 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Admin Dashboard</h1>
              <p className="text-xs text-slate-500">
                Authenticated administrator: {user.email} · Live database totals only
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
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

          {feedback && (
            <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-medium text-[#0F766E]">
              {feedback}
            </div>
          )}

          {loading && (
            <p className="text-xs text-slate-500 mb-4">Syncing latest marketplace data...</p>
          )}

          {tab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Sales',
                    val: formatMoney(analytics.totalSales, settings.currencySymbol),
                  },
                  {
                    label: 'Verified Revenue',
                    val: formatMoney(analytics.verifiedRevenue, settings.currencySymbol),
                  },
                  { label: 'Total Orders', val: String(orders.length) },
                  { label: 'Unique Customers', val: String(analytics.uniqueCustomers) },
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
                  Orders by Fulfillment Status
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.statusCounts}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="sales" fill="#0B1F3A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="font-display text-sm font-semibold text-[#0B1F3A] mb-3">
                    Top Selling Products
                  </h3>
                  {analytics.topSelling.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">No orders yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-sm">
                      {analytics.topSelling.map((p) => (
                        <div key={p.title} className="py-2.5 flex justify-between gap-3">
                          <span className="text-[#0B1F3A] truncate">{p.title}</span>
                          <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                            {p.qty} sold · {formatMoney(p.revenue, settings.currencySymbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="font-display text-sm font-semibold text-[#0B1F3A] mb-3">
                    Top Rated Products
                  </h3>
                  {analytics.topRated.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      No products published.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-sm">
                      {analytics.topRated.map((p) => (
                        <div key={p.id} className="py-2.5 flex justify-between gap-3">
                          <span className="text-[#0B1F3A] truncate">{p.title}</span>
                          <span className="font-mono text-xs text-[#0F766E] tabular-nums shrink-0">
                            {(p.ratingAvg || 0).toFixed(1)} / 5
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              {/* Active / Failed Delivery / Delivered Orders Archive / Cancelled Orders */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'active' as const, label: `Active Orders (${activeOrdersCount})` },
                  { id: 'failed' as const, label: `Failed Delivery (${failedOrdersCount})` },
                  {
                    id: 'delivered' as const,
                    label: `Delivered Orders Archive (${deliveredOrdersCount})`,
                  },
                  { id: 'cancelled' as const, label: `Cancelled Orders (${cancelledOrdersCount})` },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setOrderBucket(b.id);
                      setOrderStatusFilter('All');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      orderBucket === b.id
                        ? b.id === 'failed'
                          ? 'bg-orange-600 text-white'
                          : 'bg-[#0D9488] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {b.id === 'failed' && <AlertTriangle className="w-3.5 h-3.5" />}
                    {b.id === 'delivered' && <Archive className="w-3.5 h-3.5" />}
                    {b.label}
                  </button>
                ))}
              </div>

              {orderBucket === 'failed' && (
                <div className="px-4 py-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-800">
                  Failed deliveries require Admin action: reassign a courier or retry Out for
                  Delivery, mark Delivered once completed, or cancel with a note.
                </div>
              )}

              {orderBucket === 'delivered' && (
                <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  Delivered orders are archived automatically and never deleted — all payment
                  records, items, and delivery history remain preserved here.
                </div>
              )}

              {/* Filter by Status, Seller, Product, Date Range */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="All">All statuses in tab</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <select
                  value={orderSellerFilter}
                  onChange={(e) => setOrderSellerFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                >
                  <option value="all">All sellers</option>
                  {sellerOptions.map(([uid, name]) => (
                    <option key={uid} value={uid}>
                      {name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={orderProductFilter}
                  onChange={(e) => setOrderProductFilter(e.target.value)}
                  placeholder="Product or tracking..."
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  title="From date"
                />
                <input
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => setOrderDateTo(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  title="To date"
                />
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  {orderBucket === 'active'
                    ? 'No active orders match the selected filters.'
                    : orderBucket === 'failed'
                    ? 'No failed delivery orders.'
                    : orderBucket === 'delivered'
                    ? 'No delivered orders archived yet.'
                    : 'No cancelled orders.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((ord) => (
                    <AdminOrderRow
                      key={ord.id}
                      order={ord}
                      history={orderHistory.filter((h) => h.orderId === ord.id)}
                      currency={settings.currencySymbol}
                      onUpdate={async (updates) => {
                        await updateOrderStatusAndDelivery(ord, updates, true);
                        await loadAll();
                        setFeedback(`Updated order ${ord.trackingNumber}.`);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'payments' && (
            <AdminPaymentsTab
              payments={payments}
              currency={settings.currencySymbol}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'returns' && (
            <AdminReturnsRefundsTab
              returnRequests={returnRequests}
              refundRecords={refundRecords}
              currency={settings.currencySymbol}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'products' && (
            <AdminProductsTab
              products={products}
              categories={categories}
              sellers={sellers}
              currency={settings.currencySymbol}
              onEdit={(p) => {
                setEditingProduct(p);
                setProductModalOpen(true);
              }}
              onReload={loadAll}
              onCatalogMutated={onCatalogMutated}
              notify={setFeedback}
            />
          )}

          {tab === 'moderation' && (
            <AdminReviewRequestsTab
              reviewRequests={reviewRequests}
              blockLogs={blockLogs}
              onReload={loadAll}
              onCatalogMutated={onCatalogMutated}
              notify={setFeedback}
            />
          )}

          {tab === 'categories' && (
            <AdminCategoriesTab
              categories={categories}
              subcategories={subcategories}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'sellers' && (
            <AdminSellersReviewTab
              sellers={sellers}
              sellerPayments={sellerPayments}
              customers={customers}
              currency={settings.currencySymbol}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'delivery' && (
            <AdminDeliveryTab
              orders={orders}
              currency={settings.currencySymbol}
              adminEmail={user.email || 'admin'}
              notify={setFeedback}
            />
          )}

          {tab === 'marketing' && (
            <AdminMarketingTab
              coupons={coupons}
              campaigns={campaigns}
              ads={ads}
              settings={settings}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'finance' && (
            <AdminFinanceTab
              orders={orders}
              expenses={expenses}
              payouts={payouts}
              settings={settings}
              onReload={loadAll}
              notify={setFeedback}
            />
          )}

          {tab === 'team' && (
            <AdminTeamTab employees={employees} onReload={loadAll} notify={setFeedback} />
          )}

          {tab === 'logs' && <AdminActivityLogsTab logs={logs} />}

          {tab === 'settings' && (
            <AdminSettingsTab
              settings={settings}
              onSaved={onSettingsUpdated}
              notify={setFeedback}
            />
          )}
        </div>
      </div>

      {productModalOpen && (
        <ProductFormModal
          key={editingProduct?.id || 'new'}
          open={productModalOpen}
          onClose={() => setProductModalOpen(false)}
          initialProduct={editingProduct}
          categories={categories}
          subcategories={subcategories}
          sellerId={user.uid}
          sellerName="e MART Official"
          isAdmin={true}
          onSave={async (payload) => {
            await upsertProduct(payload, Boolean(payload.id), true);
            await loadAll();
            onCatalogMutated();
            setFeedback('Product saved.');
          }}
        />
      )}
    </div>
  );
}

function AdminOrderRow({
  order,
  history,
  currency,
  onUpdate,
}: {
  order: Order;
  history: OrderStatusHistoryEntry[];
  currency: string;
  onUpdate: (updates: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    deliveryPartner: string;
    carrierTrackingCode: string;
    statusNote: string;
  }) => Promise<void>;
}) {
  const normStatus = normalizeOrderStatus(order.status);
  const locked = isTerminalOrderStatus(normStatus);
  const [status, setStatus] = useState<OrderStatus>(normStatus);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [partner, setPartner] = useState(order.deliveryPartner || '');
  const [awb, setAwb] = useState(order.carrierTrackingCode || '');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showHist, setShowHist] = useState(false);
  const [saving, setSaving] = useState(false);

  const validOptions: OrderStatus[] = [
    normStatus,
    ...(VALID_ORDER_TRANSITIONS[normStatus] || []),
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-bold text-[#0B1F3A]">{order.trackingNumber}</p>
          <p className="text-xs text-slate-600">
            {order.customerName} · {order.customerPhone} · {order.city}, {order.state}{' '}
            {order.postalCode}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {order.paymentMethod}
            {order.upiRef ? ` · UTR: ${order.upiRef}` : ''} · {order.items.length} item(s) · Placed{' '}
            {formatTimestamp(order.createdAt)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {order.items.map((i) => `${i.title} (${i.sellerName}) × ${i.quantity}`).join(' · ')}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono font-bold text-[#0B1F3A] tabular-nums">
            {formatMoney(order.total, currency)}
          </p>
          <p className="text-[11px] text-slate-500">
            VAT {formatMoney(order.vatAmount, currency)}
          </p>
        </div>
      </div>

      {normStatus === 'Failed Delivery' && (
        <div className="px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-medium text-orange-800 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Delivery attempt failed. Select Out for Delivery to retry, Delivered once handed over, or
          Cancel Order.
        </div>
      )}
      {normStatus === 'Delivered' && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
          Archived — Delivered {order.deliveredAt ? formatTimestamp(order.deliveredAt) : ''}. Status
          is locked; payment status can still be reconciled.
        </div>
      )}
      {normStatus === 'Cancel Order' && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
          <strong>Cancelled</strong>
          {order.cancelledBy ? ` (${order.cancelledBy})` : ''}
          {order.cancelReason ? `: ${order.cancelReason}` : ''}
        </div>
      )}

      {order.deliveryNotes && (
        <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
          <strong>Delivery Note:</strong> {order.deliveryNotes}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 pt-2 border-t border-slate-100">
        <select
          disabled={locked}
          value={status}
          onChange={(e) => setStatus(e.target.value as OrderStatus)}
          className="lg:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs disabled:bg-slate-50"
          title="Order & delivery status (Admin only)"
        >
          {validOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
          className="lg:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
          title="Payment verification status"
        >
          <option value="awaiting_verification">Awaiting Verification</option>
          <option value="pending_cod">Pending COD</option>
          <option value="verified">Payment Verified</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={partner}
          onChange={(e) => setPartner(e.target.value)}
          className="lg:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
          title="Assign or change courier company"
        >
          <option value="">Courier company</option>
          {partner && !DELIVERY_PARTNERS.includes(partner) && (
            <option value={partner}>{partner}</option>
          )}
          {DELIVERY_PARTNERS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <div className="lg:col-span-3 flex gap-1.5">
          <input
            type="text"
            value={awb}
            onChange={(e) => setAwb(e.target.value)}
            placeholder="Tracking ID / AWB"
            className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => setAwb(generateCarrierTrackingCode(partner))}
            title="Generate tracking ID"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-[#0B1F3A] cursor-pointer shrink-0"
          >
            <Sparkles className="w-3 h-3 text-[#0D9488]" />
            Gen
          </button>
        </div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Shipment note..."
          className="lg:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setErrorMsg('');
            setSaving(true);
            try {
              await onUpdate({
                status,
                paymentStatus,
                deliveryPartner: partner,
                carrierTrackingCode: awb,
                statusNote: note,
              });
              setNote('');
            } catch (err) {
              setErrorMsg(
                err instanceof Error && !err.message.startsWith('{')
                  ? err.message
                  : 'Could not save order update.'
              );
            } finally {
              setSaving(false);
            }
          }}
          className="lg:col-span-1 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? '...' : 'Save'}
        </button>
      </div>

      {errorMsg && (
        <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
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
