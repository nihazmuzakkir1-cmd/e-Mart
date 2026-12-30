import { FormEvent, useEffect, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileUp,
  LogOut,
  ShieldCheck,
  Smartphone,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  BRAND_LOGO_PATH,
  compressUploadFile,
  DeliveryAppRelease,
  DeliveryPartnerProfile,
  isSafeImageUrl,
} from '../types/marketplace';
import { auth } from '../lib/firebase';
import {
  fetchDeliveryAppRelease,
  fetchDeliveryPartnerProfile,
  registerDeliveryPartner,
  signInDeliveryApplicant,
} from '../lib/deliveryService';

interface DeliveryRegistrationViewProps {
  user: User | null;
  onBackHome: () => void;
  onOpenDeliveryApp: () => void;
}

export function DeliveryRegistrationView({
  user,
  onBackHome,
  onOpenDeliveryApp,
}: DeliveryRegistrationViewProps) {
  const [mode, setMode] = useState<'register' | 'check'>('register');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [partner, setPartner] = useState<DeliveryPartnerProfile | null>(null);
  const [release, setRelease] = useState<DeliveryAppRelease | null>(null);

  // Registration form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState('');
  const [vehicleType, setVehicleType] = useState<DeliveryPartnerProfile['vehicleType']>('Bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [idProofType, setIdProofType] = useState('Aadhaar Card');
  const [idProofNumber, setIdProofNumber] = useState('');
  const [idProofUrl, setIdProofUrl] = useState('');
  const [idProofName, setIdProofName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseDocUrl, setLicenseDocUrl] = useState('');
  const [licenseDocName, setLicenseDocName] = useState('');

  // Status check login
  const [checkEmail, setCheckEmail] = useState('');
  const [checkPass, setCheckPass] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!user) {
      setPartner(null);
      setRelease(null);
      return;
    }
    let cancelled = false;
    setLoadingProfile(true);
    void fetchDeliveryPartnerProfile(user.uid).then(async (prof) => {
      if (cancelled) return;
      setPartner(prof);
      if (prof && prof.status === 'approved') {
        const rel = await fetchDeliveryAppRelease();
        if (!cancelled) setRelease(rel);
      } else {
        setRelease(null);
      }
      setLoadingProfile(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleFilePick = async (
    file: File | null,
    setter: (data: string) => void,
    nameSetter?: (name: string) => void
  ) => {
    if (!file) return;
    setError('');
    try {
      const compressed = await compressUploadFile(file, 720, 145000);
      setter(compressed);
      if (nameSetter) nameSetter(file.name);
    } catch {
      setError('Please upload a valid JPG, PNG, or WebP image file.');
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await registerDeliveryPartner({
        fullName,
        email,
        password,
        phone,
        address,
        vehicleType,
        vehicleNumber,
        photoUrl: photoUrl || undefined,
        idProofType,
        idProofNumber,
        idProofUrl: idProofUrl || undefined,
        idProofName: idProofName || undefined,
        licenseNumber: licenseNumber || undefined,
        licenseDocUrl: licenseDocUrl || undefined,
        licenseDocName: licenseDocName || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Registration failed.');
        return;
      }
      setNotice('Application submitted! Admin will review your documents and approve your account.');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await signInDeliveryApplicant(checkEmail, checkPass);
      if (!res.ok) {
        setError(res.error || 'Invalid credentials.');
        return;
      }
      setCheckPass('');
    } finally {
      setBusy(false);
    }
  };

  const apkReady = Boolean(
    partner?.status === 'approved' &&
      release?.isReleased &&
      release?.buildStatus === 'ready' &&
      release?.apkUrl &&
      /^https:\/\//i.test(release.apkUrl)
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to e MART Store
      </button>

      <div className="bg-[#0B1F3A] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <img
          src={BRAND_LOGO_PATH}
          alt="e MART"
          className="w-14 h-14 rounded-xl object-cover bg-white/10 shrink-0"
          referrerPolicy="no-referrer"
        />
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#14B8A6]">
            e MART Delivery Partner Program
          </p>
          <h1 className="font-display text-2xl font-bold leading-tight">
            Deliver with e MART
          </h1>
          <p className="text-xs text-white/75 mt-1">
            Register online, get verified by Admin, receive your unique Delivery Boy ID, and use
            the dedicated Delivery Partner App.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDeliveryApp}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          Partner App Login
        </button>
      </div>

      {loadingProfile ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading application status...
        </div>
      ) : partner ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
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
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  {partner.fullName}
                </h2>
                <p className="text-xs text-slate-500">
                  {partner.phone} · {partner.email}
                </p>
                <p className="text-xs text-slate-500">
                  {partner.vehicleType}
                  {partner.vehicleNumber ? ` · ${partner.vehicleNumber}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>

          {partner.status === 'pending' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-amber-900">
                <p className="font-bold">Application Under Review (Pending Admin Approval)</p>
                <p>
                  Your verification documents have been received. Delivery orders and the Android
                  APK download will unlock only after Admin approves your account and assigns your
                  unique Delivery Boy ID.
                </p>
              </div>
            </div>
          )}

          {partner.status === 'rejected' && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-red-800">
                <p className="font-bold">Application Rejected</p>
                <p>{partner.rejectionReason || 'Verification documents did not meet requirements.'}</p>
                <p>Rejected applicants cannot access delivery orders or the Delivery Partner App.</p>
              </div>
            </div>
          )}

          {partner.status === 'suspended' && (
            <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-orange-900">
                <p className="font-bold">Account Suspended</p>
                <p>{partner.rejectionReason || 'Your account has been suspended by Admin.'}</p>
              </div>
            </div>
          )}

          {partner.status === 'approved' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F0FDFA] border border-teal-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-[#0F766E]">
                      Approved Delivery Partner
                    </p>
                    <p className="text-sm text-[#0B1F3A] mt-0.5">
                      Your Delivery Boy ID:{' '}
                      <span className="font-mono font-bold bg-white border border-teal-200 px-2 py-0.5 rounded">
                        {partner.partnerCode || 'Pending ID'}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Use this ID and your registered password to sign in to the e MART Delivery
                      Partner App.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenDeliveryApp}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Delivery Partner App
                </button>
              </div>

              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                  <Smartphone className="w-4 h-4 text-[#0D9488]" />
                  Official Android App (APK)
                </div>
                {apkReady && release ? (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600">
                      Version <strong>{release.version}</strong>
                      {release.fileSizeLabel ? ` · ${release.fileSizeLabel}` : ''} — Official
                      shared APK for all approved e MART Delivery Partners.
                    </p>
                    {release.releaseNotes && (
                      <p className="text-[11px] text-slate-500">{release.releaseNotes}</p>
                    )}
                    {release.sha256 && (
                      <p className="text-[10px] font-mono text-slate-400 break-all">
                        SHA-256: {release.sha256}
                      </p>
                    )}
                    <a
                      href={release.apkUrl}
                      rel="noopener noreferrer"
                      download
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
                    >
                      <Download className="w-4 h-4" />
                      Download e MART Delivery Partner APK ({release.version})
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    The official Android APK build has not been published yet. Once Admin completes
                    and verifies the release build, the download link will appear here automatically.
                    In the meantime, you can use the dedicated Delivery Partner App above.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex gap-2 border-b border-slate-100 pb-3">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setNotice('');
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              New Delivery Boy Registration
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('check');
                setError('');
                setNotice('');
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'check'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Check Application Status
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-medium text-[#0F766E]">
              {notice}
            </div>
          )}

          {mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              {user && (
                <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2">
                  <span>Signed in as {user.email} (no delivery application yet). Sign out to register a new email.</span>
                  <button
                    type="button"
                    onClick={() => void signOut(auth)}
                    className="font-semibold underline cursor-pointer shrink-0"
                  >
                    Sign out
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Create Password * (min 6 chars)
                  </label>
                  <input
                    required
                    minLength={6}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set your login password"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Residential Address *
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Street, Locality, City, State, PIN code"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Type *
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) =>
                      setVehicleType(e.target.value as DeliveryPartnerProfile['vehicleType'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="Bike">Bike</option>
                    <option value="Scooter">Scooter</option>
                    <option value="Bicycle">Bicycle</option>
                    <option value="Van">Van</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Registration Number
                  </label>
                  <input
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. AS-01-AB-1234"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 space-y-3">
                <p className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                  Identity & Verification Documents
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      ID Proof Type *
                    </label>
                    <select
                      value={idProofType}
                      onChange={(e) => setIdProofType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option>Aadhaar Card</option>
                      <option>PAN Card</option>
                      <option>Voter ID</option>
                      <option>Passport</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      ID Proof Number *
                    </label>
                    <input
                      required
                      value={idProofNumber}
                      onChange={(e) => setIdProofNumber(e.target.value)}
                      placeholder="Enter document number"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Driving License Number (if motor vehicle)
                    </label>
                    <input
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                      placeholder="License number"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <label className="flex flex-col items-center justify-center gap-1 p-3 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#0D9488] cursor-pointer text-center">
                    <Upload className="w-4 h-4 text-[#0D9488]" />
                    <span className="text-[11px] font-semibold text-[#0B1F3A]">
                      {photoUrl ? 'Profile Photo Ready' : 'Upload Profile Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleFilePick(e.target.files?.[0] || null, setPhotoUrl)}
                    />
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1 p-3 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#0D9488] cursor-pointer text-center">
                    <FileUp className="w-4 h-4 text-[#0D9488]" />
                    <span className="text-[11px] font-semibold text-[#0B1F3A] truncate max-w-full">
                      {idProofName ? `ID: ${idProofName}` : 'Upload ID Proof'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleFilePick(e.target.files?.[0] || null, setIdProofUrl, setIdProofName)
                      }
                    />
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1 p-3 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#0D9488] cursor-pointer text-center">
                    <Bike className="w-4 h-4 text-[#0D9488]" />
                    <span className="text-[11px] font-semibold text-[#0B1F3A] truncate max-w-full">
                      {licenseDocName ? `DL: ${licenseDocName}` : 'Upload Driving License'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleFilePick(
                          e.target.files?.[0] || null,
                          setLicenseDocUrl,
                          setLicenseDocName
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] disabled:opacity-60 text-white font-display font-semibold text-sm cursor-pointer transition-colors"
              >
                {busy ? 'Submitting Application...' : 'Submit Delivery Partner Application'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCheckLogin} className="space-y-3 max-w-sm">
              <p className="text-xs text-slate-600">
                Sign in with the email and password you registered to check Admin approval status
                and get your Delivery Boy ID.
              </p>
              <input
                required
                type="email"
                value={checkEmail}
                onChange={(e) => setCheckEmail(e.target.value)}
                placeholder="Registered email address"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm"
              />
              <input
                required
                type="password"
                value={checkPass}
                onChange={(e) => setCheckPass(e.target.value)}
                placeholder="Password"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {busy ? 'Checking...' : 'Check Status'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
