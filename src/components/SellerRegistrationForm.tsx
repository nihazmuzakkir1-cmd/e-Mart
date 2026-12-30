import { useState } from 'react';
import { User } from 'firebase/auth';
import { FileUp, ImagePlus, LogOut } from 'lucide-react';
import { compressUploadFile, isSafeImageUrl } from '../types/marketplace';
import { registerCompleteSeller } from '../lib/storefront';

interface SellerRegistrationFormProps {
  user: User;
  defaultCommissionRate: number;
  onRegistered: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SellerRegistrationForm({
  user,
  defaultCommissionRate,
  onRegistered,
  onSignOut,
}: SellerRegistrationFormProps) {
  const [ownerName, setOwnerName] = useState(user.displayName || '');
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user.email || '');
  const [address, setAddress] = useState('');
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Electronics');

  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [storeLogoUrl, setStoreLogoUrl] = useState('');

  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [businessDocUrl, setBusinessDocUrl] = useState('');
  const [businessDocName, setBusinessDocName] = useState('');
  const [idProofUrl, setIdProofUrl] = useState('');
  const [idProofName, setIdProofName] = useState('');

  const [upiId, setUpiId] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  const handleImagePick = async (
    file: File | undefined,
    setter: (v: string) => void,
    maxDim = 480
  ) => {
    if (!file) return;
    try {
      const encoded = await compressUploadFile(file, maxDim, 120000);
      if (encoded.length > 180000) {
        setErr('Image is too large after compression. Choose a smaller image.');
        return;
      }
      setter(encoded);
      setErr('');
    } catch {
      setErr('Could not process selected image file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!storeName.trim() || !ownerName.trim() || !phone.trim() || !bankAccountNumber.trim() || !ifscCode.trim() || !upiId.trim()) {
      setErr('Please fill all required store, bank, and UPI fields.');
      return;
    }
    setSubmitting(true);
    try {
      await registerCompleteSeller({
        uid: user.uid,
        ownerName,
        storeName,
        phone,
        email,
        address,
        state,
        district,
        pinCode,
        businessCategory,
        profilePhotoUrl,
        storeLogoUrl,
        bankAccountHolder: bankAccountHolder || ownerName,
        bankAccountNumber,
        ifscCode,
        gstNumber,
        panNumber,
        businessDocUrl,
        businessDocName,
        idProofUrl,
        idProofName,
        upiId,
        qrCodeUrl,
        defaultCommissionRate,
      });
      await onRegistered();
    } catch {
      setErr('Could not submit seller application. Check all fields and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
        <div className="flex items-start justify-between gap-4 pb-5 mb-6 border-b border-slate-100">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
              Complete Seller Registration
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Bank details and verification documents are stored privately and visible only to you
              and e MART administrators. Seller ID is assigned after admin approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1F3A] shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* 1. Business & Location */}
          <section className="space-y-4">
            <h2 className="font-display text-sm font-bold text-[#0B1F3A] uppercase tracking-wider">
              1. Store & Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input required type="text" maxLength={100} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Store Name *</label>
                <input required type="text" maxLength={100} value={storeName} onChange={(e) => setStoreName(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                <input required type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                <input required type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Store Address *</label>
                <input required type="text" maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                <input required type="text" maxLength={80} value={state} onChange={(e) => setState(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">District *</label>
                <input required type="text" maxLength={80} value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code *</label>
                <input required type="text" maxLength={20} value={pinCode} onChange={(e) => setPinCode(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Business Category *</label>
                <select value={businessCategory} onChange={(e) => setBusinessCategory(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm">
                  <option>Electronics</option>
                  <option>Audio</option>
                  <option>Wearables</option>
                  <option>Footwear</option>
                  <option>Home & Kitchen</option>
                  <option>Bags & Travel</option>
                  <option>Fashion</option>
                  <option>Beauty</option>
                  <option>Groceries</option>
                  <option>General Retail</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <UploadTile label="Profile Photo" value={profilePhotoUrl} onPick={(f) => handleImagePick(f, setProfilePhotoUrl, 320)} />
              <UploadTile label="Store Logo" value={storeLogoUrl} onPick={(f) => handleImagePick(f, setStoreLogoUrl, 320)} />
            </div>
          </section>

          {/* 2. Bank & Verification Documents (Private) */}
          <section className="space-y-4 pt-6 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0B1F3A] uppercase tracking-wider">
              2. Private Bank Details & Verification Documents
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account Holder Name *</label>
                <input required type="text" maxLength={120} value={bankAccountHolder} onChange={(e) => setBankAccountHolder(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account Number *</label>
                <input required type="text" maxLength={60} value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code *</label>
                <input required type="text" maxLength={30} value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GST Number (optional)</label>
                <input type="text" maxLength={40} value={gstNumber} onChange={(e) => setGstNumber(e.target.value.toUpperCase())} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number (optional)</label>
                <input type="text" maxLength={30} value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="border border-dashed border-slate-300 rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B1F3A]">Business License / GST Doc</p>
                  <p className="text-[11px] text-slate-500 truncate">{businessDocName || 'Image upload (JPG/PNG/WebP)'}</p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FA] text-xs font-semibold text-[#0B1F3A] cursor-pointer shrink-0">
                  <FileUp className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setBusinessDocName(f.name.slice(0, 100));
                        handleImagePick(f, setBusinessDocUrl, 720);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="border border-dashed border-slate-300 rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B1F3A]">Owner ID Proof</p>
                  <p className="text-[11px] text-slate-500 truncate">{idProofName || 'Image upload (JPG/PNG/WebP)'}</p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FA] text-xs font-semibold text-[#0B1F3A] cursor-pointer shrink-0">
                  <FileUp className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setIdProofName(f.name.slice(0, 100));
                        handleImagePick(f, setIdProofUrl, 720);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* 3. Seller Separate UPI & QR */}
          <section className="space-y-4 pt-6 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0B1F3A] uppercase tracking-wider">
              3. Seller UPI ID & QR Code (Separate from Admin)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Seller UPI ID *</label>
                <input required type="text" maxLength={100} value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourstore@upi" className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono" />
              </div>
              <UploadTile label="Seller Payment QR Code" value={qrCodeUrl} onPick={(f) => handleImagePick(f, setQrCodeUrl, 480)} />
            </div>
          </section>

          {err && <p className="text-xs font-medium text-red-600">{err}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="px-7 py-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-display font-semibold text-sm cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Submitting Application...' : 'Submit Seller Application'}
          </button>
        </form>
      </div>
    </div>
  );
}

function UploadTile({
  label,
  value,
  onPick,
}: {
  label: string;
  value: string;
  onPick: (f: File | undefined) => void;
}) {
  return (
    <div className="border border-dashed border-slate-300 rounded-xl p-3 flex items-center gap-3">
      {value && isSafeImageUrl(value) ? (
        <img src={value} alt={label} className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
      ) : (
        <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
          <ImagePlus className="w-5 h-5" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-[#0B1F3A] truncate">{label}</p>
        <p className="text-[11px] text-slate-500">{value ? 'Uploaded' : 'Optional JPG/PNG'}</p>
      </div>
      <label className="px-3 py-1.5 rounded-lg bg-[#F4F7FA] text-xs font-semibold text-[#0B1F3A] cursor-pointer shrink-0">
        Choose
        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
      </label>
    </div>
  );
}
