import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  MapPin,
  Package,
  RefreshCw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  AdminPaymentSettings,
  canCustomerCancelOrder,
  CustomerOrderAccess,
  formatMoney,
  formatTimestamp,
  isActiveOrder,
  isCancelledOrder,
  isDeliveredOrder,
  normalizeOrderStatus,
  OrderStatus,
} from '../types/marketplace';
import {
  cancelOrderByCustomer,
  fetchMyOrdersByTokens,
  fetchOrderAccessByToken,
  getLocalOrderDeliveryNote,
  getSavedOrderAccessEntries,
  saveOrderAccessEntry,
} from '../lib/cartAndOrders';
import { fetchSyncedCustomerOrders } from '../lib/customerAccount';
import { ProductImage } from './ProductImage';

interface MyOrdersViewProps {
  settings: AdminPaymentSettings;
  user?: User | null;
  allowCustomerCancel?: boolean;
  onBackHome: () => void;
  onTrackOrder: (trackingNumber: string) => void;
  initialOrderToken?: string;
}

type OrdersTab = 'active' | 'delivered' | 'cancelled';

function statusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Cancel Order':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'Failed Delivery':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Out for Delivery':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Shipped':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Ready for Pickup':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    case 'Processing':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Order Confirmed':
      return 'bg-[#F0FDFA] text-[#0F766E] border-[#0D9488]/30';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export function MyOrdersView({
  settings,
  user,
  allowCustomerCancel = true,
  onBackHome,
  onTrackOrder,
  initialOrderToken,
}: MyOrdersViewProps) {
  const [orders, setOrders] = useState<CustomerOrderAccess[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<OrdersTab>('active');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupMessage, setLookupMessage] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      if (initialOrderToken) {
        const fetched = await fetchOrderAccessByToken(initialOrderToken);
        if (fetched) {
          saveOrderAccessEntry({
            trackingNumber: fetched.trackingNumber,
            accessId: fetched.accessId,
            createdAt: new Date().toISOString(),
          });
        }
      }
      const entries = getSavedOrderAccessEntries();
      const [localLoaded, syncedLoaded] = await Promise.all([
        fetchMyOrdersByTokens(entries),
        user ? fetchSyncedCustomerOrders(user.uid) : Promise.resolve([]),
      ]);
      const byAccess = new Map<string, CustomerOrderAccess>();
      for (const o of localLoaded) byAccess.set(o.accessId, o);
      for (const o of syncedLoaded) {
        if (!byAccess.has(o.accessId)) byAccess.set(o.accessId, o);
      }
      const merged = Array.from(byAccess.values());
      // Sort newest first by saved entry position / creation timestamp
      merged.sort((a, b) => {
        const ta = entries.findIndex((e) => e.accessId === a.accessId);
        const tb = entries.findIndex((e) => e.accessId === b.accessId);
        if (ta !== -1 && tb !== -1) return ta - tb;
        if (ta !== -1) return -1;
        if (tb !== -1) return 1;
        return 0;
      });
      setOrders(merged);
    } finally {
      setLoading(false);
    }
  }, [initialOrderToken, user]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const activeOrders = useMemo(
    () => orders.filter((o) => isActiveOrder(o.status)),
    [orders]
  );
  const deliveredOrders = useMemo(
    () => orders.filter((o) => isDeliveredOrder(o.status)),
    [orders]
  );
  const cancelledOrders = useMemo(
    () => orders.filter((o) => isCancelledOrder(o.status)),
    [orders]
  );

  const visibleOrders =
    tab === 'active'
      ? activeOrders
      : tab === 'delivered'
      ? deliveredOrders
      : cancelledOrders;

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = lookupInput.trim();
    if (!raw) return;
    setLookupMessage('');

    // Check if user pasted a full private link with ?token=...
    let tokenCandidate = '';
    if (raw.includes('token=')) {
      try {
        const url = new URL(raw, window.location.origin);
        tokenCandidate = url.searchParams.get('token') || '';
      } catch {
        const match = raw.match(/token=([a-zA-Z0-9_-]+)/);
        tokenCandidate = match ? match[1] : '';
      }
    } else if (raw.startsWith('acc-')) {
      tokenCandidate = raw;
    }

    if (tokenCandidate) {
      setLookupBusy(true);
      try {
        const found = await fetchOrderAccessByToken(tokenCandidate);
        if (!found) {
          setLookupMessage('Order access link/token not found. Check the link and try again.');
          return;
        }
        saveOrderAccessEntry({
          trackingNumber: found.trackingNumber,
          accessId: found.accessId,
          createdAt: new Date().toISOString(),
        });
        setLookupInput('');
        setLookupMessage(`Order ${found.trackingNumber} added to My Orders on this device.`);
        await loadOrders();
        if (isDeliveredOrder(found.status)) setTab('delivered');
        else if (isCancelledOrder(found.status)) setTab('cancelled');
        else setTab('active');
      } finally {
        setLookupBusy(false);
      }
      return;
    }

    // Otherwise treat as Order ID / Tracking Number
    onTrackOrder(raw.toUpperCase());
  };

  const handleConfirmCancel = async (order: CustomerOrderAccess) => {
    setCancelBusy(true);
    setActionMsg(null);
    try {
      const updated = await cancelOrderByCustomer({
        access: order,
        reason: cancelReason,
      });
      setOrders((prev) =>
        prev.map((item) => (item.accessId === updated.accessId ? updated : item))
      );
      setCancellingId(null);
      setCancelReason('');
      setActionMsg({
        type: 'ok',
        text: `Order ${order.trackingNumber} has been cancelled.`,
      });
    } catch (err) {
      setActionMsg({
        type: 'err',
        text:
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'Unable to cancel this order right now. Please refresh and check order status.',
      });
    } finally {
      setCancelBusy(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 lg:px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">My Orders</h1>
          <p className="text-sm text-slate-500">
            Orders placed on this device are securely stored here — no customer login required.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Add by Private Order Token or Track by Order ID */}
      <form
        onSubmit={handleLookupSubmit}
        className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Enter Order ID (EM-2026-...) to track or paste private order link / acc- token"
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          />
        </div>
        <button
          type="submit"
          disabled={lookupBusy}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <KeyRound className="w-4 h-4" />
          {lookupBusy ? 'Checking...' : 'Track / Import Order'}
        </button>
      </form>
      {lookupMessage && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#F0FDFA] border border-[#0D9488]/25 text-xs font-medium text-[#0F766E]">
          {lookupMessage}
        </div>
      )}
      {actionMsg && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-lg text-xs font-medium border ${
            actionMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Order Status Tabs */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-slate-200 pb-3">
        {[
          {
            id: 'active' as OrdersTab,
            label: 'Active Orders',
            count: activeOrders.length,
            icon: Truck,
          },
          {
            id: 'delivered' as OrdersTab,
            label: 'Delivered Orders',
            count: deliveredOrders.length,
            icon: Archive,
          },
          {
            id: 'cancelled' as OrdersTab,
            label: 'Cancelled Orders',
            count: cancelledOrders.length,
            icon: XCircle,
          },
        ].map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              tab === id
                ? 'bg-[#0D9488] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            <span
              className={`font-mono text-xs px-1.5 py-0.5 rounded tabular-nums ${
                tab === id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Loading your orders...
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="font-display font-semibold text-[#0B1F3A] mb-1">
            {tab === 'active'
              ? 'No active orders on this device'
              : tab === 'delivered'
              ? 'No delivered orders yet'
              : 'No cancelled orders'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-5">
            Orders placed from this browser appear here automatically. If you placed an order on
            another device, paste your private order link above or enter the Order ID to track.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => {
            const status = normalizeOrderStatus(order.status);
            const canCancel = allowCustomerCancel && canCustomerCancelOrder(status);
            const localNote = getLocalOrderDeliveryNote(order.trackingNumber);
            const historyExpanded = expandedHistoryId === order.accessId;
            const cancelOpen = cancellingId === order.accessId;
            const history = order.statusHistory || [];

            return (
              <div
                key={order.accessId}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                {/* Header Row */}
                <div className="bg-[#F4F7FA] border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                    <div>
                      <span className="text-slate-500">Order ID </span>
                      <span className="font-mono font-bold text-[#0B1F3A]">
                        {order.trackingNumber}
                      </span>
                    </div>
                    <div className="text-slate-500 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTimestamp(order.createdAt)}
                    </div>
                    <div className="text-slate-600">
                      {order.paymentMethod} ·{' '}
                      <span className="font-semibold capitalize">
                        {order.paymentStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold ${statusBadgeClass(
                      status
                    )}`}
                  >
                    {status}
                  </span>
                </div>

                {/* Items */}
                <div className="p-5 space-y-4">
                  <div className="divide-y divide-slate-100">
                    {order.items.map((item, idx) => (
                      <div key={`${item.productId}-${idx}`} className="py-3 first:pt-0 flex gap-3.5 items-center">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F4F7FA] border border-slate-100 shrink-0">
                          <ProductImage
                            src={item.image}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#0B1F3A] line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Seller: {item.sellerName} · Qty {item.quantity}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.returnable ? '24h Returnable (damaged/wrong)' : 'No Return'}
                          </p>
                        </div>
                        <div className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums shrink-0">
                          {formatMoney(item.price * item.quantity, settings.currencySymbol)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Delivery & Totals Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                    <div className="space-y-1 text-slate-600">
                      <p className="font-semibold text-[#0B1F3A] inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                        Delivery Details
                      </p>
                      {localNote ? (
                        <>
                          <p>
                            {localNote.customerName} · {localNote.customerPhone}
                          </p>
                          <p>
                            {localNote.shippingAddress}, {localNote.city}, {localNote.state}{' '}
                            {localNote.postalCode}
                          </p>
                        </>
                      ) : (
                        <p>
                          {order.city}, {order.state}
                          {order.postalCode ? ` ${order.postalCode}` : ''}
                        </p>
                      )}
                      {order.deliveryPartner && (
                        <p className="text-[#0F766E] font-medium">
                          Courier Company: {order.deliveryPartner}
                          {order.carrierTrackingCode
                            ? ` · Tracking ID: ${order.carrierTrackingCode}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="md:text-right space-y-1 text-slate-600">
                      <p>
                        Subtotal:{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(order.subtotal, settings.currencySymbol)}
                        </span>
                      </p>
                      {order.discountAmount > 0 && (
                        <p className="text-[#0F766E]">
                          Discount:{' '}
                          <span className="font-mono tabular-nums">
                            -{formatMoney(order.discountAmount, settings.currencySymbol)}
                          </span>
                        </p>
                      )}
                      <p>
                        VAT:{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(order.vatAmount, settings.currencySymbol)}
                        </span>{' '}
                        · Shipping:{' '}
                        <span className="font-mono tabular-nums">
                          {order.shippingFee === 0
                            ? 'Free'
                            : formatMoney(order.shippingFee, settings.currencySymbol)}
                        </span>
                      </p>
                      <p className="text-sm font-bold text-[#0B1F3A]">
                        Total:{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(order.total, settings.currencySymbol)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {status === 'Cancel Order' && (order.cancelReason || order.cancelledBy) && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      <strong>Order Cancelled</strong>
                      {order.cancelledBy ? ` (${order.cancelledBy})` : ''}
                      {order.cancelReason ? `: ${order.cancelReason}` : ''}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onTrackOrder(order.trackingNumber)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      {status === 'Delivered' ? 'Tracking & 24h Return' : 'Live Tracking'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryId((cur) =>
                          cur === order.accessId ? null : order.accessId
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Status History ({history.length})
                      {historyExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancellingId((cur) =>
                            cur === order.accessId ? null : order.accessId
                          );
                          setCancelReason('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer ml-auto"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel Order
                      </button>
                    )}

                    {!canCancel && isActiveOrder(status) && (
                      <span className="text-[11px] text-slate-500 ml-auto">
                        Orders ready for pickup or shipped cannot be cancelled
                      </span>
                    )}
                  </div>

                  {/* Inline Customer Cancel Box */}
                  {cancelOpen && canCancel && (
                    <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-3">
                      <p className="text-xs font-semibold text-red-800">
                        Cancel Order {order.trackingNumber} (allowed before shipment)
                      </p>
                      <input
                        type="text"
                        maxLength={240}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Reason for cancellation (e.g. ordered by mistake, wrong address)"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-red-200 text-xs focus:outline-none focus:ring-2 focus:ring-red-400"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={cancelBusy}
                          onClick={() => void handleConfirmCancel(order)}
                          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {cancelBusy ? 'Cancelling...' : 'Confirm Cancel Order'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancellingId(null)}
                          className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Keep Order
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Status History Timeline */}
                  {historyExpanded && (
                    <div className="p-4 rounded-lg bg-[#F4F7FA] border border-slate-200 space-y-2.5">
                      <p className="text-xs font-semibold text-[#0B1F3A]">Order Status History</p>
                      {history.length === 0 ? (
                        <p className="text-xs text-slate-500">Order placed — status: {status}</p>
                      ) : (
                        <div className="space-y-2">
                          {[...history].reverse().map((step, i) => (
                            <div
                              key={`${step.at}-${i}`}
                              className="flex flex-wrap items-start justify-between gap-2 text-xs pb-2 border-b border-slate-200/70 last:border-0 last:pb-0"
                            >
                              <div>
                                <span className="font-semibold text-[#0B1F3A]">
                                  {normalizeOrderStatus(step.status)}
                                </span>
                                {step.note && <p className="text-slate-600 mt-0.5">{step.note}</p>}
                              </div>
                              <span className="text-slate-500 font-mono text-[11px] shrink-0">
                                {formatTimestamp(step.at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
