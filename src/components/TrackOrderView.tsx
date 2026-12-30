import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  ImagePlus,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  ALLOWED_RETURN_REASONS,
  compressUploadFile,
  CustomerOrderLookup,
  formatMoney,
  formatTimestamp,
  FULFILLMENT_STEPS,
  getReturnWindowInfo,
  LIMITS,
  MarketplaceSettings,
  normalizeOrderStatus,
  ReturnStatusProjection,
  TrackingRecord,
} from '../types/marketplace';
import { lookupTracking } from '../lib/storefront';
import {
  fetchReturnStatusByTracking,
  lookupCustomerOrder,
  submitStrictReturnRequest,
} from '../lib/marketplaceOps';
import { recordCustomerReturnRef } from '../lib/customerAccount';
import { fetchCustomerDeliveryOtp } from '../lib/deliveryService';
import { ProductImage } from './ProductImage';

interface TrackOrderViewProps {
  initialCode?: string;
  recentCodes: string[];
  settings: MarketplaceSettings;
  user?: User | null;
  onBackHome?: () => void;
}

export function TrackOrderView({
  initialCode = '',
  recentCodes,
  settings,
  user,
  onBackHome,
}: TrackOrderViewProps) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [record, setRecord] = useState<TrackingRecord | null>(null);
  const [lookup, setLookup] = useState<CustomerOrderLookup | null>(null);
  const [returnStatus, setReturnStatus] = useState<ReturnStatusProjection | null>(null);
  const [deliveryOtpInfo, setDeliveryOtpInfo] = useState<{
    otp: string;
    partnerName: string;
    partnerCode: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const [phoneLast4Input, setPhoneLast4Input] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneErr, setPhoneErr] = useState('');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [returnReason, setReturnReason] = useState<(typeof ALLOWED_RETURN_REASONS)[number]>(
    ALLOWED_RETURN_REASONS[0]
  );
  const [returnNote, setReturnNote] = useState('');
  const [evidencePhotos, setEvidencePhotos] = useState<string[]>([]);
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnMsg, setReturnMsg] = useState('');
  const [returnErr, setReturnErr] = useState('');

  const runLookup = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setNotFound(false);
    setReturnMsg('');
    setReturnErr('');
    setPhoneErr('');
    setPhoneVerified(false);
    setPhoneLast4Input('');
    setEvidencePhotos([]);
    try {
      const [trk, cust, retSt, otpInfo] = await Promise.all([
        lookupTracking(clean),
        lookupCustomerOrder(clean),
        fetchReturnStatusByTracking(clean),
        fetchCustomerDeliveryOtp(clean),
      ]);
      setRecord(trk);
      setLookup(cust);
      setReturnStatus(retSt);
      setDeliveryOtpInfo(otpInfo);
      if (!trk) {
        setNotFound(true);
      } else {
        const firstReturnable = cust?.items.find((i) => i.returnable !== false);
        setSelectedProductId(firstReturnable?.productId || '');
        if (!cust?.phoneLast4) {
          setPhoneVerified(true);
        }
      }
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      runLookup(initialCode);
    }
  }, [initialCode]);

  const handleVerifyPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookup) return;
    const clean = phoneLast4Input.replace(/\D/g, '').slice(-4);
    if (clean.length === 4 && clean === lookup.phoneLast4) {
      setPhoneVerified(true);
      setPhoneErr('');
    } else {
      setPhoneErr('Last 4 digits do not match the phone number used on this order.');
    }
  };

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setReturnErr('');
    const slots = LIMITS.maxEvidencePhotos - evidencePhotos.length;
    if (slots <= 0) {
      setReturnErr(`Maximum ${LIMITS.maxEvidencePhotos} evidence photos allowed.`);
      return;
    }
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, slots)) {
        const dataUrl = await compressUploadFile(file, 640, 120000);
        if (dataUrl.length <= 160000) uploaded.push(dataUrl);
      }
      setEvidencePhotos((prev) => [...prev, ...uploaded].slice(0, LIMITS.maxEvidencePhotos));
    } catch {
      setReturnErr('Could not process selected photo.');
    }
    e.target.value = '';
  };

  const returnWindow = getReturnWindowInfo(lookup?.deliveredAt ?? record?.deliveredAt);
  const returnableItems = (lookup?.items || []).filter((i) => i.returnable !== false);
  const selectedItem = returnableItems.find((i) => i.productId === selectedProductId);

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    setReturnErr('');
    setReturnMsg('');

    if (normalizedStatus !== 'Delivered') {
      setReturnErr('Returns can only be requested after the order is delivered.');
      return;
    }
    if (!returnWindow.eligible) {
      setReturnErr(returnWindow.remainingLabel);
      return;
    }
    if (lookup && returnableItems.length === 0) {
      setReturnErr('No items in this order are eligible for return.');
      return;
    }
    if (lookup && !selectedItem) {
      setReturnErr('Select an eligible product to return.');
      return;
    }

    setReturnSubmitting(true);
    try {
      const returnId = await submitStrictReturnRequest({
        orderId: record.orderId,
        trackingNumber: record.trackingNumber,
        productId: selectedItem?.productId || '',
        productTitle: selectedItem?.title || record.itemsSummary[0] || '',
        sellerId: selectedItem?.sellerId || record.sellerIds[0] || '',
        reason: returnReason,
        customerNote: returnNote,
        evidencePhotos,
        refundAmount: selectedItem ? selectedItem.price * selectedItem.quantity : record.total,
      });
      if (user) {
        await recordCustomerReturnRef(user.uid, {
          returnId,
          orderId: record.orderId,
          trackingNumber: record.trackingNumber,
          productTitle: selectedItem?.title || record.itemsSummary[0] || '',
          reason: returnReason,
          refundAmount: selectedItem ? selectedItem.price * selectedItem.quantity : record.total,
        });
      }
      setReturnNote('');
      setEvidencePhotos([]);
      const freshRet = await fetchReturnStatusByTracking(record.trackingNumber);
      setReturnStatus(freshRet);
      setReturnMsg(
        'Return request submitted for admin review. Returns and refunds are never auto-approved.'
      );
    } catch {
      setReturnErr('Could not submit return request. Please try again.');
    } finally {
      setReturnSubmitting(false);
    }
  };

  const normalizedStatus = record ? normalizeOrderStatus(record.status) : null;
  const currentStepIdx = normalizedStatus ? FULFILLMENT_STEPS.indexOf(normalizedStatus) : -1;
  const statusHistory = lookup?.statusHistory || record?.statusHistory || [];

  return (
    <div className="max-w-3xl mx-auto px-4 lg:px-6 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mb-1">
            Order Lookup & Tracking
          </h1>
          <p className="text-sm text-slate-600">
            Track guest orders, view timestamped status history, or submit a 24-hour return request.
          </p>
        </div>
        {onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0B1F3A] hover:border-[#0D9488] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runLookup(codeInput);
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 mb-5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="e.g., EM-2026-482910"
            className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Searching...' : 'Track Order'}
        </button>
      </form>

      {recentCodes.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Recent orders on this device:</span>
          {recentCodes.slice(0, 5).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setCodeInput(code);
                runLookup(code);
              }}
              className="font-mono font-semibold text-[#0B1F3A] bg-white border border-slate-200 hover:border-[#0D9488] px-2.5 py-1 rounded-md cursor-pointer"
            >
              {code}
            </button>
          ))}
        </div>
      )}

      {notFound && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <Package className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <p className="font-display font-semibold text-[#0B1F3A]">Order not found</p>
          <p className="text-sm text-slate-500 mt-1">
            Double-check the tracking number from your order confirmation screen.
          </p>
        </div>
      )}

      {record && (
        <div className="space-y-5">
          {/* Status Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Tracking Number</p>
                <p className="font-mono text-lg font-bold text-[#0B1F3A]">
                  {record.trackingNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Current Status</p>
                <p
                  className={`font-display font-semibold text-sm ${
                    normalizedStatus === 'Cancel Order'
                      ? 'text-red-600'
                      : normalizedStatus === 'Failed Delivery'
                      ? 'text-orange-700'
                      : 'text-[#0D9488]'
                  }`}
                >
                  {normalizedStatus}
                </p>
              </div>
            </div>

            {normalizedStatus === 'Pending' && (
              <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                Awaiting Seller Acceptance — your order will advance to Order Confirmed once the
                seller accepts it.
              </div>
            )}

            {deliveryOtpInfo && normalizedStatus !== 'Delivered' && normalizedStatus !== 'Cancel Order' && (
              <div className="px-4 py-3 rounded-xl bg-[#F0FDFA] border border-teal-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#0F766E]">
                  <p className="font-bold">Delivery Verification OTP</p>
                  <p>
                    Share this 6-digit code with {deliveryOtpInfo.partnerName}
                    {deliveryOtpInfo.partnerCode ? ` (${deliveryOtpInfo.partnerCode})` : ''} only
                    upon receiving your parcel.
                  </p>
                </div>
                <span className="font-mono text-xl font-bold tracking-widest bg-white border border-teal-300 text-[#0B1F3A] px-3 py-1.5 rounded-lg">
                  {deliveryOtpInfo.otp}
                </span>
              </div>
            )}

            {normalizedStatus === 'Failed Delivery' && (
              <div className="px-3.5 py-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs font-medium text-orange-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Delivery attempt failed. Our delivery team and courier partner are coordinating the
                next delivery attempt.
              </div>
            )}

            {normalizedStatus !== 'Cancel Order' ? (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {FULFILLMENT_STEPS.map((step, i) => {
                  const done = i <= currentStepIdx;
                  return (
                    <div key={step} className="flex flex-col items-center text-center gap-1.5">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                          done ? 'bg-[#0D9488] text-white' : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {done ? <Check className="w-4 h-4" /> : i + 1}
                      </div>
                      <span
                        className={`text-[10px] sm:text-[11px] font-medium leading-tight ${
                          done ? 'text-[#0B1F3A]' : 'text-slate-400'
                        }`}
                      >
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                This order has been cancelled{record.cancelledBy ? ` by ${record.cancelledBy}` : ''}.
                {record.cancelReason ? ` Reason: ${record.cancelReason}` : ''}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
              <div className="flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#0D9488] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Courier Company</p>
                  <p className="font-medium text-[#0B1F3A]">
                    {record.deliveryPartner || 'Not assigned yet'}
                  </p>
                  <p className="font-mono text-xs text-slate-500 mt-0.5">
                    Tracking ID: {record.carrierTrackingCode || 'Pending assignment'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#0D9488] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Destination & Payment</p>
                  <p className="font-medium text-[#0B1F3A]">
                    {record.city}, {record.state}
                  </p>
                  <p className="text-xs text-slate-500 capitalize">
                    {record.paymentMethod} · {record.paymentStatus.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
            </div>

            {statusHistory.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-600 mb-2.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                  Order Status History
                </p>
                <div className="space-y-2 border-l-2 border-slate-200 pl-3.5">
                  {[...statusHistory].reverse().map((step, i) => (
                    <div key={`${step.status}-${i}`} className="text-xs">
                      <span className="font-semibold text-[#0B1F3A]">{step.status}</span>
                      <span className="text-slate-400 ml-2">{formatTimestamp(step.at)}</span>
                      {step.note && <p className="text-slate-600 mt-0.5">{step.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Items Summary */}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-600 mb-2">
                Items ({record.itemCount}) · Placed {formatTimestamp(record.createdAt)}
              </p>
              {lookup && phoneVerified ? (
                <div className="divide-y divide-slate-100">
                  {lookup.items.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="py-2.5 flex items-center gap-3">
                      <div className="w-12 h-12 rounded-md overflow-hidden bg-slate-100 shrink-0">
                        <ProductImage
                          src={item.image}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#0B1F3A] truncate">{item.title}</p>
                        <p className="text-xs text-slate-500">
                          Qty {item.quantity} · {item.sellerName}
                        </p>
                        <span
                          className={`text-[11px] font-semibold ${
                            item.returnable !== false ? 'text-[#0F766E]' : 'text-amber-700'
                          }`}
                        >
                          {item.returnable !== false
                            ? 'Returnable (within 24h of delivery)'
                            : 'No Return Available'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums">
                        {formatMoney(item.price * item.quantity, settings.currencySymbol)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="space-y-1 text-sm text-[#0B1F3A]">
                  {record.itemsSummary.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              )}
              <p className="font-mono text-sm font-bold text-[#0B1F3A] mt-3 tabular-nums">
                Order Total: {formatMoney(record.total, settings.currencySymbol)}
              </p>
            </div>
          </div>

          {/* Return & Refund Status Card */}
          {returnStatus && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0B1F3A]">
                  Return & Refund Status
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize bg-[#F0FDFA] text-[#0F766E] border border-teal-200">
                  {returnStatus.status}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                <strong>Item:</strong> {returnStatus.productTitle || 'Order Item'} ·{' '}
                <strong>Reason:</strong> {returnStatus.reason}
              </p>
              <p className="text-xs text-slate-600 capitalize">
                <strong>Refund Status:</strong> {returnStatus.refundStatus}
                {returnStatus.refundAmount
                  ? ` · ${formatMoney(returnStatus.refundAmount, settings.currencySymbol)}`
                  : ''}
              </p>
              {returnStatus.adminNote && (
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <strong>Admin Note:</strong> {returnStatus.adminNote}
                </p>
              )}
            </div>
          )}

          {/* Verify Phone Last 4 for Full Guest Order Details & Returns */}
          {lookup && !phoneVerified ? (
            <form
              onSubmit={handleVerifyPhone}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                Verify Last 4 Digits of Order Phone Number
              </div>
              <p className="text-xs text-slate-500">
                Enter the last 4 digits of the phone number used during guest checkout to view item returnability and submit a return request.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={phoneLast4Input}
                  onChange={(e) => setPhoneLast4Input(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 3210"
                  className="w-32 px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tracking-widest"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  Verify
                </button>
              </div>
              {phoneErr && <p className="text-xs text-red-600">{phoneErr}</p>}
            </form>
          ) : (
            /* Strict 24-Hour Return Request Form */
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-[#0D9488]" />
                  <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                    Request Return (24-Hour Policy)
                  </h2>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                    normalizedStatus !== 'Delivered'
                      ? 'bg-slate-100 text-slate-600'
                      : returnWindow.eligible
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {normalizedStatus !== 'Delivered'
                    ? 'Available after delivery'
                    : returnWindow.remainingLabel}
                </span>
              </div>

              <p className="text-xs text-slate-600">
                Returns are accepted <strong>only within 24 hours of delivery</strong> for{' '}
                <strong>Damaged product delivered</strong> or <strong>Wrong product delivered</strong>.
                All requests are manually reviewed by admin.
              </p>

              {normalizedStatus === 'Delivered' && returnWindow.eligible && (!lookup || returnableItems.length > 0) ? (
                <form onSubmit={handleReturnSubmit} className="space-y-3.5">
                  {lookup && returnableItems.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Select Returnable Product
                      </label>
                      <select
                        value={selectedProductId}
                        onChange={(e) => setSelectedProductId(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                      >
                        {returnableItems.map((it) => (
                          <option key={it.productId} value={it.productId}>
                            {it.title} (Qty {it.quantity})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reason for Return *
                    </label>
                    <select
                      value={returnReason}
                      onChange={(e) =>
                        setReturnReason(e.target.value as (typeof ALLOWED_RETURN_REASONS)[number])
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                    >
                      {ALLOWED_RETURN_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Describe the Issue
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={returnNote}
                      onChange={(e) => setReturnNote(e.target.value)}
                      placeholder="Describe the damage or mismatch..."
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Evidence Photos ({evidencePhotos.length}/{LIMITS.maxEvidencePhotos})
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-semibold text-[#0F766E] cursor-pointer hover:bg-teal-100/60">
                        <ImagePlus className="w-3.5 h-3.5" />
                        Upload Photos
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={handleEvidenceUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {evidencePhotos.length > 0 && (
                      <div className="flex gap-2">
                        {evidencePhotos.map((src, i) => (
                          <div
                            key={`${src.slice(0, 20)}-${i}`}
                            className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200"
                          >
                            <img src={src} alt={`Evidence ${i + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() =>
                                setEvidencePhotos((prev) => prev.filter((_, idx) => idx !== i))
                              }
                              className="absolute top-1 right-1 w-5 h-5 rounded bg-[#0B1F3A]/80 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={returnSubmitting}
                    className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {returnSubmitting ? 'Submitting...' : 'Submit Return Request'}
                  </button>
                </form>
              ) : (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                  {normalizedStatus !== 'Delivered'
                    ? 'Once your order is marked Delivered, the 24-hour return window begins automatically.'
                    : lookup && returnableItems.length === 0
                    ? 'No return available: all products in this order are marked non-returnable.'
                    : 'The 24-hour return window for this order has expired.'}
                </div>
              )}

              {returnErr && <p className="text-xs font-medium text-red-600">{returnErr}</p>}
              {returnMsg && <p className="text-xs font-medium text-[#0F766E]">{returnMsg}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
