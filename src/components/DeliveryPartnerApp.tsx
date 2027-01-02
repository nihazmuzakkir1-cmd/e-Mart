import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import {
  Bike,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  History,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wallet,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  BRAND_LOGO_PATH,
  buildGoogleMapsNavUrl,
  compressUploadFile,
  DeliveryAppRelease,
  DeliveryAssignment,
  DeliveryAssignmentStatus,
  DeliveryPartnerProfile,
  DeliveryPayoutRecord,
  DeliverySessionRecord,
  formatMoney,
  formatTimestamp,
  isSafeImageUrl,
} from '../types/marketplace';
import { auth } from '../lib/firebase';
import {
  calculatePartnerStats,
  fetchDeliveryAppRelease,
  fetchDeliveryPartnerProfile,
  fetchMyDeliveryAssignments,
  fetchMyDeliveryPayouts,
  fetchMyDeliverySessions,
  pushAssignmentLiveLocation,
  revokeAllDeliverySessions,
  revokeDeliverySession,
  sendDeliveryPasswordReset,
  signInWithPartnerId,
  updateDeliveryAssignmentStatus,
  updatePartnerAvailabilityAndLocation,
} from '../lib/deliveryService';

interface DeliveryPartnerAppProps {
  user: User | null;
  authLoading: boolean;
  currencySymbol?: string;
}

type AppTab = 'dashboard' | 'history' | 'earnings' | 'profile';

const BUCKETS: { id: DeliveryAssignmentStatus; label: string }[] = [
  { id: 'Assigned', label: 'New Assignments' },
  { id: 'Accepted', label: 'Accepted' },
  { id: 'Picked Up', label: 'Picked Up' },
  { id: 'Out for Delivery', label: 'Out for Delivery' },
  { id: 'Delivered', label: 'Delivered' },
  { id: 'Failed', label: 'Failed' },
  { id: 'Returned', label: 'Returned' },
];

export function DeliveryPartnerApp({
  user,
  authLoading,
  currencySymbol = '₹',
}: DeliveryPartnerAppProps) {
  const [partner, setPartner] = useState<DeliveryPartnerProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<AppTab>('dashboard');
  const [bucket, setBucket] = useState<DeliveryAssignmentStatus>('Assigned');

  const [assignments, setAssignments] = useState<DeliveryAssignment[]>([]);
  const [payouts, setPayouts] = useState<DeliveryPayoutRecord[]>([]);
  const [sessions, setSessions] = useState<DeliverySessionRecord[]>([]);
  const [release, setRelease] = useState<DeliveryAppRelease | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Login screen state
  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  // Action feedback
  const [toast, setToast] = useState('');
  const [actionError, setActionError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [codChecks, setCodChecks] = useState<Record<string, boolean>>({});
  const [proofPhotos, setProofPhotos] = useState<Record<string, string>>({});
  const [historyFilter, setHistoryFilter] = useState<'completed' | 'issues' | 'all'>('completed');
  const [sharingGps, setSharingGps] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const loadPartnerWorkspace = useCallback(async (uid: string) => {
    setChecking(true);
    setLoadError('');
    try {
      const prof = await fetchDeliveryPartnerProfile(uid);
      if (!prof || prof.status !== 'approved') {
        setPartner(null);
        setAssignments([]);
        setPayouts([]);
        setSessions([]);
        return;
      }
      setPartner(prof);
      setSharingGps(Boolean(prof.sharingLocation));
      const [asgs, pays, sess, rel] = await Promise.all([
        fetchMyDeliveryAssignments(uid),
        fetchMyDeliveryPayouts(uid),
        fetchMyDeliverySessions(uid),
        fetchDeliveryAppRelease(),
      ]);
      setAssignments(asgs);
      setPayouts(pays);
      setSessions(sess);
      setRelease(rel);
    } catch {
      setLoadError('Could not reach the e MART backend. Check your internet connection and retry.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPartner(null);
      setChecking(false);
      return;
    }
    void loadPartnerWorkspace(user.uid);
  }, [user, authLoading, loadPartnerWorkspace]);

  // Active GPS location watch while partner enables live location sharing
  useEffect(() => {
    if (!sharingGps || !partner || typeof navigator === 'undefined' || !navigator.geolocation) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const activeOut = assignments.find((a) => a.status === 'Out for Delivery');
        if (activeOut) {
          void pushAssignmentLiveLocation(activeOut.id, partner.uid, lat, lng);
        } else {
          void updatePartnerAvailabilityAndLocation(partner.uid, {
            sharingLocation: true,
            currentLat: lat,
            currentLng: lng,
          });
        }
      },
      () => {
        setSharingGps(false);
        notify('Location permission denied or unavailable on this device.');
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
    );
    watchIdRef.current = id;

    return () => {
      navigator.geolocation.clearWatch(id);
      watchIdRef.current = null;
    };
  }, [sharingGps, partner, assignments]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await signInWithPartnerId(partnerCodeInput, passwordInput);
      if (!res.ok || !res.user || !res.profile) {
        setLoginError(res.error || 'Login failed.');
        return;
      }
      setPasswordInput('');
      setCurrentSessionId(res.sessionId || null);
      setPartner(res.profile);
      await loadPartnerWorkspace(res.user.uid);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    setResetNotice('');
    try {
      const res = await sendDeliveryPasswordReset(partnerCodeInput);
      setResetNotice(res.message);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    setSharingGps(false);
    if (partner) {
      await updatePartnerAvailabilityAndLocation(partner.uid, { sharingLocation: false }).catch(() => {});
    }
    if (currentSessionId) {
      await revokeDeliverySession(currentSessionId);
    }
    setCurrentSessionId(null);
    setPartner(null);
    await signOut(auth);
  };

  const handleProofPick = async (assignmentId: string, file: File | null) => {
    if (!file) return;
    try {
      const data = await compressUploadFile(file, 720, 140000);
      setProofPhotos((p) => ({ ...p, [assignmentId]: data }));
      notify('Delivery proof attached.');
    } catch {
      notify('Please pick a valid photo file.');
    }
  };

  const handleTransition = async (
    assignment: DeliveryAssignment,
    nextStatus: DeliveryAssignmentStatus
  ) => {
    if (!partner) return;
    setBusyId(assignment.id);
    setActionError('');
    try {
      const res = await updateDeliveryAssignmentStatus(assignment, nextStatus, {
        rejectionReason: nextStatus === 'Rejected' ? reasonInputs[assignment.id] : undefined,
        failureReason: nextStatus === 'Failed' ? reasonInputs[assignment.id] : undefined,
        returnReason: nextStatus === 'Returned' ? reasonInputs[assignment.id] : undefined,
        otpInput: nextStatus === 'Delivered' ? otpInputs[assignment.id] : undefined,
        codCollected:
          nextStatus === 'Delivered' && assignment.paymentMethod === 'COD'
            ? Boolean(codChecks[assignment.id])
            : undefined,
        codCollectedAmount:
          nextStatus === 'Delivered' && assignment.paymentMethod === 'COD'
            ? assignment.orderTotal
            : undefined,
        deliveryProofUrl: proofPhotos[assignment.id],
      });
      if (!res.ok) {
        const msg = res.error || 'Could not update delivery.';
        setActionError(msg);
        notify(msg);
        if (res.refreshRequired) {
          await loadPartnerWorkspace(partner.uid);
        }
        return;
      }
      setActionError('');
      notify(`Order ${assignment.trackingNumber} updated to ${nextStatus}`);
      setReasonInputs((p) => ({ ...p, [assignment.id]: '' }));
      setOtpInputs((p) => ({ ...p, [assignment.id]: '' }));
      setCodChecks((p) => ({ ...p, [assignment.id]: false }));
      await loadPartnerWorkspace(partner.uid);
      if (BUCKETS.some((b) => b.id === nextStatus)) {
        setBucket(nextStatus);
      }
    } finally {
      setBusyId(null);
    }
  };

  const bucketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    BUCKETS.forEach((b) => {
      counts[b.id] = assignments.filter((a) =>
        b.id === 'Assigned'
          ? a.status === 'Assigned' || a.status === 'Pending Assignment'
          : a.status === b.id
      ).length;
    });
    return counts;
  }, [assignments]);

  const visibleAssignments = useMemo(
    () =>
      assignments.filter((a) =>
        bucket === 'Assigned'
          ? a.status === 'Assigned' || a.status === 'Pending Assignment'
          : a.status === bucket
      ),
    [assignments, bucket]
  );

  const earningsSummary = useMemo(
    () => calculatePartnerStats(assignments, payouts),
    [assignments, payouts]
  );

  const historyRows = useMemo(() => {
    if (historyFilter === 'completed') {
      return assignments.filter((a) => a.status === 'Delivered');
    }
    if (historyFilter === 'issues') {
      return assignments.filter(
        (a) => a.status === 'Failed' || a.status === 'Returned' || a.status === 'Rejected'
      );
    }
    return assignments;
  }, [assignments, historyFilter]);

  if (authLoading || checking) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] text-white flex flex-col items-center justify-center gap-3 px-4">
        <img
          src={BRAND_LOGO_PATH}
          alt="e MART Delivery Partner"
          className="w-14 h-14 rounded-2xl object-cover"
          referrerPolicy="no-referrer"
        />
        <p className="text-sm text-white/75">Loading e MART Delivery Partner...</p>
      </div>
    );
  }

  if (loadError && user && !partner) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <WifiOff className="w-6 h-6 text-amber-600" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-[#0B1F3A]">Connection Unavailable</h1>
            <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => void loadPartnerWorkspace(user.uid)}
              className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-display font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Standalone Login Screen (Delivery Boy ID + Password)
  if (!user || !partner) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl space-y-5">
          <div className="text-center space-y-2">
            <img
              src={BRAND_LOGO_PATH}
              alt="e MART"
              className="w-14 h-14 mx-auto rounded-2xl object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <h1 className="font-display text-xl font-bold text-[#0B1F3A]">
              e MART <span className="text-[#0D9488]">Delivery Partner</span>
            </h1>
            <p className="text-xs text-slate-500">
              Sign in with your Admin-issued Delivery Boy ID and password.
            </p>
          </div>

          {user && !partner && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p>
                Signed in as <strong>{user.email}</strong>, which is not an approved Delivery
                Partner account.
              </p>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="font-semibold underline cursor-pointer"
              >
                Sign out and login with Delivery Boy ID
              </button>
            </div>
          )}

          {loginError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {loginError}
            </div>
          )}
          {resetNotice && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-medium text-[#0F766E]">
              {resetNotice}
            </div>
          )}

          {!resetMode ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Boy ID
                </label>
                <input
                  required
                  value={partnerCodeInput}
                  onChange={(e) => setPartnerCodeInput(e.target.value.toUpperCase())}
                  placeholder="EMD-1042"
                  autoComplete="username"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  required
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white font-display font-semibold text-sm cursor-pointer"
              >
                {loginBusy ? 'Signing in...' : 'Sign In to Partner App'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetMode(true);
                  setLoginError('');
                  setResetNotice('');
                }}
                className="w-full py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#0D9488] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Forgot password?
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Boy ID or Registered Email
                </label>
                <input
                  required
                  value={partnerCodeInput}
                  onChange={(e) => setPartnerCodeInput(e.target.value)}
                  placeholder="EMD-1042 or email"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold cursor-pointer"
              >
                {loginBusy ? 'Sending...' : 'Send Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="w-full py-1.5 text-xs text-slate-600 cursor-pointer"
              >
                Back to sign in
              </button>
            </form>
          )}

          <p className="text-[11px] text-center text-slate-400 pt-2 border-t border-slate-100">
            Authorized delivery partners only. Package: com.emart.deliverypartner
          </p>
        </div>
      </div>
    );
  }

  const apkReady = Boolean(
    release?.isReleased && release?.buildStatus === 'ready' && /^https:\/\//i.test(release.apkUrl)
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] pb-20">
      {/* Standalone Mobile-First Partner App Header */}
      <header className="sticky top-0 z-30 bg-[#0B1F3A] text-white px-4 py-3 shadow">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_LOGO_PATH}
              alt="e MART"
              className="w-9 h-9 rounded-lg object-cover shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold truncate">
                e MART <span className="text-[#14B8A6]">Delivery Partner</span>
              </p>
              <p className="text-[11px] font-mono text-white/70">
                {partner.partnerCode} · {partner.fullName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const next = !partner.isOnline;
                await updatePartnerAvailabilityAndLocation(partner.uid, { isOnline: next });
                setPartner((p) => (p ? { ...p, isOnline: next } : p));
                notify(next ? 'You are now Online' : 'You are now Offline');
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                partner.isOnline ? 'bg-emerald-500 text-white' : 'bg-white/15 text-white/80'
              }`}
            >
              {partner.isOnline ? 'Online' : 'Offline'}
            </button>
            <button
              type="button"
              onClick={() => void loadPartnerWorkspace(partner.uid)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              aria-label="Refresh deliveries"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {loadError && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              <p className="text-xs text-amber-900 font-medium">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadPartnerWorkspace(partner.uid)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        {actionError && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-800 font-medium leading-relaxed">{actionError}</p>
            </div>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="text-[11px] font-semibold text-red-700 underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Live GPS Sharing Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <MapPin className={`w-4 h-4 ${sharingGps ? 'text-[#0D9488]' : 'text-slate-400'}`} />
            <div>
              <p className="font-semibold text-[#0B1F3A]">
                Live Location Sharing: {sharingGps ? 'Active' : 'Off'}
              </p>
              <p className="text-[11px] text-slate-500">
                Shared with Admin only while actively turned on.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const next = !sharingGps;
              setSharingGps(next);
              await updatePartnerAvailabilityAndLocation(partner.uid, { sharingLocation: next });
              notify(next ? 'Live GPS sharing started' : 'Live GPS sharing stopped');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 ${
              sharingGps ? 'bg-[#0D9488] text-white' : 'bg-slate-100 text-[#0B1F3A]'
            }`}
          >
            {sharingGps ? 'Stop' : 'Share GPS'}
          </button>
        </div>

        {tab === 'dashboard' && (
          <div className="space-y-4">
            {/* Live Delivery Statistics Summary */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {[
                { label: 'Active', val: String(earningsSummary.active) },
                { label: 'Delivered', val: String(earningsSummary.delivered) },
                {
                  label: 'Failed/Ret.',
                  val: String(earningsSummary.failed + earningsSummary.returned),
                },
                {
                  label: 'COD Collected',
                  val: formatMoney(earningsSummary.codCollectedTotal, currencySymbol),
                },
                { label: 'Earned', val: formatMoney(earningsSummary.earned, currencySymbol) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-left"
                >
                  <p className="text-[10px] text-slate-500 truncate">{stat.label}</p>
                  <p className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums truncate">
                    {stat.val}
                  </p>
                </div>
              ))}
            </div>

            {/* 7 Status Bucket Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BUCKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBucket(b.id)}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                    bucket === b.id
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-white text-[#0B1F3A] border-slate-200 hover:border-[#0D9488]'
                  }`}
                >
                  <p className={`text-[11px] ${bucket === b.id ? 'text-white/75' : 'text-slate-500'}`}>
                    {b.label}
                  </p>
                  <p className="font-mono text-xl font-bold tabular-nums mt-0.5">
                    {bucketCounts[b.id] || 0}
                  </p>
                </button>
              ))}
            </div>

            {visibleAssignments.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                No orders in <strong>{BUCKETS.find((b) => b.id === bucket)?.label}</strong>.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleAssignments.map((a) => {
                  const fullAddress = `${a.shippingAddress}, ${a.city}, ${a.state} ${a.postalCode}`;
                  const busy = busyId === a.id;
                  return (
                    <div
                      key={a.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                              {a.trackingNumber}
                            </p>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                a.status === 'Delivered'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : a.status === 'Failed' || a.status === 'Rejected'
                                  ? 'bg-orange-50 text-orange-800 border-orange-200'
                                  : a.status === 'Returned'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-[#F0FDFA] text-[#0F766E] border-teal-200'
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {a.itemCount} item(s) · {a.paymentMethod} ·{' '}
                            {formatMoney(a.orderTotal, currencySymbol)}
                            {a.paymentMethod === 'COD' && a.status !== 'Delivered'
                              ? ' (Collect on Delivery)'
                              : ''}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                            a.status === 'Delivered'
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                              : a.status === 'Failed' ||
                                a.status === 'Returned' ||
                                a.status === 'Rejected'
                              ? 'text-slate-500 bg-slate-50 border-slate-200'
                              : 'text-[#0D9488] bg-[#F0FDFA] border-teal-200'
                          }`}
                        >
                          {a.status === 'Delivered'
                            ? `Earned ${formatMoney(a.commissionAmount, currencySymbol)}`
                            : a.status === 'Failed' ||
                              a.status === 'Returned' ||
                              a.status === 'Rejected'
                            ? 'Not Earned'
                            : `Est. ${formatMoney(a.commissionAmount, currencySymbol)}`}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-[#F4F7FA] text-xs space-y-1.5">
                        <p className="font-bold text-[#0B1F3A]">{a.customerName}</p>
                        <p className="text-slate-600">{fullAddress}</p>
                        <p className="text-[11px] text-slate-500">
                          Pickup: {a.pickupSummary}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Items: {a.itemsSummary.join(', ')}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1.5">
                          <a
                            href={`tel:${a.customerPhone}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0B1F3A] font-semibold"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                            Call {a.customerPhone}
                          </a>
                          <a
                            href={buildGoogleMapsNavUrl(fullAddress)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-white font-semibold"
                          >
                            <Navigation className="w-3.5 h-3.5 text-[#14B8A6]" />
                            Google Maps Navigate
                          </a>
                        </div>
                      </div>

                      {/* Workflow Actions */}
                      {(a.status === 'Assigned' || a.status === 'Pending Assignment') && (
                        <div className="space-y-2">
                          <input
                            value={reasonInputs[a.id] || ''}
                            onChange={(e) =>
                              setReasonInputs((p) => ({ ...p, [a.id]: e.target.value }))
                            }
                            placeholder="Rejection reason (required only if rejecting)"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTransition(a, 'Accepted')}
                              className="py-2.5 rounded-lg bg-[#0D9488] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                            >
                              {busy ? 'Accepting...' : 'Accept Order'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTransition(a, 'Rejected')}
                              className="py-2.5 rounded-lg bg-red-50 border border-red-200 disabled:opacity-60 text-red-700 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {a.status === 'Accepted' && (
                        <div className="space-y-2">
                          {Boolean(a.acceptedByPartnerCode || a.acceptedAt) && (
                            <p className="text-[11px] text-[#0F766E] bg-[#F0FDFA] border border-teal-200 rounded-lg px-2.5 py-1.5 font-medium">
                              Accepted{a.acceptedByPartnerCode ? ` by ${a.acceptedByPartnerCode}` : ''}
                              {Boolean(a.acceptedAt) ? ` · ${formatTimestamp(a.acceptedAt)}` : ''}
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(a, 'Picked Up')}
                            className="w-full py-2.5 rounded-lg bg-[#0B1F3A] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {busy ? 'Updating...' : 'Mark as Picked Up'}
                          </button>
                          <div className="flex gap-2">
                            <input
                              value={reasonInputs[a.id] || ''}
                              onChange={(e) =>
                                setReasonInputs((p) => ({ ...p, [a.id]: e.target.value }))
                              }
                              placeholder="Reason (required only if rejecting before pickup)"
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTransition(a, 'Rejected')}
                              className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 disabled:opacity-60 text-red-700 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {a.status === 'Picked Up' && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(a, 'Out for Delivery')}
                            className="w-full py-2.5 rounded-lg bg-[#0D9488] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {busy ? 'Updating...' : 'Mark as Out for Delivery'}
                          </button>
                          <div className="flex gap-2">
                            <input
                              value={reasonInputs[a.id] || ''}
                              onChange={(e) =>
                                setReasonInputs((p) => ({ ...p, [a.id]: e.target.value }))
                              }
                              placeholder="Mandatory return reason (min 3 chars)"
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTransition(a, 'Returned')}
                              className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Returned
                            </button>
                          </div>
                        </div>
                      )}

                      {a.status === 'Out for Delivery' && (
                        <div className="space-y-2.5 pt-1 border-t border-slate-100">
                          {a.paymentMethod === 'COD' && (
                            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(codChecks[a.id])}
                                onChange={(e) =>
                                  setCodChecks((p) => ({ ...p, [a.id]: e.target.checked }))
                                }
                                className="mt-0.5 accent-[#0D9488]"
                              />
                              <span>
                                <strong>COD Collection Required:</strong> Confirm you collected{' '}
                                <span className="font-mono font-bold">
                                  {formatMoney(a.orderTotal, currencySymbol)}
                                </span>{' '}
                                from the customer before marking Delivered.
                              </span>
                            </label>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={6}
                              value={otpInputs[a.id] || ''}
                              onChange={(e) =>
                                setOtpInputs((p) => ({
                                  ...p,
                                  [a.id]: e.target.value.replace(/\D/g, ''),
                                }))
                              }
                              placeholder="Enter 6-digit Customer OTP"
                              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono tracking-widest"
                            />
                            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                              <Camera className="w-3.5 h-3.5 text-[#0D9488]" />
                              {proofPhotos[a.id] ? 'Proof Attached' : 'Upload Delivery Proof'}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) =>
                                  void handleProofPick(a.id, e.target.files?.[0] || null)
                                }
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(a, 'Delivered')}
                            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {busy ? 'Completing...' : 'Mark as Delivered'}
                          </button>
                          <div className="space-y-1.5">
                            <input
                              value={reasonInputs[a.id] || ''}
                              onChange={(e) =>
                                setReasonInputs((p) => ({ ...p, [a.id]: e.target.value }))
                              }
                              placeholder="Mandatory reason for Failed Delivery or Returned..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(a, 'Failed')}
                                className="py-2 rounded-lg bg-orange-50 border border-orange-200 disabled:opacity-60 text-orange-800 text-xs font-bold cursor-pointer"
                              >
                                Failed Delivery
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(a, 'Returned')}
                                className="py-2 rounded-lg bg-slate-100 border border-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Returned
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {a.status === 'Failed' && (
                        <div className="space-y-2">
                          {a.failureReason && (
                            <p className="text-xs text-orange-800 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
                              Failure reason: {a.failureReason}
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTransition(a, 'Out for Delivery')}
                            className="w-full py-2.5 rounded-lg bg-[#0D9488] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {busy ? 'Updating...' : 'Retry — Mark as Out for Delivery'}
                          </button>
                          <div className="flex gap-2">
                            <input
                              value={reasonInputs[a.id] || ''}
                              onChange={(e) =>
                                setReasonInputs((p) => ({ ...p, [a.id]: e.target.value }))
                              }
                              placeholder="Mandatory return reason (min 3 chars)"
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTransition(a, 'Returned')}
                              className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Returned
                            </button>
                          </div>
                        </div>
                      )}

                      {a.status === 'Delivered' && (
                        <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-start gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Delivered · OTP Verified
                            {a.paymentMethod === 'COD' && a.codCollected
                              ? ` · COD Collected (${formatMoney(a.codCollectedAmount ?? a.orderTotal, currencySymbol)})`
                              : ''}
                            {' · '}Commission Earned:{' '}
                            <strong>{formatMoney(a.commissionAmount, currencySymbol)}</strong>
                          </span>
                        </div>
                      )}

                      {a.status === 'Returned' && (
                        <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                          <RotateCcw className="w-4 h-4 shrink-0" />
                          Returned {a.returnReason ? `— ${a.returnReason}` : ''} · No commission earned
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0B1F3A]">Delivery History</h2>
              <div className="flex gap-1.5">
                {[
                  {
                    id: 'completed' as const,
                    label: `Completed (${earningsSummary.delivered})`,
                  },
                  {
                    id: 'issues' as const,
                    label: `Failed / Ret. (${earningsSummary.failed + earningsSummary.returned + earningsSummary.rejected})`,
                  },
                  { id: 'all' as const, label: `All (${earningsSummary.totalAssigned})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      historyFilter === f.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {historyRows.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                No deliveries in this history view yet.
              </div>
            ) : (
              historyRows.map((a) => {
                const earnedCommission = a.status === 'Delivered';
                const reasonText =
                  a.status === 'Failed'
                    ? a.failureReason
                    : a.status === 'Returned'
                    ? a.returnReason
                    : a.status === 'Rejected'
                    ? a.rejectionReason
                    : '';
                return (
                  <div
                    key={a.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-mono font-bold text-[#0B1F3A]">{a.trackingNumber}</p>
                      <p className="text-slate-600">
                        {a.customerName} · {a.city} · {a.paymentMethod}
                        {a.paymentMethod === 'COD' && a.codCollected
                          ? ` (COD Collected ${formatMoney(a.codCollectedAmount ?? a.orderTotal, currencySymbol)})`
                          : ''}
                      </p>
                      {reasonText && (
                        <p className="text-[11px] text-orange-700 font-medium">
                          Reason: {reasonText}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        <Clock className="w-3 h-3 inline mr-1" />
                        {formatTimestamp(
                          a.deliveredAt || a.returnedAt || a.failedAt || a.updatedAt || a.createdAt
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-bold ${
                          earnedCommission
                            ? 'text-emerald-700'
                            : a.status === 'Failed' || a.status === 'Rejected'
                            ? 'text-orange-700'
                            : 'text-[#0B1F3A]'
                        }`}
                      >
                        {a.status}
                      </span>
                      <p
                        className={`font-mono ${
                          earnedCommission ? 'text-[#0D9488] font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {earnedCommission
                          ? formatMoney(a.commissionAmount, currencySymbol)
                          : 'Not earned'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'earnings' && (
          <div className="space-y-4">
            <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
              Delivery commission is calculated strictly after successful <strong>Delivered</strong>{' '}
              verification. Failed, returned, or rejected orders do not earn commission.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Completed Deliveries', val: String(earningsSummary.delivered) },
                { label: 'Total Earned', val: formatMoney(earningsSummary.earned, currencySymbol) },
                { label: 'Paid Out', val: formatMoney(earningsSummary.paid, currencySymbol) },
                { label: 'Balance Due', val: formatMoney(earningsSummary.due, currencySymbol) },
                {
                  label: 'COD Collected Orders',
                  val: String(earningsSummary.codCollectedCount),
                },
                {
                  label: 'COD Cash Collected',
                  val: formatMoney(earningsSummary.codCollectedTotal, currencySymbol),
                },
              ].map((k) => (
                <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-[11px] text-slate-500">{k.label}</p>
                  <p className="font-mono text-xl font-bold text-[#0B1F3A] mt-0.5">{k.val}</p>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-[#0B1F3A]">Payout History</h3>
              {payouts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No payouts recorded yet.</p>
              ) : (
                payouts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-xs border-t border-slate-100 pt-2"
                  >
                    <div>
                      <p className="font-semibold text-[#0B1F3A]">{p.reference}</p>
                      <p className="text-[11px] text-slate-500">{formatTimestamp(p.createdAt)}</p>
                    </div>
                    <p className="font-mono font-bold text-emerald-700">
                      {formatMoney(p.amount, currencySymbol)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
              {partner.photoUrl && isSafeImageUrl(partner.photoUrl) ? (
                <img
                  src={partner.photoUrl}
                  alt={partner.fullName}
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-[#0B1F3A] text-white font-display font-bold text-lg flex items-center justify-center">
                  {partner.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="text-xs space-y-0.5">
                <p className="font-display text-base font-bold text-[#0B1F3A]">
                  {partner.fullName}
                </p>
                <p className="font-mono font-bold text-[#0D9488]">{partner.partnerCode}</p>
                <p className="text-slate-500">
                  {partner.phone} · {partner.vehicleType}{' '}
                  {partner.vehicleNumber ? `(${partner.vehicleNumber})` : ''}
                </p>
                <p className="text-slate-500">
                  Commission: {formatMoney(partner.commissionPerDelivery, currencySymbol)} / delivery
                </p>
              </div>
            </div>

            {apkReady && release && (
              <div className="bg-white border border-teal-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#0D9488]" />
                  Android App Release ({release.version})
                </p>
                <a
                  href={release.apkUrl}
                  download
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Download Official APK
                </a>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                  Active Devices ({sessions.length})
                </h3>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await revokeAllDeliverySessions(partner.uid);
                      await handleLogout();
                    }}
                    className="text-[11px] font-semibold text-red-600 cursor-pointer"
                  >
                    Sign out all
                  </button>
                )}
              </div>
              {sessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="flex items-center justify-between text-xs border-t border-slate-100 pt-2"
                >
                  <span className="text-slate-600">{s.deviceLabel}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await revokeDeliverySession(s.sessionId);
                      setSessions((prev) => prev.filter((x) => x.sessionId !== s.sessionId));
                    }}
                    className="text-[11px] text-red-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full py-3 rounded-xl bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out Securely
            </button>
          </div>
        )}
      </main>

      {/* Bottom Mobile App Navigation */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30">
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
          {[
            { id: 'dashboard' as AppTab, label: 'Deliveries', icon: Package },
            { id: 'history' as AppTab, label: 'History', icon: History },
            { id: 'earnings' as AppTab, label: 'Earnings', icon: Wallet },
            { id: 'profile' as AppTab, label: 'Profile', icon: Bike },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-[#0D9488]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {toast && (
        <div className="fixed top-16 right-4 z-50 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold shadow-lg flex items-center gap-2">
          <XCircle className="w-3.5 h-3.5 text-[#14B8A6] hidden" />
          {toast}
        </div>
      )}
    </div>
  );
}
