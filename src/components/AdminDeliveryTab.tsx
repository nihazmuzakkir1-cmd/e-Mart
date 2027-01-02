import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Download,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  buildGoogleMapsNavUrl,
  DeliveryAppRelease,
  DeliveryAssignment,
  DeliveryPartnerDocuments,
  DeliveryPartnerProfile,
  DeliveryPayoutRecord,
  formatMoney,
  formatTimestamp,
  isActiveOrder,
  isSafeImageUrl,
  Order,
} from '../types/marketplace';
import {
  approveDeliveryPartnerAdmin,
  assignOrderToPartnerAdmin,
  fetchAllAssignmentsAdmin,
  fetchAllDeliveryDocsAdmin,
  fetchAllDeliveryPartnersAdmin,
  fetchAllDeliveryPayoutsAdmin,
  fetchDeliveryAppRelease,
  reassignDeliveryAssignmentAdmin,
  recordDeliveryPayoutAdmin,
  rejectDeliveryPartnerAdmin,
  saveDeliveryAppReleaseAdmin,
  suspendDeliveryPartnerAdmin,
  syncPartnerDeliveryEarningsAdmin,
  updatePartnerCommissionAdmin,
} from '../lib/deliveryService';

interface AdminDeliveryTabProps {
  orders: Order[];
  currency: string;
  adminEmail: string;
  notify: (msg: string) => void;
}

type SubTab = 'partners' | 'assign' | 'payouts' | 'apk';

export function AdminDeliveryTab({
  orders,
  currency,
  adminEmail,
  notify,
}: AdminDeliveryTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('partners');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [docsMap, setDocsMap] = useState<Record<string, DeliveryPartnerDocuments>>({});
  const [assignments, setAssignments] = useState<DeliveryAssignment[]>([]);
  const [payouts, setPayouts] = useState<DeliveryPayoutRecord[]>([]);

  const [commDrafts, setCommDrafts] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [assignSelects, setAssignSelects] = useState<Record<string, string>>({});
  const [payoutDrafts, setPayoutDrafts] = useState<Record<string, { amount: string; ref: string }>>({});

  // APK Release form
  const [relVersion, setRelVersion] = useState('1.0.0');
  const [relUrl, setRelUrl] = useState('');
  const [relSize, setRelSize] = useState('');
  const [relSha, setRelSha] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relStatus, setRelStatus] = useState<DeliveryAppRelease['buildStatus']>('not_built');
  const [relPublished, setRelPublished] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [p, d, a, pay, rel] = await Promise.all([
        fetchAllDeliveryPartnersAdmin(),
        fetchAllDeliveryDocsAdmin().catch(() => ({})),
        fetchAllAssignmentsAdmin(),
        fetchAllDeliveryPayoutsAdmin(),
        fetchDeliveryAppRelease(),
      ]);
      setPartners(p);
      setDocsMap(d);
      setAssignments(a);
      setPayouts(pay);
      if (rel) {
        setRelVersion(rel.version || '1.0.0');
        setRelUrl(rel.apkUrl || '');
        setRelSize(rel.fileSizeLabel || '');
        setRelSha(rel.sha256 || '');
        setRelNotes(rel.releaseNotes || '');
        setRelStatus(rel.buildStatus || 'not_built');
        setRelPublished(Boolean(rel.isReleased));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const approvedPartners = useMemo(
    () => partners.filter((p) => p.status === 'approved'),
    [partners]
  );

  const assignableOrders = useMemo(
    () => orders.filter((o) => isActiveOrder(o.status)),
    [orders]
  );

  const assignmentByOrder = useMemo(() => {
    const map = new Map<string, DeliveryAssignment>();
    for (const a of assignments) {
      if (!map.has(a.orderId)) map.set(a.orderId, a);
    }
    return map;
  }, [assignments]);

  const pendingCount = partners.filter((p) => p.status === 'pending').length;

  const pickBestAutoPartner = (): DeliveryPartnerProfile | null => {
    if (approvedPartners.length === 0) return null;
    const onlinePool = approvedPartners.filter((p) => p.isOnline);
    const pool = onlinePool.length > 0 ? onlinePool : approvedPartners;
    const activeLoad = new Map<string, number>();
    assignments
      .filter((a) => !['Delivered', 'Returned', 'Rejected'].includes(a.status))
      .forEach((a) => activeLoad.set(a.partnerId, (activeLoad.get(a.partnerId) || 0) + 1));
    return [...pool].sort((a, b) => (activeLoad.get(a.uid) || 0) - (activeLoad.get(b.uid) || 0))[0];
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1F3A] flex items-center gap-2">
            <Bike className="w-5 h-5 text-[#0D9488]" />
            Delivery Management
          </h2>
          <p className="text-xs text-slate-500">
            Approve delivery partners, generate unique Delivery Boy IDs, assign or auto-assign
            orders, track active locations, manage commissions, and publish the official APK.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0B1F3A] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'partners' as SubTab, label: `Partners (${partners.length}${pendingCount > 0 ? `, ${pendingCount} pending` : ''})` },
          { id: 'assign' as SubTab, label: `Assign Orders (${assignableOrders.length})` },
          { id: 'payouts' as SubTab, label: 'Payouts & Reports' },
          { id: 'apk' as SubTab, label: 'Android APK Release' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === t.id
                ? 'bg-[#0B1F3A] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Loading delivery records...
        </div>
      ) : null}

      {/* 1. PARTNERS */}
      {!loading && subTab === 'partners' && (
        <div className="space-y-3">
          {partners.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No delivery partner registrations yet. Applicants can register from the footer link
              (&ldquo;Become a Delivery Partner&rdquo;).
            </div>
          ) : (
            partners.map((p) => {
              const docs = docsMap[p.uid];
              const commVal = commDrafts[p.uid] ?? String(p.commissionPerDelivery ?? 40);
              return (
                <div
                  key={p.uid}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {p.photoUrl && isSafeImageUrl(p.photoUrl) ? (
                        <img
                          src={p.photoUrl}
                          alt={p.fullName}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] text-white font-display font-bold flex items-center justify-center">
                          {p.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="text-xs space-y-0.5">
                        <p className="font-display text-sm font-bold text-[#0B1F3A]">
                          {p.fullName}{' '}
                          {p.partnerCode && (
                            <span className="font-mono text-[11px] bg-[#F0FDFA] text-[#0F766E] border border-teal-200 px-2 py-0.5 rounded ml-1">
                              {p.partnerCode}
                            </span>
                          )}
                        </p>
                        <p className="text-slate-600">
                          {p.phone} · {p.email}
                        </p>
                        <p className="text-slate-500">
                          {p.vehicleType}
                          {p.vehicleNumber ? ` (${p.vehicleNumber})` : ''} · {p.address}
                        </p>
                        {docs && (
                          <p className="text-[11px] text-slate-500">
                            {docs.idProofType}: <span className="font-mono">{docs.idProofNumber}</span>
                            {docs.licenseNumber ? ` · DL: ${docs.licenseNumber}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border uppercase ${
                          p.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : p.status === 'pending'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {p.status}
                      </span>
                      {p.status === 'approved' && (
                        <span className="text-[11px] text-slate-500">
                          {p.isOnline ? 'Online' : 'Offline'} ·{' '}
                          {p.sharingLocation && p.currentLat && p.currentLng ? (
                            <a
                              href={buildGoogleMapsNavUrl('', p.currentLat, p.currentLng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[#0D9488] font-semibold underline"
                            >
                              <MapPin className="w-3 h-3" />
                              Live GPS
                            </a>
                          ) : (
                            'GPS off'
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {docs && (docs.idProofUrl || docs.licenseDocUrl) && (
                    <div className="flex flex-wrap gap-3 text-[11px]">
                      {docs.idProofUrl && isSafeImageUrl(docs.idProofUrl) && (
                        <a
                          href={docs.idProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0D9488] font-semibold underline"
                        >
                          View ID Proof
                        </a>
                      )}
                      {docs.licenseDocUrl && isSafeImageUrl(docs.licenseDocUrl) && (
                        <a
                          href={docs.licenseDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0D9488] font-semibold underline"
                        >
                          View Driving License
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500">Fee ({currency}):</span>
                      <input
                        type="number"
                        min={0}
                        value={commVal}
                        onChange={(e) => setCommDrafts((d) => ({ ...d, [p.uid]: e.target.value }))}
                        className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
                      />
                      {p.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await updatePartnerCommissionAdmin(p.uid, Number(commVal) || 0);
                              notify(`Updated commission for ${p.fullName}.`);
                              await loadAll();
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B1F3A] text-xs font-semibold cursor-pointer"
                        >
                          Save Fee
                        </button>
                      )}
                    </div>

                    <input
                      value={rejectReasons[p.uid] || ''}
                      onChange={(e) =>
                        setRejectReasons((r) => ({ ...r, [p.uid]: e.target.value }))
                      }
                      placeholder="Reason (if rejecting / suspending)"
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />

                    {p.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const code = await approveDeliveryPartnerAdmin(
                              p,
                              Number(commVal) || 40
                            );
                            notify(`Approved ${p.fullName} — Delivery Boy ID: ${code}`);
                            await loadAll();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve & Gen ID
                      </button>
                    )}

                    {p.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await rejectDeliveryPartnerAdmin(
                              p,
                              rejectReasons[p.uid] || 'Documents could not be verified.'
                            );
                            notify(`Rejected ${p.fullName}.`);
                            await loadAll();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}

                    {p.status === 'approved' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await suspendDeliveryPartnerAdmin(
                              p,
                              rejectReasons[p.uid] || 'Suspended by Admin.'
                            );
                            notify(`Suspended ${p.fullName}.`);
                            await loadAll();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Suspend
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 2. ASSIGN ORDERS */}
      {!loading && subTab === 'assign' && (
        <div className="space-y-3">
          {approvedPartners.length === 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Approve at least one Delivery Partner first before assigning orders.
            </div>
          )}

          {assignableOrders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No active orders waiting for delivery assignment.
            </div>
          ) : (
            assignableOrders.map((order) => {
              const asg = assignmentByOrder.get(order.orderId);
              const selectedUid = assignSelects[order.orderId] || asg?.partnerId || '';
              return (
                <div
                  key={order.orderId}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-xs space-y-0.5">
                      <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                        {order.trackingNumber}{' '}
                        <span className="text-[11px] font-sans font-semibold text-slate-500">
                          · {order.status}
                        </span>
                      </p>
                      <p className="text-slate-700">
                        {order.customerName} · {order.customerPhone} · {order.city}, {order.state}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.paymentMethod} · {formatMoney(order.total, currency)}
                      </p>
                    </div>

                    {asg && (
                      <div className="text-right text-xs space-y-0.5">
                        <span className="inline-block font-bold px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#0F766E] border border-teal-200">
                          {asg.status} · {asg.partnerCode}
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Partner: {asg.partnerName} · OTP:{' '}
                          <strong className="font-mono">{asg.deliveryOtp}</strong>
                          {asg.otpVerified ? ' (Verified)' : ''}
                        </p>
                        {asg.lastLat && asg.lastLng && (
                          <a
                            href={buildGoogleMapsNavUrl('', asg.lastLat, asg.lastLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] underline"
                          >
                            <Navigation className="w-3 h-3" />
                            Track Live Location
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {asg?.deliveryProofUrl && isSafeImageUrl(asg.deliveryProofUrl) && (
                    <a
                      href={asg.deliveryProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[11px] font-semibold text-[#0D9488] underline"
                    >
                      View Uploaded Delivery Proof
                    </a>
                  )}
                  {asg?.codCollected && (
                    <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 inline-block">
                      COD Collected: {formatMoney(asg.codCollectedAmount ?? asg.orderTotal, currency)}
                    </p>
                  )}
                  {(asg?.failureReason || asg?.returnReason || asg?.rejectionReason) && (
                    <p className="text-[11px] font-medium text-orange-800 bg-orange-50 border border-orange-200 rounded-lg px-2.5 py-1.5">
                      {asg.status === 'Returned'
                        ? `Return Reason: ${asg.returnReason || asg.failureReason}`
                        : asg.status === 'Rejected'
                        ? `Rejection Reason: ${asg.rejectionReason}`
                        : `Failure Reason: ${asg.failureReason}`}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <select
                      value={selectedUid}
                      onChange={(e) =>
                        setAssignSelects((s) => ({ ...s, [order.orderId]: e.target.value }))
                      }
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Select approved Delivery Partner...</option>
                      {approvedPartners.map((p) => (
                        <option key={p.uid} value={p.uid}>
                          {p.partnerCode} — {p.fullName} ({p.isOnline ? 'Online' : 'Offline'})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busy || !selectedUid}
                      onClick={async () => {
                        const target = approvedPartners.find((p) => p.uid === selectedUid);
                        if (!target) return;
                        setBusy(true);
                        try {
                          if (asg) {
                            await reassignDeliveryAssignmentAdmin(asg, target, adminEmail);
                            notify(`Reassigned ${order.trackingNumber} to ${target.fullName}.`);
                          } else {
                            await assignOrderToPartnerAdmin(order, target, adminEmail);
                            notify(`Assigned ${order.trackingNumber} to ${target.fullName} with OTP.`);
                          }
                          await loadAll();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {asg ? 'Reassign' : 'Assign Partner'}
                    </button>

                    <button
                      type="button"
                      disabled={busy || approvedPartners.length === 0}
                      onClick={async () => {
                        const best = pickBestAutoPartner();
                        if (!best) return;
                        setBusy(true);
                        try {
                          if (asg) {
                            await reassignDeliveryAssignmentAdmin(asg, best, adminEmail);
                            notify(`Auto-reassigned to ${best.fullName} (${best.partnerCode}).`);
                          } else {
                            await assignOrderToPartnerAdmin(order, best, adminEmail);
                            notify(`Auto-assigned to ${best.fullName} (${best.partnerCode}).`);
                          }
                          await loadAll();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#F0FDFA] border border-teal-200 text-[#0F766E] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Auto-Assign
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. PAYOUTS & REPORTS */}
      {!loading && subTab === 'payouts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Assignments', val: String(assignments.length) },
              {
                label: 'Delivered',
                val: String(assignments.filter((a) => a.status === 'Delivered').length),
              },
              {
                label: 'Failed / Returned',
                val: String(
                  assignments.filter((a) => a.status === 'Failed' || a.status === 'Returned').length
                ),
              },
              {
                label: 'Total Paid Out',
                val: formatMoney(
                  payouts.reduce((s, p) => s + p.amount, 0),
                  currency
                ),
              },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="font-mono text-2xl font-bold text-[#0B1F3A] mt-0.5">{k.val}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            {approvedPartners.map((p) => {
              const deliveredCount = assignments.filter(
                (a) => a.partnerId === p.uid && a.status === 'Delivered'
              ).length;
              const earned = assignments
                .filter((a) => a.partnerId === p.uid && a.status === 'Delivered')
                .reduce((s, a) => s + (a.commissionAmount || 0), 0);
              const paid = payouts
                .filter((pay) => pay.partnerId === p.uid && pay.status === 'paid')
                .reduce((s, pay) => s + pay.amount, 0);
              const due = Math.max(0, earned - paid);
              const draft = payoutDrafts[p.uid] || { amount: String(due || ''), ref: '' };

              return (
                <div
                  key={p.uid}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-display font-bold text-sm text-[#0B1F3A]">
                        {p.fullName} ({p.partnerCode})
                      </p>
                      <p className="text-slate-500">
                        Delivered: {deliveredCount} · Earned: {formatMoney(earned, currency)} ·
                        Paid: {formatMoney(paid, currency)} · Due:{' '}
                        <strong className="text-[#0D9488]">{formatMoney(due, currency)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await syncPartnerDeliveryEarningsAdmin(p, assignments, payouts);
                          notify(`Synced earnings for ${p.fullName}.`);
                          await loadAll();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-[#0B1F3A] text-xs font-semibold cursor-pointer"
                    >
                      Sync Ledger
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="number"
                      min={1}
                      value={draft.amount}
                      onChange={(e) =>
                        setPayoutDrafts((d) => ({
                          ...d,
                          [p.uid]: { ...draft, amount: e.target.value },
                        }))
                      }
                      placeholder="Amount"
                      className="w-28 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                    <input
                      value={draft.ref}
                      onChange={(e) =>
                        setPayoutDrafts((d) => ({
                          ...d,
                          [p.uid]: { ...draft, ref: e.target.value },
                        }))
                      }
                      placeholder="UPI / Bank reference ID"
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || !Number(draft.amount) || !draft.ref.trim()}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await recordDeliveryPayoutAdmin({
                            partner: p,
                            amount: Number(draft.amount),
                            reference: draft.ref,
                            adminEmail,
                          });
                          setPayoutDrafts((d) => ({ ...d, [p.uid]: { amount: '', ref: '' } }));
                          notify(`Recorded payout of ${formatMoney(Number(draft.amount), currency)} to ${p.fullName}.`);
                          await loadAll();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0D9488] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Record Payout
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {payouts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="font-display text-sm font-bold text-[#0B1F3A]">Recent Payout Ledger</h3>
              {payouts.map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between text-xs border-t border-slate-100 pt-2"
                >
                  <div>
                    <p className="font-semibold text-[#0B1F3A]">
                      {pay.partnerName} ({pay.partnerCode}) · {pay.reference}
                    </p>
                    <p className="text-[11px] text-slate-500">{formatTimestamp(pay.createdAt)}</p>
                  </div>
                  <p className="font-mono font-bold text-emerald-700">
                    {formatMoney(pay.amount, currency)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. ANDROID APK RELEASE */}
      {!loading && subTab === 'apk' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                Official Android APK Release (com.emart.deliverypartner)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                The complete Android project lives in{' '}
                <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                  /android-delivery-partner
                </code>{' '}
                with a GitHub Actions workflow to compile the signed APK. No download link is shown
                to approved Delivery Boys until you upload the built APK and publish it below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Build Status</label>
              <select
                value={relStatus}
                onChange={(e) => setRelStatus(e.target.value as DeliveryAppRelease['buildStatus'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="not_built">Not Built Yet (Hide Download Link)</option>
                <option value="ready">APK Build Verified & Ready</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">App Version</label>
              <input
                value={relVersion}
                onChange={(e) => setRelVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Verified HTTPS APK Download URL
              </label>
              <input
                value={relUrl}
                onChange={(e) => setRelUrl(e.target.value)}
                placeholder="https://.../e-mart-delivery-partner-v1.0.0.apk"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">File Size</label>
              <input
                value={relSize}
                onChange={(e) => setRelSize(e.target.value)}
                placeholder="e.g. 14.2 MB"
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">SHA-256 Checksum</label>
              <input
                value={relSha}
                onChange={(e) => setRelSha(e.target.value)}
                placeholder="Optional integrity hash"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Release Notes</label>
              <textarea
                rows={2}
                value={relNotes}
                onChange={(e) => setRelNotes(e.target.value)}
                placeholder="What is included in this release..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
            <input
              type="checkbox"
              checked={relPublished}
              onChange={(e) => setRelPublished(e.target.checked)}
              disabled={relStatus !== 'ready' || !/^https:\/\//i.test(relUrl.trim())}
            />
            Publish official APK download link to all approved Delivery Boys
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await saveDeliveryAppReleaseAdmin(
                  {
                    version: relVersion,
                    apkUrl: relUrl,
                    fileSizeLabel: relSize,
                    sha256: relSha,
                    releaseNotes: relNotes,
                    buildStatus: relStatus,
                    isReleased: relPublished,
                  },
                  adminEmail
                );
                notify(
                  relPublished && relStatus === 'ready' && /^https:\/\//i.test(relUrl.trim())
                    ? 'Official APK download published to approved Delivery Boys.'
                    : 'Release saved (APK download link remains hidden until build is ready).'
                );
                await loadAll();
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Save Release Configuration
          </button>
        </div>
      )}
    </div>
  );
}
