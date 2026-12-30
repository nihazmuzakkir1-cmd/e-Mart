import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  FileText,
  History,
  PauseCircle,
  QrCode,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AdminActivityLog,
  formatMoney,
  formatTimestamp,
  isSafeImageUrl,
  PaymentRecord,
  PaymentRecordStatus,
  SellerDocument,
  SellerPaymentSettings,
  SellerProfile,
  SellerStatus,
} from '../types/marketplace';
import {
  fetchSellerDocument,
  reviewPaymentAdmin,
  updateSellerStatusAdmin,
} from '../lib/storefront';

export function AdminPaymentsTab({
  payments,
  currency,
  onReload,
  notify,
}: {
  payments: PaymentRecord[];
  currency: string;
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | PaymentRecordStatus>('all');
  const filtered =
    filter === 'all' ? payments : payments.filter((p) => p.status === filter);
  const awaitingCount = payments.filter((p) => p.status === 'awaiting_verification').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['awaiting_verification', `Awaiting Verification (${awaitingCount})`],
              ['pending_cod', 'Pending COD'],
              ['verified', 'Verified'],
              ['rejected', 'Rejected'],
              ['refunded', 'Refunded'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filter === val
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-white border border-slate-200 text-[#0B1F3A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <CreditCard className="w-3.5 h-3.5 text-[#0D9488]" />
          Payments are never auto-marked successful without explicit review.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No payment records match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((pmt) => (
            <PaymentReviewRow
              key={pmt.paymentId}
              payment={pmt}
              currency={currency}
              onDecision={async (decision, note) => {
                await reviewPaymentAdmin(pmt, decision, note);
                await onReload();
                notify(`Payment for ${pmt.trackingNumber} marked ${decision}.`);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PaymentReviewRow({
  payment,
  currency,
  onDecision,
}: {
  payment: PaymentRecord;
  currency: string;
  onDecision: (decision: PaymentRecordStatus, note: string) => Promise<void>;
}) {
  const [note, setNote] = useState(payment.reviewNote || '');
  const [saving, setSaving] = useState(false);

  const badgeClass =
    payment.status === 'verified'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : payment.status === 'rejected'
      ? 'bg-red-50 text-red-700 border-red-200'
      : payment.status === 'awaiting_verification'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-slate-50 text-slate-700 border-slate-200';

  const act = async (decision: PaymentRecordStatus) => {
    setSaving(true);
    try {
      await onDecision(decision, note);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-[#0B1F3A]">
              {payment.trackingNumber}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-[#0B1F3A]">
              {payment.method}
            </span>
            <span
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold capitalize ${badgeClass}`}
            >
              {payment.status.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {payment.upiRef ? (
              <>
                UTR / Ref: <span className="font-mono font-semibold text-[#0B1F3A]">{payment.upiRef}</span>
              </>
            ) : (
              'No UTR reference provided'
            )}
            {' · '}
            {formatTimestamp(payment.createdAt)}
          </p>
          {payment.reviewedBy && (
            <p className="text-[11px] text-slate-500">
              Reviewed by {payment.reviewedBy}
              {payment.reviewNote ? ` · "${payment.reviewNote}"` : ''}
            </p>
          )}
        </div>
        <p className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums">
          {formatMoney(payment.amount, currency)}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional verification note (e.g. bank statement ref or rejection reason)"
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
        />
        <div className="flex flex-wrap gap-1.5">
          {payment.status !== 'verified' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => act('verified')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve Payment
            </button>
          )}
          {payment.status !== 'rejected' && payment.status !== 'refunded' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => act('rejected')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              Reject
            </button>
          )}
          {payment.status === 'verified' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => act('refunded')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Mark Refunded
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminSellersReviewTab({
  sellers,
  sellerPayments,
  customers,
  currency,
  onReload,
  notify,
}: {
  sellers: SellerProfile[];
  sellerPayments: SellerPaymentSettings[];
  customers: { name: string; phone: string; email: string; city: string; orders: number; spend: number }[];
  currency: string;
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [docsByUid, setDocsByUid] = useState<Record<string, SellerDocument | null>>({});
  const [loadingDocUid, setLoadingDocUid] = useState<string | null>(null);
  const [reasonByUid, setReasonByUid] = useState<Record<string, string>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const paymentMap = new Map(sellerPayments.map((sp) => [sp.uid, sp]));

  const toggleInspect = async (uid: string) => {
    if (expandedUid === uid) {
      setExpandedUid(null);
      return;
    }
    setExpandedUid(uid);
    if (!(uid in docsByUid)) {
      setLoadingDocUid(uid);
      try {
        const docData = await fetchSellerDocument(uid);
        setDocsByUid((prev) => ({ ...prev, [uid]: docData }));
      } catch {
        setDocsByUid((prev) => ({ ...prev, [uid]: null }));
      } finally {
        setLoadingDocUid(null);
      }
    }
  };

  const changeStatus = async (seller: SellerProfile, status: SellerStatus) => {
    const reason = (reasonByUid[seller.uid] || '').trim();
    if (status === 'rejected' && !reason) {
      notify('Please enter a rejection reason before rejecting this application.');
      return;
    }
    setBusyUid(seller.uid);
    try {
      const code = await updateSellerStatusAdmin(seller, status, {
        rejectionReason: status === 'rejected' || status === 'suspended' ? reason : '',
      });
      await onReload();
      notify(
        status === 'approved'
          ? `Approved ${seller.storeName} · Seller ID ${code || seller.sellerCode || ''}`
          : `Updated ${seller.storeName} to ${status} and notified seller.`
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">
            Seller Applications, Documents & Payment Review
          </h3>
          <span className="text-[11px] text-slate-500">
            Bank details and verification documents are restricted to Admin & Owner.
          </span>
        </div>

        {sellers.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-xs">
            No seller applications yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sellers.map((s) => {
              const isOpen = expandedUid === s.uid;
              const docData = docsByUid[s.uid];
              const paySettings = paymentMap.get(s.uid);
              const badgeColor =
                s.status === 'approved'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : s.status === 'rejected'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : s.status === 'suspended'
                  ? 'bg-orange-50 text-orange-800 border-orange-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200';

              return (
                <div key={s.uid} className="p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {s.storeLogoUrl && isSafeImageUrl(s.storeLogoUrl) ? (
                        <img
                          src={s.storeLogoUrl}
                          alt={s.storeName}
                          className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-[#0B1F3A] text-white font-display font-bold flex items-center justify-center shrink-0">
                          {s.storeName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display font-semibold text-[#0B1F3A] truncate">
                            {s.storeName}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold capitalize ${badgeColor}`}
                          >
                            {s.status}
                          </span>
                          {s.sellerCode && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-semibold text-[#0B1F3A]">
                              {s.sellerCode}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 truncate">
                          {s.ownerName} · {s.email} · {s.phone} · {s.businessCategory}
                        </p>
                        {(s.district || s.state || s.pinCode) && (
                          <p className="text-[11px] text-slate-500">
                            {[s.address, s.district, s.state, s.pinCode].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleInspect(s.uid)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1F3A] cursor-pointer shrink-0 self-start md:self-center"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isOpen ? 'Hide Details' : 'Inspect Documents & UPI'}
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {s.rejectionReason && (
                    <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      Previous reason: {s.rejectionReason}
                    </div>
                  )}

                  {isOpen && (
                    <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-4">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#0D9488]" />
                            Bank & Verification Documents
                          </p>
                          {loadingDocUid === s.uid ? (
                            <p className="text-xs text-slate-500">Loading private documents...</p>
                          ) : docData ? (
                            <div className="space-y-2 text-xs text-slate-700">
                              <p>
                                <span className="text-slate-500">Account Holder:</span>{' '}
                                <strong>{docData.bankAccountHolder}</strong>
                              </p>
                              <p className="font-mono">
                                <span className="text-slate-500 font-sans">Account No:</span>{' '}
                                {docData.bankAccountNumber}
                              </p>
                              <p className="font-mono">
                                <span className="text-slate-500 font-sans">IFSC:</span>{' '}
                                {docData.ifscCode}
                              </p>
                              {(docData.gstNumber || docData.panNumber) && (
                                <p className="font-mono">
                                  {docData.gstNumber ? `GST: ${docData.gstNumber}` : ''}
                                  {docData.gstNumber && docData.panNumber ? ' · ' : ''}
                                  {docData.panNumber ? `PAN: ${docData.panNumber}` : ''}
                                </p>
                              )}
                              <div className="grid grid-cols-2 gap-3 pt-2">
                                <div>
                                  <p className="text-[11px] text-slate-500 mb-1">
                                    Business Doc {docData.businessDocName ? `(${docData.businessDocName})` : ''}
                                  </p>
                                  {docData.businessDocUrl && isSafeImageUrl(docData.businessDocUrl) ? (
                                    <img
                                      src={docData.businessDocUrl}
                                      alt="Business verification document"
                                      className="w-full h-28 object-cover rounded-lg border border-slate-200"
                                    />
                                  ) : (
                                    <div className="h-20 rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                                      Not uploaded
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[11px] text-slate-500 mb-1">
                                    ID Proof {docData.idProofName ? `(${docData.idProofName})` : ''}
                                  </p>
                                  {docData.idProofUrl && isSafeImageUrl(docData.idProofUrl) ? (
                                    <img
                                      src={docData.idProofUrl}
                                      alt="Seller ID proof"
                                      className="w-full h-28 object-cover rounded-lg border border-slate-200"
                                    />
                                  ) : (
                                    <div className="h-20 rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                                      Not uploaded
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">
                              No separate bank or verification document record found.
                            </p>
                          )}
                        </div>

                        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                            <QrCode className="w-4 h-4 text-[#0D9488]" />
                            Seller UPI & QR Settings
                          </p>
                          {paySettings ? (
                            <div className="flex flex-col sm:flex-row gap-4 items-start">
                              <div className="space-y-1 text-xs text-slate-700 flex-1">
                                <p>
                                  <span className="text-slate-500">Display Name:</span>{' '}
                                  <strong>{paySettings.displayName}</strong>
                                </p>
                                <p className="font-mono">
                                  <span className="text-slate-500 font-sans">UPI ID:</span>{' '}
                                  {paySettings.upiId || 'Not set'}
                                </p>
                                {paySettings.instructions && (
                                  <p className="text-slate-500">{paySettings.instructions}</p>
                                )}
                              </div>
                              <div className="w-28 h-28 bg-white border border-slate-200 rounded-lg p-1.5 flex items-center justify-center shrink-0">
                                {paySettings.qrCodeUrl && isSafeImageUrl(paySettings.qrCodeUrl) ? (
                                  <img
                                    src={paySettings.qrCodeUrl}
                                    alt="Seller UPI QR code"
                                    className="w-full h-full object-contain"
                                  />
                                ) : paySettings.upiId ? (
                                  <QRCodeSVG
                                    value={`upi://pay?pa=${encodeURIComponent(
                                      paySettings.upiId
                                    )}&pn=${encodeURIComponent(paySettings.displayName)}&cu=INR`}
                                    size={96}
                                  />
                                ) : (
                                  <QrCode className="w-8 h-8 text-slate-300" />
                                )}
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">
                              Seller has not configured UPI settings yet.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200">
                        <input
                          type="text"
                          value={reasonByUid[s.uid] ?? s.rejectionReason ?? ''}
                          onChange={(e) =>
                            setReasonByUid((prev) => ({ ...prev, [s.uid]: e.target.value }))
                          }
                          placeholder="Rejection or suspension reason (sent to seller notification)"
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {s.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={busyUid === s.uid}
                              onClick={() => changeStatus(s, 'approved')}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {s.status === 'suspended' ? 'Reactivate Seller' : 'Approve & Generate ID'}
                            </button>
                          )}
                          {s.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={busyUid === s.uid}
                              onClick={() => changeStatus(s, 'rejected')}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          )}
                          {s.status === 'approved' && (
                            <button
                              type="button"
                              disabled={busyUid === s.uid}
                              onClick={() => changeStatus(s, 'suspended')}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-orange-200 bg-white text-orange-700 hover:bg-orange-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              Suspend
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">
            Customer Directory ({customers.length})
          </h3>
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Customer</th>
              <th className="py-2.5 px-4 font-semibold">City</th>
              <th className="py-2.5 px-4 font-semibold text-right">Orders</th>
              <th className="py-2.5 px-4 font-semibold text-right">Total Spend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {customers.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                  Customers appear automatically once guest orders are placed.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.phone + c.name}>
                  <td className="py-2.5 px-4">
                    <p className="font-semibold text-[#0B1F3A]">{c.name}</p>
                    <p className="text-xs text-slate-500 font-mono">{c.phone}</p>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{c.city}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{c.orders}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {formatMoney(c.spend, currency)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminActivityLogsTab({ logs }: { logs: AdminActivityLog[] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-[#0B1F3A] flex items-center gap-2">
          <History className="w-4 h-4 text-[#0D9488]" />
          Immutable Admin Activity Logs
        </h3>
        <span className="text-[11px] text-slate-500">Latest 100 audited actions</span>
      </div>
      <table className="w-full text-sm text-left min-w-[720px]">
        <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
          <tr>
            <th className="py-2.5 px-4 font-semibold">Timestamp</th>
            <th className="py-2.5 px-4 font-semibold">Actor</th>
            <th className="py-2.5 px-4 font-semibold">Action</th>
            <th className="py-2.5 px-4 font-semibold">Target</th>
            <th className="py-2.5 px-4 font-semibold">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-xs">
          {logs.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-10 text-center text-slate-500">
                No admin activity logged yet.
              </td>
            </tr>
          ) : (
            logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                  {formatTimestamp(log.createdAt)}
                </td>
                <td className="py-2.5 px-4 text-[#0B1F3A]">{log.actorEmail}</td>
                <td className="py-2.5 px-4 font-mono font-semibold text-[#0F766E] whitespace-nowrap">
                  {log.action}
                </td>
                <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                  {log.targetId}
                </td>
                <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
