import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  CreditCard,
  FolderTree,
  Globe,
  HelpCircle,
  ImagePlus,
  Info,
  Languages,
  Lock,
  LogOut,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AdminPaymentSettings,
  AppView,
  BRAND_LOGO_PATH,
  compressUploadFile,
  CustomerDeliveryProfile,
  isSafeImageUrl,
  LocalUserPreferences,
  MarketplaceConfigSettings,
  ORDER_STATUSES,
} from '../types/marketplace';
import { saveAdminPaymentSettings } from '../lib/storefront';
import { syncDefaultTaxonomyAdmin } from '../lib/marketplaceOps';
import {
  clearDeliveryProfile,
  clearLocalDeviceData,
  loadDeliveryProfile,
  loadLocalPreferences,
  saveDeliveryProfile,
  saveLocalPreferences,
  saveMarketplaceConfig,
} from '../lib/cartAndOrders';

export type SettingsSectionId =
  | 'account'
  | 'website'
  | 'admin'
  | 'payment'
  | 'upi'
  | 'delivery'
  | 'orders'
  | 'returns'
  | 'catalog'
  | 'notifications'
  | 'security'
  | 'language'
  | 'help'
  | 'about';

interface SettingsViewProps {
  user: User | null;
  isVerifiedAdmin?: boolean;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  paymentSettings: AdminPaymentSettings;
  configSettings: MarketplaceConfigSettings;
  onPaymentSettingsSaved: (next: AdminPaymentSettings) => void;
  onConfigSettingsSaved: (next: MarketplaceConfigSettings) => void;
  onBackHome: () => void;
  onNavigate: (view: AppView) => void;
  initialSection?: SettingsSectionId;
  onClearLocalCart: () => void;
}

type EffectiveRole = 'admin' | 'customer';

interface SectionDef {
  id: SettingsSectionId;
  label: string;
  icon: typeof UserIcon;
  roles: EffectiveRole[];
}

const ALL_SECTIONS: SectionDef[] = [
  { id: 'account', label: 'Account Settings', icon: UserIcon, roles: ['admin', 'customer'] },
  { id: 'website', label: 'Website Settings', icon: Globe, roles: ['admin'] },
  { id: 'admin', label: 'Admin Settings', icon: ShieldCheck, roles: ['admin'] },
  { id: 'payment', label: 'Payment Settings', icon: CreditCard, roles: ['admin'] },
  { id: 'upi', label: 'UPI & QR Code Settings', icon: QrCode, roles: ['admin'] },
  { id: 'delivery', label: 'Delivery & Courier Settings', icon: Truck, roles: ['admin'] },
  { id: 'orders', label: 'Order Settings', icon: ShoppingBag, roles: ['admin'] },
  { id: 'returns', label: 'Return & Refund Settings', icon: RotateCcw, roles: ['admin'] },
  { id: 'catalog', label: 'Product & Category Settings', icon: FolderTree, roles: ['admin'] },
  { id: 'notifications', label: 'Notification Settings', icon: Bell, roles: ['admin', 'customer'] },
  { id: 'security', label: 'Security & Privacy', icon: Lock, roles: ['admin', 'customer'] },
  { id: 'language', label: 'Language Settings', icon: Languages, roles: ['admin', 'customer'] },
  { id: 'help', label: 'Help & Support', icon: HelpCircle, roles: ['admin', 'customer'] },
  { id: 'about', label: 'About e MART', icon: Info, roles: ['admin', 'customer'] },
];

const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ml', label: 'മലയാളം (Malayalam)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'es', label: 'Español (Spanish)' },
];

export function SettingsView({
  user,
  isVerifiedAdmin = false,
  authLoading,
  onSignIn,
  onSignOut,
  paymentSettings,
  configSettings,
  onPaymentSettingsSaved,
  onConfigSettingsSaved,
  onBackHome,
  onNavigate,
  initialSection = 'account',
  onClearLocalCart,
}: SettingsViewProps) {
  const role: EffectiveRole = isVerifiedAdmin ? 'admin' : 'customer';

  const visibleSections = useMemo(
    () => ALL_SECTIONS.filter((sec) => sec.roles.includes(role)),
    [role]
  );

  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Customer Delivery Profile (stored locally on this device)
  const [deliveryProfile, setDeliveryProfile] = useState<CustomerDeliveryProfile>(() =>
    loadDeliveryProfile()
  );

  // Local Preferences (all roles)
  const [localPrefs, setLocalPrefs] = useState<LocalUserPreferences>(() => loadLocalPreferences());

  // Admin Global Config Settings
  const [cfgDraft, setCfgDraft] = useState<MarketplaceConfigSettings>(configSettings);
  const [newCourier, setNewCourier] = useState('');

  // Admin Payment / UPI Settings
  const [payDraft, setPayDraft] = useState<AdminPaymentSettings>(paymentSettings);

  useEffect(() => {
    setCfgDraft(configSettings);
  }, [configSettings]);

  useEffect(() => {
    setPayDraft(paymentSettings);
  }, [paymentSettings]);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  // Keep activeSection valid for current role
  useEffect(() => {
    if (!visibleSections.some((s) => s.id === activeSection)) {
      setActiveSection('account');
    }
  }, [visibleSections, activeSection]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback((cur) => (cur?.text === text ? null : cur)), 3600);
  };

  const handleSaveConfig = async (successMsg: string) => {
    setSaving(true);
    try {
      await saveMarketplaceConfig(cfgDraft);
      onConfigSettingsSaved(cfgDraft);
      notify('ok', successMsg);
    } catch {
      notify('err', 'Could not save marketplace settings. Verify admin permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminPayments = async (successMsg: string) => {
    setSaving(true);
    try {
      await saveAdminPaymentSettings(payDraft);
      onPaymentSettingsSaved(payDraft);
      notify('ok', successMsg);
    } catch {
      notify('err', 'Could not save payment settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminQrUpload = async (file: File) => {
    try {
      const dataUrl = await compressUploadFile(file, 560, 140000);
      setPayDraft((p) => ({ ...p, qrCodeUrl: dataUrl }));
      notify('ok', 'QR image attached. Click Save to apply at checkout.');
    } catch {
      notify('err', 'Could not read QR image file.');
    }
  };

  const handleSyncTaxonomy = async () => {
    setSaving(true);
    try {
      await syncDefaultTaxonomyAdmin();
      notify('ok', 'Synced 21 default categories and subcategories to Firestore.');
    } catch {
      notify('err', 'Failed to sync categories.');
    } finally {
      setSaving(false);
    }
  };

  const roleBadgeLabel =
    role === 'admin'
      ? `Administrator · ${visibleSections.length} Sections`
      : `Customer Preferences · ${visibleSections.length} Sections`;

  return (
    <div className="max-w-[1320px] mx-auto px-4 lg:px-6 py-6">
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
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {authLoading ? 'Checking access...' : roleBadgeLabel}
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-[#F0FDFA] border-[#0D9488]/30 text-[#0F766E]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar / Horizontal Chips */}
        <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-xl p-2.5 lg:sticky lg:top-20">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto scrollbar-none">
            {visibleSections.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors text-left ${
                    active
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#14B8A6]' : 'text-slate-400'}`} />
                  {sec.label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Settings Content */}
        <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-xl p-5 lg:p-7 space-y-6">
          {/* 1. ACCOUNT SETTINGS (ALL ROLES) */}
          {activeSection === 'account' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Account Settings</h2>
                <p className="text-xs text-slate-500">
                  Manage your saved delivery details for faster guest checkout.
                </p>
              </div>

              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-[#0B1F3A]">
                    {user ? user.email || 'Signed-in Account' : 'Shopping as Guest'}
                  </p>
                  <p className="text-slate-600">
                    {isVerifiedAdmin
                      ? 'Verified Marketplace Administrator'
                      : 'No customer login is required to browse, cart, buy, track, or manage My Orders.'}
                  </p>
                </div>
                {user ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F3A] cursor-pointer"
                  >
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-xs font-semibold cursor-pointer"
                  >
                    Admin Sign In
                  </button>
                )}
              </div>

              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
                  Saved Customer Delivery Details (This Device)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={deliveryProfile.fullName}
                      onChange={(e) =>
                        setDeliveryProfile((p) => ({ ...p, fullName: e.target.value }))
                      }
                      placeholder="Your name"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                    <input
                      type="tel"
                      value={deliveryProfile.phone}
                      onChange={(e) =>
                        setDeliveryProfile((p) => ({ ...p, phone: e.target.value }))
                      }
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email (optional)</label>
                    <input
                      type="email"
                      value={deliveryProfile.email}
                      onChange={(e) =>
                        setDeliveryProfile((p) => ({ ...p, email: e.target.value }))
                      }
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
                    <input
                      type="text"
                      value={deliveryProfile.shippingAddress}
                      onChange={(e) =>
                        setDeliveryProfile((p) => ({ ...p, shippingAddress: e.target.value }))
                      }
                      placeholder="House / flat, road, landmark"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={deliveryProfile.city}
                      onChange={(e) =>
                        setDeliveryProfile((p) => ({ ...p, city: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                      <input
                        type="text"
                        value={deliveryProfile.state}
                        onChange={(e) =>
                          setDeliveryProfile((p) => ({ ...p, state: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code</label>
                      <input
                        type="text"
                        value={deliveryProfile.postalCode}
                        onChange={(e) =>
                          setDeliveryProfile((p) => ({ ...p, postalCode: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      saveDeliveryProfile(deliveryProfile);
                      notify('ok', 'Delivery details saved for faster guest checkout.');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Delivery Details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearDeliveryProfile();
                      setDeliveryProfile({
                        fullName: '',
                        email: '',
                        phone: '',
                        shippingAddress: '',
                        city: '',
                        state: '',
                        postalCode: '',
                      });
                      notify('ok', 'Cleared saved delivery details from this device.');
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Clear Saved Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. WEBSITE SETTINGS (ADMIN) */}
          {activeSection === 'website' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Website Settings</h2>
                <p className="text-xs text-slate-500">
                  Control storefront announcement bar, support contact, and brand copy.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={cfgDraft.brandName}
                    onChange={(e) => setCfgDraft((c) => ({ ...c, brandName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline</label>
                  <input
                    type="text"
                    value={cfgDraft.tagline}
                    onChange={(e) => setCfgDraft((c) => ({ ...c, tagline: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Top Announcement Strip (leave blank to hide)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={cfgDraft.announcement}
                    onChange={(e) => setCfgDraft((c) => ({ ...c, announcement: e.target.value }))}
                    placeholder="e.g. Free delivery on orders above ₹999"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Support Email</label>
                  <input
                    type="email"
                    value={cfgDraft.supportEmail}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCfgDraft((c) => ({ ...c, supportEmail: v }));
                      setPayDraft((p) => ({ ...p, supportEmail: v }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Support Phone</label>
                  <input
                    type="tel"
                    value={cfgDraft.supportPhone}
                    onChange={(e) => setCfgDraft((c) => ({ ...c, supportPhone: e.target.value }))}
                    placeholder="+91 ..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">About e MART Text</label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={cfgDraft.aboutText}
                    onChange={(e) => setCfgDraft((c) => ({ ...c, aboutText: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.maintenanceMode}
                  onChange={(e) => setCfgDraft((c) => ({ ...c, maintenanceMode: e.target.checked }))}
                  className="accent-[#0D9488]"
                />
                Show maintenance notice banner on storefront
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await handleSaveConfig('Website settings saved.');
                  if (payDraft.supportEmail !== paymentSettings.supportEmail) {
                    await saveAdminPaymentSettings(payDraft);
                    onPaymentSettingsSaved(payDraft);
                  }
                }}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Website Settings'}
              </button>
            </div>
          )}

          {/* 3. ADMIN SETTINGS (ADMIN) */}
          {activeSection === 'admin' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Admin Settings</h2>
                <p className="text-xs text-slate-500">
                  Authorized administrator controls and default commission rate.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs space-y-1">
                <p>
                  <strong>Role:</strong> Verified Administrator (Backend RBAC)
                </p>
                <p>
                  <strong>Current Session:</strong> {user?.email} (Verified)
                </p>
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Seller Commission Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={0.5}
                  value={payDraft.defaultCommissionRate}
                  onChange={(e) =>
                    setPayDraft((p) => ({
                      ...p,
                      defaultCommissionRate: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAdminPayments('Default commission rate saved.')}
                  className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Admin Defaults
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  Open Admin Console
                </button>
              </div>
            </div>
          )}

          {/* 5. PAYMENT SETTINGS (ADMIN) */}
          {activeSection === 'payment' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Payment Settings</h2>
                <p className="text-xs text-slate-500">
                  Enable or disable customer checkout payment methods, VAT rate, and shipping rules.
                </p>
              </div>
              <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payDraft.upiEnabled}
                    onChange={(e) => setPayDraft((p) => ({ ...p, upiEnabled: e.target.checked }))}
                    className="accent-[#0D9488]"
                  />
                  Enable UPI / QR Payments
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payDraft.codEnabled}
                    onChange={(e) => setPayDraft((p) => ({ ...p, codEnabled: e.target.checked }))}
                    className="accent-[#0D9488]"
                  />
                  Enable Cash on Delivery (COD)
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">VAT Rate (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={payDraft.vatRate}
                    onChange={(e) =>
                      setPayDraft((p) => ({ ...p, vatRate: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Shipping Fee</label>
                  <input
                    type="number"
                    min={0}
                    value={payDraft.shippingFee}
                    onChange={(e) =>
                      setPayDraft((p) => ({ ...p, shippingFee: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Free Shipping Threshold
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payDraft.freeShippingThreshold}
                    onChange={(e) =>
                      setPayDraft((p) => ({
                        ...p,
                        freeShippingThreshold: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Symbol</label>
                  <input
                    type="text"
                    maxLength={5}
                    value={payDraft.currencySymbol}
                    onChange={(e) =>
                      setPayDraft((p) => ({ ...p, currencySymbol: e.target.value || '₹' }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAdminPayments('Payment settings saved.')}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Payment Settings'}
              </button>
            </div>
          )}

          {/* 5. UPI & QR CODE SETTINGS (ADMIN ONLY) */}
          {activeSection === 'upi' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Marketplace UPI & QR Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Changes immediately appear on the customer checkout page.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div className="md:col-span-7 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Display Name
                      </label>
                      <input
                        type="text"
                        value={payDraft.paymentName}
                        onChange={(e) =>
                          setPayDraft((p) => ({ ...p, paymentName: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        UPI ID (e.g. merchant@upi)
                      </label>
                      <input
                        type="text"
                        value={payDraft.upiId}
                        onChange={(e) => setPayDraft((p) => ({ ...p, upiId: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Checkout Instructions
                      </label>
                      <textarea
                        rows={3}
                        value={payDraft.instructions || ''}
                        onChange={(e) =>
                          setPayDraft((p) => ({ ...p, instructions: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer">
                        <ImagePlus className="w-4 h-4 text-[#0D9488]" />
                        Upload QR Image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleAdminQrUpload(f);
                          }}
                        />
                      </label>
                      {payDraft.qrCodeUrl && (
                        <button
                          type="button"
                          onClick={() => setPayDraft((p) => ({ ...p, qrCodeUrl: '' }))}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove QR
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveAdminPayments('Marketplace UPI & QR saved.')}
                      className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Save UPI & QR Settings'}
                    </button>
                  </div>

                  <div className="md:col-span-5 bg-[#F4F7FA] border border-slate-200 rounded-xl p-5 flex flex-col items-center text-center gap-2">
                    <p className="text-xs font-semibold text-[#0B1F3A]">Checkout QR Preview</p>
                    {payDraft.qrCodeUrl && isSafeImageUrl(payDraft.qrCodeUrl) ? (
                      <img
                        src={payDraft.qrCodeUrl}
                        alt="UPI QR Preview"
                        className="w-40 h-40 object-contain rounded-lg bg-white p-2 border border-slate-200"
                      />
                    ) : payDraft.upiId ? (
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <QRCodeSVG
                          value={`upi://pay?pa=${encodeURIComponent(
                            payDraft.upiId
                          )}&pn=${encodeURIComponent(payDraft.paymentName || 'e MART')}&cu=INR`}
                          size={140}
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 py-10">
                        Add a UPI ID or upload a QR image to preview.
                      </p>
                    )}
                    <p className="font-mono text-xs text-slate-600">{payDraft.upiId || 'No UPI ID'}</p>
                  </div>
                </div>
            </div>
          )}

          {/* 7. DELIVERY & COURIER SETTINGS (ADMIN) */}
          {activeSection === 'delivery' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Delivery & Courier Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Manage the list of active courier partners available during fulfillment.
                </p>
              </div>
              <div className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={newCourier}
                  onChange={(e) => setNewCourier(e.target.value)}
                  placeholder="Add courier partner name..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newCourier.trim();
                    if (!name) return;
                    if (!cfgDraft.activeCouriers.includes(name)) {
                      setCfgDraft((c) => ({ ...c, activeCouriers: [...c.activeCouriers, name] }));
                    }
                    setNewCourier('');
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {cfgDraft.activeCouriers.map((courier) => (
                  <span
                    key={courier}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F4F7FA] border border-slate-200 text-xs font-medium text-[#0B1F3A]"
                  >
                    {courier}
                    <button
                      type="button"
                      onClick={() =>
                        setCfgDraft((c) => ({
                          ...c,
                          activeCouriers: c.activeCouriers.filter((x) => x !== courier),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label={`Remove ${courier}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveConfig('Delivery & courier list saved.')}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Courier Settings
              </button>
            </div>
          )}

          {/* 8. ORDER SETTINGS (ADMIN) */}
          {activeSection === 'orders' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Order Settings</h2>
                <p className="text-xs text-slate-500">
                  Configure Order ID prefix, customer pre-shipment cancellation, and exact lifecycle
                  statuses.
                </p>
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order ID Prefix (e.g. EM)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={cfgDraft.orderPrefix}
                  onChange={(e) =>
                    setCfgDraft((c) => ({
                      ...c,
                      orderPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.allowCustomerCancelBeforeShipment}
                  onChange={(e) =>
                    setCfgDraft((c) => ({
                      ...c,
                      allowCustomerCancelBeforeShipment: e.target.checked,
                    }))
                  }
                  className="accent-[#0D9488]"
                />
                Allow customers to cancel orders before shipment (Pending / Order Confirmed)
              </label>
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#0B1F3A]">Active Marketplace Order Statuses</p>
                <div className="flex flex-wrap gap-2">
                  {ORDER_STATUSES.map((st, idx) => (
                    <span
                      key={st}
                      className="px-2.5 py-1 rounded bg-white border border-slate-200 font-medium text-[#0B1F3A]"
                    >
                      {idx + 1}. {st}
                    </span>
                  ))}
                </div>
                <p className="text-slate-500">
                  Delivered orders are automatically moved to the Delivered Orders archive tab and
                  are never deleted.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveConfig('Order settings saved.')}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Order Settings
              </button>
            </div>
          )}

          {/* 9. RETURN & REFUND SETTINGS (ADMIN) */}
          {activeSection === 'returns' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Return & Refund Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Configure the post-delivery return eligibility window.
                </p>
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Return Window (Hours after Delivery)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={cfgDraft.returnWindowHours}
                  onChange={(e) =>
                    setCfgDraft((c) => ({
                      ...c,
                      returnWindowHours: Number(e.target.value) || 24,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-[#0B1F3A]">Strict Return Reasons Enforced</p>
                <p>• Damaged product delivered</p>
                <p>• Wrong product delivered</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveConfig('Return & refund settings saved.')}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Return Settings
              </button>
            </div>
          )}

          {/* 10. PRODUCT & CATEGORY SETTINGS (ADMIN) */}
          {activeSection === 'catalog' && role === 'admin' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Product & Category Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Control product media limits and sync default marketplace categories.
                </p>
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Max Photos per Product
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={cfgDraft.maxProductPhotos}
                  onChange={(e) =>
                    setCfgDraft((c) => ({
                      ...c,
                      maxProductPhotos: Math.max(1, Math.min(10, Number(e.target.value) || 6)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveConfig('Product settings saved.')}
                  className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Product Settings
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSyncTaxonomy()}
                  className="px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  Sync 21 Default Categories
                </button>
              </div>
            </div>
          )}

          {/* 11. NOTIFICATION SETTINGS (ALL ROLES) */}
          {activeSection === 'notifications' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Notification Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Choose which alerts are enabled in this browser session.
                </p>
              </div>
              <div className="space-y-3 text-xs text-slate-700">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localPrefs.orderUpdateAlerts}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, orderUpdateAlerts: e.target.checked }))
                    }
                    className="accent-[#0D9488]"
                  />
                  In-app order confirmation & status change alerts
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localPrefs.promoAlerts}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, promoAlerts: e.target.checked }))
                    }
                    className="accent-[#0D9488]"
                  />
                  Marketplace offers & coupon reminders
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  saveLocalPreferences(localPrefs);
                  notify('ok', 'Notification preferences saved on this device.');
                }}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Notification Preferences
              </button>
            </div>
          )}

          {/* 12. SECURITY & PRIVACY (ALL ROLES) */}
          {activeSection === 'security' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Security & Privacy</h2>
                <p className="text-xs text-slate-500">
                  Control your session and local device storage privacy.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs text-slate-600 space-y-1.5">
                <p>• Your cart is isolated using a private 128-bit random guest cart ID.</p>
                <p>• Guest order history and cancellation tokens stay exclusively on your device.</p>
                <p>• Sellers can only access their own products, orders, and payment settings.</p>
                <p>• Full marketplace controls are restricted to the verified admin account.</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    clearLocalDeviceData();
                    onClearLocalCart();
                    setDeliveryProfile({
                      fullName: '',
                      email: '',
                      phone: '',
                      shippingAddress: '',
                      city: '',
                      state: '',
                      postalCode: '',
                    });
                    notify('ok', 'Cleared saved cart, wishlist, and delivery profile on this device.');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                >
                  Clear Local Device Data
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Sign Out of Account
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 13. LANGUAGE SETTINGS (ALL ROLES) */}
          {activeSection === 'language' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Language Settings</h2>
                <p className="text-xs text-slate-500">
                  Select your preferred display language preference.
                </p>
              </div>
              <div className="max-w-xs">
                <select
                  value={localPrefs.language}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, language: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  saveLocalPreferences(localPrefs);
                  notify('ok', 'Language preference saved.');
                }}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Language
              </button>
            </div>
          )}

          {/* 14. HELP & SUPPORT (ALL ROLES) */}
          {activeSection === 'help' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Help & Support</h2>
                <p className="text-xs text-slate-500">
                  Need assistance with an order, return, or seller account?
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs space-y-1.5">
                <p>
                  <strong>Support Email:</strong>{' '}
                  {configSettings.supportEmail || paymentSettings.supportEmail}
                </p>
                {configSettings.supportPhone && (
                  <p>
                    <strong>Support Phone:</strong> {configSettings.supportPhone}
                  </p>
                )}
                <p>
                  <strong>Return Policy:</strong> Within {configSettings.returnWindowHours} hours of
                  delivery for damaged or wrong products only.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('my-orders')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  <Package className="w-4 h-4" />
                  Go to My Orders
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  Track & Return Order
                </button>
              </div>
            </div>
          )}

          {/* 15. ABOUT e MART (ALL ROLES) */}
          {activeSection === 'about' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_LOGO_PATH}
                  alt="e MART"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                    {configSettings.brandName || 'e MART'}
                  </h2>
                  <p className="text-xs text-[#0D9488] font-semibold">
                    {configSettings.tagline || 'Shop Smart, Live Better'}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                {configSettings.aboutText}
              </p>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs text-slate-600 space-y-1">
                <p>
                  <strong>Database:</strong> Firebase Cloud Firestore & Firebase Authentication
                  (live data only — no demo orders or fake payments).
                </p>
                <p>
                  <strong>Payments:</strong> UPI Dynamic QR with manual admin UTR verification &
                  Cash on Delivery.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
