import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Copy,
  Package,
  QrCode,
  Tag,
  Zap,
} from 'lucide-react';
import {
  AdminPaymentSettings,
  CartItem,
  Coupon,
  CustomerAddress,
  formatMoney,
  isSafeImageUrl,
  PaymentMethod,
} from '../types/marketplace';
import { lookupCoupon, placeGuestOrder } from '../lib/storefront';
import {
  loadDeliveryProfile,
  LocalOrderDeliveryNote,
  saveDeliveryProfile,
  saveLocalOrderDeliveryNote,
  saveOrderAccessEntry,
} from '../lib/cartAndOrders';
import { ProductImage } from './ProductImage';

interface CheckoutOrderSuccessPayload {
  orderId: string;
  trackingNumber: string;
  accessId: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  total: number;
  itemCount: number;
  itemsSummary: string[];
  deliveryNote: LocalOrderDeliveryNote;
}

interface CheckoutViewProps {
  items: CartItem[];
  settings: AdminPaymentSettings;
  savedAddresses?: CustomerAddress[];
  customerEmailDefault?: string;
  isBuyNow?: boolean;
  orderPrefix?: string;
  onBack: () => void;
  onOrderSuccess: (payload: CheckoutOrderSuccessPayload) => void;
  onTrackOrder: (trackingNumber: string) => void;
  onOpenMyOrders?: () => void;
}

export function CheckoutView({
  items,
  settings,
  savedAddresses = [],
  customerEmailDefault = '',
  isBuyNow = false,
  orderPrefix = 'EM',
  onBack,
  onOrderSuccess,
  onTrackOrder,
  onOpenMyOrders,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saveProfileOnDevice, setSaveProfileOnDevice] = useState(true);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState('');

  const hasUpiConfigured = settings.upiEnabled && (Boolean(settings.upiId) || Boolean(settings.qrCodeUrl));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    hasUpiConfigured ? 'UPI' : 'COD'
  );
  const [upiRef, setUpiRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderId: string;
    trackingNumber: string;
    accessId: string;
    paymentMethod: PaymentMethod;
    total: number;
  } | null>(null);

  useEffect(() => {
    const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
    if (defaultAddr) {
      setCustomerName((v) => v || defaultAddr.fullName);
      setCustomerPhone((v) => v || defaultAddr.phone);
      setShippingAddress((v) => v || defaultAddr.shippingAddress);
      setCity((v) => v || defaultAddr.city);
      setState((v) => v || defaultAddr.state);
      setPostalCode((v) => v || defaultAddr.postalCode);
    } else {
      const saved = loadDeliveryProfile();
      if (saved.fullName) setCustomerName((v) => v || saved.fullName);
      if (saved.email) setCustomerEmail((v) => v || saved.email);
      if (saved.phone) setCustomerPhone((v) => v || saved.phone);
      if (saved.shippingAddress) setShippingAddress((v) => v || saved.shippingAddress);
      if (saved.city) setCity((v) => v || saved.city);
      if (saved.state) setState((v) => v || saved.state);
      if (saved.postalCode) setPostalCode((v) => v || saved.postalCode);
    }
    if (customerEmailDefault) {
      setCustomerEmail((v) => v || customerEmailDefault);
    }
  }, [savedAddresses, customerEmailDefault]);

  const applySavedAddress = (addr: CustomerAddress) => {
    setCustomerName(addr.fullName);
    setCustomerPhone(addr.phone);
    setShippingAddress(addr.shippingAddress);
    setCity(addr.city);
    setState(addr.state);
    setPostalCode(addr.postalCode);
  };

  const previewTracking = useMemo(() => {
    const safePrefix = (orderPrefix || 'EM').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'EM';
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `${safePrefix}-${new Date().getFullYear()}-${rand}`;
  }, [orderPrefix]);

  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const discountAmount = useMemo(() => {
    if (!appliedCoupon || subtotal < appliedCoupon.minOrder) return 0;
    if (appliedCoupon.discountType === 'flat') return Math.min(subtotal, appliedCoupon.value);
    const pct = (subtotal * appliedCoupon.value) / 100;
    return appliedCoupon.maxDiscount ? Math.min(pct, appliedCoupon.maxDiscount) : pct;
  }, [appliedCoupon, subtotal]);

  const taxable = Math.max(0, subtotal - discountAmount);
  const vatAmount = (taxable * settings.vatRate) / 100;
  const shippingFee =
    subtotal >= settings.freeShippingThreshold || items.length === 0 ? 0 : settings.shippingFee;
  const total = taxable + vatAmount + shippingFee;

  const upiUri = settings.upiId
    ? `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
        settings.paymentName || settings.brandName
      )}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`eMART ${previewTracking}`)}`
    : '';

  const uploadedQrValid = Boolean(settings.qrCodeUrl && isSafeImageUrl(settings.qrCodeUrl));

  const handleApplyCoupon = async () => {
    setCouponMsg('');
    if (!couponInput.trim()) return;
    try {
      const c = await lookupCoupon(couponInput);
      if (!c) {
        setAppliedCoupon(null);
        setCouponMsg('Coupon code not found or inactive.');
        return;
      }
      if (subtotal < c.minOrder) {
        setAppliedCoupon(null);
        setCouponMsg(
          `Minimum order of ${formatMoney(c.minOrder, settings.currencySymbol)} required.`
        );
        return;
      }
      setAppliedCoupon(c);
      setCouponMsg(`Applied ${c.code}.`);
    } catch {
      setCouponMsg('Unable to validate coupon right now.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (items.length === 0) {
      setErrorMsg('Your cart is empty.');
      return;
    }
    if (!hasUpiConfigured && !settings.codEnabled) {
      setErrorMsg('No payment method is currently enabled by the marketplace admin.');
      return;
    }
    if (paymentMethod === 'UPI' && !upiRef.trim()) {
      setErrorMsg('Enter your UPI transaction / UTR reference so the admin can verify payment.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeGuestOrder({
        trackingNumber: previewTracking,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        city,
        state,
        postalCode,
        items: items.map((i) => ({
          productId: i.product.id,
          title: i.product.title.slice(0, 160),
          sellerId: i.product.sellerId,
          sellerName: i.product.sellerName.slice(0, 100),
          price: i.product.price,
          mrp: i.product.mrp,
          quantity: i.quantity,
          image: i.product.images[0] || '',
          returnable: i.product.returnable !== false,
        })),
        subtotal,
        discountAmount,
        couponCode: appliedCoupon?.code || '',
        vatRate: settings.vatRate,
        vatAmount,
        shippingFee,
        total,
        paymentMethod,
        upiRef: paymentMethod === 'UPI' ? upiRef : '',
      });
      const deliveryNote: LocalOrderDeliveryNote = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
      };
      if (saveProfileOnDevice) {
        saveDeliveryProfile({
          fullName: deliveryNote.customerName,
          email: customerEmail.trim(),
          phone: deliveryNote.customerPhone,
          shippingAddress: deliveryNote.shippingAddress,
          city: deliveryNote.city,
          state: deliveryNote.state,
          postalCode: deliveryNote.postalCode,
        });
      }
      saveOrderAccessEntry({
        trackingNumber: result.trackingNumber,
        accessId: result.accessId,
        createdAt: new Date().toISOString(),
      });
      saveLocalOrderDeliveryNote(result.trackingNumber, deliveryNote);
      setConfirmedOrder({
        orderId: result.orderId,
        trackingNumber: result.trackingNumber,
        accessId: result.accessId,
        paymentMethod,
        total,
      });
      onOrderSuccess({
        orderId: result.orderId,
        trackingNumber: result.trackingNumber,
        accessId: result.accessId,
        paymentMethod,
        paymentStatus: paymentMethod === 'UPI' ? 'awaiting_verification' : 'pending_cod',
        total,
        itemCount: items.reduce((s, i) => s + i.quantity, 0),
        itemsSummary: items.map((i) => `${i.product.title} × ${i.quantity}`.slice(0, 120)),
        deliveryNote,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.startsWith('{')
          ? 'Order could not be saved. Please verify your delivery details and try again.'
          : err instanceof Error
          ? err.message
          : 'Checkout failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  if (confirmedOrder) {
    const myOrderDirectLink = `${window.location.origin}${window.location.pathname}?order=${encodeURIComponent(
      confirmedOrder.trackingNumber
    )}&token=${encodeURIComponent(confirmedOrder.accessId)}`;

    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mb-2">
            Order Placed Successfully
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            {confirmedOrder.paymentMethod === 'UPI'
              ? 'Your UPI reference has been submitted to Payment Verification and remains marked Awaiting Verification until explicitly confirmed by an administrator.'
              : 'Your Cash on Delivery order is recorded with Pending status. Saved automatically in My Orders on this device.'}
          </p>

          <div className="bg-[#F4F7FA] border border-slate-200 rounded-lg p-4 mb-6 text-left space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Order / Tracking ID</span>
              <button
                type="button"
                onClick={() => copyText('tracking', confirmedOrder.trackingNumber)}
                className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0B1F3A] hover:text-[#0D9488] cursor-pointer"
              >
                {confirmedOrder.trackingNumber}
                <Copy className="w-3.5 h-3.5" />
                {copiedKey === 'tracking' && (
                  <span className="text-[10px] font-sans text-[#0D9488]">Copied</span>
                )}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Payment Method</span>
              <span className="font-medium text-[#0B1F3A]">{confirmedOrder.paymentMethod}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Payment Status</span>
              <span className="font-medium text-amber-700">
                {confirmedOrder.paymentMethod === 'UPI' ? 'Awaiting Verification' : 'Pending COD'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="font-semibold text-[#0B1F3A]">Total Payable</span>
              <span className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                {formatMoney(confirmedOrder.total, settings.currencySymbol)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">Private My Orders link (allows pre-ship cancel)</span>
              <button
                type="button"
                onClick={() => copyText('secret', myOrderDirectLink)}
                className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
                {copiedKey === 'secret' ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">Public tracking link</span>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'public',
                    `${window.location.origin}${window.location.pathname}?track=${encodeURIComponent(
                      confirmedOrder.trackingNumber
                    )}`
                  )
                }
                className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
                {copiedKey === 'public' ? 'Copied!' : 'Copy Track'}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {onOpenMyOrders && (
              <button
                type="button"
                onClick={onOpenMyOrders}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold text-sm cursor-pointer"
              >
                <Package className="w-4 h-4" />
                View in My Orders
              </button>
            )}
            <button
              type="button"
              onClick={() => onTrackOrder(confirmedOrder.trackingNumber)}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white font-semibold text-sm cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={onBack}
              className="flex-1 py-2.5 px-4 rounded-lg border border-slate-200 text-[#0B1F3A] font-semibold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Shop More
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] mb-5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to store
      </button>

      <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mb-1">
        {isBuyNow ? 'Direct Buy Now Checkout' : 'Guest Checkout'}
      </h1>
      <p className="text-sm text-slate-500 mb-4">
        No customer account required. Enter your delivery details and complete payment using the
        active marketplace payment methods.
      </p>
      {isBuyNow && (
        <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-4 py-2.5 text-xs font-medium text-[#0F766E]">
          <Zap className="w-4 h-4 shrink-0" />
          Checking out this selected product directly — your regular shopping cart items remain saved.
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 lg:p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
              Delivery Details
            </h2>
            {savedAddresses.length > 0 && (
              <div className="space-y-2 pb-2 border-b border-slate-100">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Saved Addresses
                </p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] bg-[#F4F7FA] text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-[#0B1F3A]">{addr.label}</span>
                      {addr.isDefault && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#0F766E]">
                          Default
                        </span>
                      )}
                      <span className="block text-[11px] text-slate-600 line-clamp-1">
                        {addr.shippingAddress}, {addr.city}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name *
                </label>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Phone Number *
                </label>
                <input
                  required
                  type="tel"
                  maxLength={30}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email (optional)
              </label>
              <input
                type="email"
                maxLength={200}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Street Address *
              </label>
              <input
                required
                type="text"
                maxLength={300}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">City *</label>
                <input
                  required
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">State *</label>
                <input
                  required
                  type="text"
                  maxLength={80}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  PIN Code *
                </label>
                <input
                  required
                  type="text"
                  maxLength={20}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveProfileOnDevice}
                onChange={(e) => setSaveProfileOnDevice(e.target.checked)}
                className="rounded border-slate-300 accent-[#0D9488]"
              />
              Save these delivery details on this device for faster checkout next time
            </label>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 lg:p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#0B1F3A]">Payment Method</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hasUpiConfigured && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('UPI')}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'UPI'
                      ? 'border-[#0D9488] bg-[#F0FDFA]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#0B1F3A] mb-1">
                    <QrCode className="w-4 h-4 text-[#0D9488]" />
                    UPI / QR Payment
                  </div>
                  <p className="text-xs text-slate-600">{settings.paymentName || 'e MART UPI'}</p>
                </button>
              )}
              {settings.codEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('COD')}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'COD'
                      ? 'border-[#0D9488] bg-[#F0FDFA]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#0B1F3A] mb-1">
                    <Banknote className="w-4 h-4 text-[#0D9488]" />
                    Cash on Delivery
                  </div>
                  <p className="text-xs text-slate-600">Pay at delivery time.</p>
                </button>
              )}
            </div>

            {paymentMethod === 'UPI' && hasUpiConfigured && (
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-5 items-center">
                <div className="bg-white p-3 rounded-lg border border-slate-200 shrink-0">
                  {uploadedQrValid ? (
                    <img
                      src={settings.qrCodeUrl}
                      alt={`${settings.paymentName} QR`}
                      className="w-36 h-36 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : upiUri ? (
                    <QRCodeSVG value={upiUri} size={140} level="M" />
                  ) : null}
                </div>
                <div className="flex-1 w-full space-y-2.5">
                  <div className="text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-[#0B1F3A]">
                      {settings.paymentName || settings.brandName}
                    </p>
                    <p>
                      Pay{' '}
                      <strong className="font-mono text-[#0B1F3A]">
                        {formatMoney(total, settings.currencySymbol)}
                      </strong>
                      {settings.upiId && (
                        <>
                          {' '}to <strong className="font-mono text-[#0B1F3A]">{settings.upiId}</strong>
                        </>
                      )}
                    </p>
                    {settings.instructions && (
                      <p className="text-slate-600 leading-relaxed">{settings.instructions}</p>
                    )}
                    <p>
                      Ref: <span className="font-mono">{previewTracking}</span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      UPI Transaction ID / UTR *
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={upiRef}
                      onChange={(e) => setUpiRef(e.target.value)}
                      placeholder="12-digit UTR number from your UPI app"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Your order enters <strong>Awaiting Verification</strong> and is never confirmed
                    as paid until the admin verifies your UTR reference.
                  </p>
                </div>
              </div>
            )}

            {settings.upiEnabled && !hasUpiConfigured && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                UPI payment is awaiting admin UPI ID or QR code setup. You can complete your order
                with Cash on Delivery.
              </p>
            )}
          </div>
        </div>

        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 lg:p-6 space-y-5 sticky top-20">
          <h2 className="font-display text-base font-semibold text-[#0B1F3A]">Order Summary</h2>

          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {items.map(({ product, quantity }) => (
              <div key={product.id} className="py-3 flex gap-3 first:pt-0">
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#F4F7FA] shrink-0">
                  <ProductImage
                    src={product.images[0]}
                    alt={product.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#0B1F3A] line-clamp-1">{product.title}</p>
                  <p className="text-xs text-slate-500">
                    Qty {quantity} · {product.sellerName}
                  </p>
                  <p
                    className={`text-[11px] font-medium mt-0.5 ${
                      product.returnable !== false ? 'text-[#0F766E]' : 'text-amber-700'
                    }`}
                  >
                    {product.returnable !== false
                      ? 'Returnable (24h · damaged/wrong item)'
                      : 'No Return Available'}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                  {formatMoney(product.price * quantity, settings.currencySymbol)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Coupon code"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132D52] cursor-pointer"
              >
                Apply
              </button>
            </div>
            {couponMsg && (
              <p
                className={`text-xs mt-1.5 ${
                  appliedCoupon ? 'text-[#0F766E]' : 'text-amber-700'
                }`}
              >
                {couponMsg}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatMoney(subtotal, settings.currencySymbol)}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#0F766E]">
                <span>Coupon Discount</span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(discountAmount, settings.currencySymbol)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>VAT ({settings.vatRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatMoney(vatAmount, settings.currencySymbol)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span className="font-mono tabular-nums">
                {shippingFee === 0
                  ? 'Free'
                  : formatMoney(shippingFee, settings.currencySymbol)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-bold text-[#0B1F3A]">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {formatMoney(total, settings.currencySymbol)}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="w-full py-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-display font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Placing Order...'
              : `Place Order · ${formatMoney(total, settings.currencySymbol)}`}
          </button>
        </aside>
      </form>
    </div>
  );
}
