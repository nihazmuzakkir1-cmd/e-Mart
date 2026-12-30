import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Heart,
  HelpCircle,
  ImagePlus,
  Info,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  MapPin,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import {
  AdminPaymentSettings,
  AppView,
  BRAND_LOGO_PATH,
  CartItem,
  compressUploadFile,
  CustomerAccountProfile,
  CustomerAddress,
  CustomerDeliveryProfile,
  CustomerOrderAccess,
  formatMoney,
  formatTimestamp,
  isSafeImageUrl,
  LocalUserPreferences,
  MarketplaceConfigSettings,
  normalizeOrderStatus,
  OrderStatus,
  Product,
} from '../types/marketplace';
import {
  clearDeliveryProfile,
  clearLocalDeviceData,
  fetchMyOrdersByTokens,
  getSavedOrderAccessEntries,
  loadDeliveryProfile,
  loadLocalPreferences,
  saveDeliveryProfile,
  saveLocalPreferences,
} from '../lib/cartAndOrders';
import {
  changeCustomerPassword,
  deleteCustomerAddress,
  ensureCustomerProfile,
  fetchCustomerAddresses,
  fetchSyncedCustomerOrders,
  fetchSyncedCustomerReturns,
  getAuthProviderLabel,
  hasNativeGoogleAuth,
  hasPasswordProvider,
  isNativeAndroidWebView,
  saveCustomerAddress,
  saveCustomerProfile,
  sendCustomerPasswordReset,
  setDefaultCustomerAddress,
  signInCustomerEmail,
  signInCustomerGoogle,
  signOutCustomer,
  signUpCustomerEmail,
  SyncedCustomerReturnView,
} from '../lib/customerAccount';
import { ProductImage } from './ProductImage';

export type CustomerSettingsTab =
  | 'profile'
  | 'addresses'
  | 'password'
  | 'orders'
  | 'returns'
  | 'refunds'
  | 'payments'
  | 'wishlist'
  | 'cart'
  | 'notifications'
  | 'language'
  | 'privacy'
  | 'help'
  | 'about';

interface CustomerSettingsViewProps {
  user: User | null;
  authLoading: boolean;
  paymentSettings: AdminPaymentSettings;
  configSettings: MarketplaceConfigSettings;
  products: Product[];
  cart: CartItem[];
  wishlistIds: string[];
  initialTab?: CustomerSettingsTab;
  onBackHome: () => void;
  onNavigate: (view: AppView) => void;
  onTrackOrder: (trackingNumber: string) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, qty?: number) => void;
  onBuyNow: (product: Product, qty?: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveCartItem: (productId: string) => void;
  onProceedCheckout: () => void;
  onSelectProduct: (product: Product) => void;
  onClearLocalCart: () => void;
  onAddressesChanged: (next: CustomerAddress[]) => void;
  onProfileChanged?: (profile: CustomerAccountProfile) => void;
  onToast?: (msg: string) => void;
}

const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'as', label: 'অসমীয়া (Assamese)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ml', label: 'മലയാളം (Malayalam)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'es', label: 'Español (Spanish)' },
];

const NAV_ITEMS: Array<{
  id: CustomerSettingsTab;
  label: string;
  icon: typeof UserIcon;
}> = [
  { id: 'profile', label: 'My Profile', icon: UserIcon },
  { id: 'addresses', label: 'Delivery Addresses', icon: MapPin },
  { id: 'password', label: 'Change Password', icon: KeyRound },
  { id: 'orders', label: 'My Orders', icon: Package },
  { id: 'returns', label: 'My Returns', icon: RotateCcw },
  { id: 'refunds', label: 'My Refunds', icon: Wallet },
  { id: 'payments', label: 'Payment History', icon: CreditCard },
  { id: 'wishlist', label: 'My Wishlist', icon: Heart },
  { id: 'cart', label: 'My Shopping Cart', icon: ShoppingCart },
  { id: 'notifications', label: 'Notification Settings', icon: Bell },
  { id: 'language', label: 'Language Settings', icon: Languages },
  { id: 'privacy', label: 'Privacy Settings', icon: Lock },
  { id: 'help', label: 'Help & Support', icon: HelpCircle },
  { id: 'about', label: 'About e MART', icon: Info },
];

function orderStatusBadge(status: OrderStatus): string {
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

export function CustomerSettingsView({
  user,
  authLoading,
  paymentSettings,
  configSettings,
  products,
  cart,
  wishlistIds,
  initialTab = 'profile',
  onBackHome,
  onNavigate,
  onTrackOrder,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onUpdateCartQty,
  onRemoveCartItem,
  onProceedCheckout,
  onSelectProduct,
  onClearLocalCart,
  onAddressesChanged,
  onProfileChanged,
  onToast,
}: CustomerSettingsViewProps) {
  const [activeTab, setActiveTab] = useState<CustomerSettingsTab>(initialTab);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Customer Auth panel state (when signed out)
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Profile & Preferences state
  const [profile, setProfile] = useState<CustomerAccountProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [localDelivery, setLocalDelivery] = useState<CustomerDeliveryProfile>(() =>
    loadDeliveryProfile()
  );
  const [localPrefs, setLocalPrefs] = useState<LocalUserPreferences>(() => loadLocalPreferences());
  const [orderAlerts, setOrderAlerts] = useState(true);
  const [deliveryAlerts, setDeliveryAlerts] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(false);
  const [language, setLanguage] = useState(() => loadLocalPreferences().language || 'en');

  // Addresses state
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrDefault, setAddrDefault] = useState(false);

  // Change password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');

  // Orders, Returns, Refunds state
  const [orders, setOrders] = useState<CustomerOrderAccess[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>('All');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [returns, setReturns] = useState<SyncedCustomerReturnView[]>([]);
  const [returnsLoading, setReturnsLoading] = useState(false);

  const notify = useCallback(
    (type: 'ok' | 'err', text: string) => {
      setFeedback({ type, text });
      if (type === 'ok' && onToast) onToast(text);
      window.setTimeout(() => setFeedback((cur) => (cur?.text === text ? null : cur)), 4200);
    },
    [onToast]
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Load synced profile, addresses, orders, and returns whenever user changes
  const loadAccountData = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setAddresses([]);
      onAddressesChanged([]);
      setFullName(localDelivery.fullName || '');
      setPhone(localDelivery.phone || '');
      setPhotoUrl('');
      setOrderAlerts(localPrefs.orderUpdateAlerts);
      setPromoAlerts(localPrefs.promoAlerts);
      setLanguage(localPrefs.language || 'en');

      setOrdersLoading(true);
      try {
        const guestOrders = await fetchMyOrdersByTokens(getSavedOrderAccessEntries());
        setOrders(guestOrders);
      } finally {
        setOrdersLoading(false);
      }
      setReturns([]);
      return;
    }

    setOrdersLoading(true);
    setReturnsLoading(true);
    try {
      const [custProfile, custAddrs, remoteOrders, deviceOrders, custReturns] = await Promise.all([
        ensureCustomerProfile(user),
        fetchCustomerAddresses(user.uid),
        fetchSyncedCustomerOrders(user.uid),
        fetchMyOrdersByTokens(getSavedOrderAccessEntries()),
        fetchSyncedCustomerReturns(user.uid),
      ]);

      setProfile(custProfile);
      setFullName(custProfile.fullName || user.displayName || '');
      setPhone(custProfile.phone || '');
      setPhotoUrl(custProfile.photoUrl || user.photoURL || '');
      setOrderAlerts(custProfile.orderUpdateAlerts ?? true);
      setDeliveryAlerts(custProfile.deliveryAlerts ?? true);
      setPromoAlerts(custProfile.promoAlerts ?? false);
      setLanguage(custProfile.language || 'en');
      if (onProfileChanged) onProfileChanged(custProfile);

      setAddresses(custAddrs);
      onAddressesChanged(custAddrs);

      // Deduplicate synced account orders + local device orders
      const byAccess = new Map<string, CustomerOrderAccess>();
      for (const o of remoteOrders) byAccess.set(o.accessId, o);
      for (const o of deviceOrders) {
        if (!byAccess.has(o.accessId)) byAccess.set(o.accessId, o);
      }
      setOrders(Array.from(byAccess.values()));
      setReturns(custReturns);
    } catch {
      notify('err', 'Could not sync account data right now. Please try again.');
    } finally {
      setOrdersLoading(false);
      setReturnsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadAccountData();
    }
  }, [authLoading, loadAccountData]);

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'All') return orders;
    return orders.filter((o) => normalizeOrderStatus(o.status) === orderFilter);
  }, [orders, orderFilter]);

  const refundEntries = useMemo(
    () =>
      returns.filter(
        (r) =>
          (r.live && (r.live.refundStatus !== 'none' || r.live.status === 'refunded' || r.live.status === 'approved')) ||
          (r.ref.refundAmount && r.ref.refundAmount > 0)
      ),
    [returns]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const isPasswordAccount = hasPasswordProvider(user);
  const displayName = user
    ? fullName || user.displayName || user.email?.split('@')[0] || 'Customer'
    : localDelivery.fullName || 'Guest Shopper';
  const displayEmail = user ? user.email || '' : localDelivery.email || '';
  const displayPhone = user ? phone : localDelivery.phone || '';
  const initials = (displayName || 'C')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  // Auth Actions
  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await signInCustomerGoogle();
      notify('ok', 'Signed in with Google. Your profile, cart, wishlist & orders are syncing.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await signInCustomerEmail(authEmail, authPassword);
        setAuthPassword('');
        notify('ok', 'Welcome back! Your account data is synced.');
      } else if (authMode === 'signup') {
        if (authPassword !== authConfirmPassword) {
          setAuthError('Passwords do not match.');
          return;
        }
        await signUpCustomerEmail({
          fullName: authName,
          email: authEmail,
          password: authPassword,
          phone: authPhone,
        });
        setAuthPassword('');
        setAuthConfirmPassword('');
        notify('ok', 'Account created! A verification email has been sent.');
      } else {
        await sendCustomerPasswordReset(authEmail);
        notify('ok', 'Password reset email sent. Check your inbox (and spam folder).');
        setAuthMode('login');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOutCustomer();
    notify('ok', 'Signed out of your customer account.');
  };

  // Profile photo upload
  const handlePhotoUpload = async (file: File) => {
    try {
      const dataUrl = await compressUploadFile(file, 320, 90000);
      setPhotoUrl(dataUrl);
      if (user) {
        await saveCustomerProfile(user.uid, { photoUrl: dataUrl });
        notify('ok', 'Profile photo updated and synced across devices.');
      } else {
        notify('ok', 'Sign in to save your profile photo across devices.');
      }
    } catch {
      notify('err', 'Could not process image. Try a smaller JPG, PNG, or WebP photo.');
    }
  };

  // Save Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (user) {
        await saveCustomerProfile(user.uid, {
          fullName: fullName.trim() || 'Customer',
          phone: phone.trim(),
          photoUrl,
        });
        setProfile((prev) =>
          prev ? { ...prev, fullName: fullName.trim(), phone: phone.trim(), photoUrl } : prev
        );
        notify('ok', 'Profile updated and synced to your account.');
      } else {
        const next: CustomerDeliveryProfile = {
          ...localDelivery,
          fullName: fullName.trim(),
          phone: phone.trim(),
        };
        setLocalDelivery(next);
        saveDeliveryProfile(next);
        notify('ok', 'Saved locally on this device. Sign in to sync across devices.');
      }
    } catch {
      notify('err', 'Could not save profile changes. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Address form helpers
  const openNewAddressForm = () => {
    setEditingAddrId(null);
    setAddrLabel('Home');
    setAddrName(fullName || '');
    setAddrPhone(phone || '');
    setAddrStreet('');
    setAddrCity('');
    setAddrState('');
    setAddrPin('');
    setAddrDefault(addresses.length === 0);
    setAddrFormOpen(true);
  };

  const openEditAddressForm = (addr: CustomerAddress) => {
    setEditingAddrId(addr.id);
    setAddrLabel(addr.label);
    setAddrName(addr.fullName);
    setAddrPhone(addr.phone);
    setAddrStreet(addr.shippingAddress);
    setAddrCity(addr.city);
    setAddrState(addr.state);
    setAddrPin(addr.postalCode);
    setAddrDefault(addr.isDefault);
    setAddrFormOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      // Guest fallback saves locally on this device
      const next: CustomerDeliveryProfile = {
        fullName: addrName.trim(),
        email: localDelivery.email,
        phone: addrPhone.trim(),
        shippingAddress: addrStreet.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        postalCode: addrPin.trim(),
      };
      setLocalDelivery(next);
      saveDeliveryProfile(next);
      setAddrFormOpen(false);
      notify('ok', 'Delivery address saved on this device.');
      return;
    }

    setBusy(true);
    try {
      await saveCustomerAddress(user.uid, {
        id: editingAddrId || undefined,
        label: addrLabel,
        fullName: addrName,
        phone: addrPhone,
        shippingAddress: addrStreet,
        city: addrCity,
        state: addrState,
        postalCode: addrPin,
        isDefault: addrDefault,
      });
      const fresh = await fetchCustomerAddresses(user.uid);
      setAddresses(fresh);
      onAddressesChanged(fresh);
      setAddrFormOpen(false);
      notify('ok', editingAddrId ? 'Address updated.' : 'New delivery address saved.');
    } catch {
      notify('err', 'Could not save address. Please check all required fields.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await deleteCustomerAddress(user.uid, addressId);
      const fresh = await fetchCustomerAddresses(user.uid);
      setAddresses(fresh);
      onAddressesChanged(fresh);
      notify('ok', 'Address removed.');
    } catch {
      notify('err', 'Could not delete address.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await setDefaultCustomerAddress(user.uid, addressId);
      const fresh = await fetchCustomerAddresses(user.uid);
      setAddresses(fresh);
      onAddressesChanged(fresh);
      notify('ok', 'Default delivery address updated.');
    } catch {
      notify('err', 'Could not update default address.');
    } finally {
      setBusy(false);
    }
  };

  // Change Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd !== confirmNewPwd) {
      notify('err', 'New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await changeCustomerPassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      notify('ok', 'Password changed successfully.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  };

  // Preferences (Notifications & Language)
  const handleSaveNotifications = async () => {
    setBusy(true);
    try {
      const nextPrefs = { ...localPrefs, orderUpdateAlerts: orderAlerts, promoAlerts };
      setLocalPrefs(nextPrefs);
      saveLocalPreferences(nextPrefs);
      if (user) {
        await saveCustomerProfile(user.uid, {
          orderUpdateAlerts: orderAlerts,
          deliveryAlerts,
          promoAlerts,
        });
      }
      notify('ok', user ? 'Notification settings synced across devices.' : 'Notification settings saved.');
    } catch {
      notify('err', 'Could not save notification preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLanguage = async () => {
    setBusy(true);
    try {
      const nextPrefs = { ...localPrefs, language };
      setLocalPrefs(nextPrefs);
      saveLocalPreferences(nextPrefs);
      if (user) {
        await saveCustomerProfile(user.uid, { language });
      }
      notify('ok', user ? 'Language preference synced across devices.' : 'Language preference saved.');
    } catch {
      notify('err', 'Could not save language preference.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportProfileData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: user
        ? {
            fullName: displayName,
            email: displayEmail,
            phone: displayPhone,
            authProvider: getAuthProviderLabel(user),
            language,
            notifications: { orderAlerts, deliveryAlerts, promoAlerts },
          }
        : { mode: 'guest', localDelivery },
      addresses,
      ordersCount: orders.length,
      returnsCount: returns.length,
      wishlistCount: wishlistIds.length,
      cartCount: cart.reduce((s, i) => s + i.quantity, 0),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'emart-customer-data.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('ok', 'Downloaded your account summary.');
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      {/* Top Bar + Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to e MART Home
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAccountData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
          {user && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          )}
        </div>
      </div>

      {/* Customer Profile Header Card */}
      <div className="bg-[#0B1F3A] text-white rounded-2xl p-5 lg:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative w-16 h-16 rounded-full overflow-hidden bg-white/15 border-2 border-[#14B8A6] flex items-center justify-center shrink-0">
            {photoUrl && isSafeImageUrl(photoUrl) ? (
              <img
                src={photoUrl}
                alt={displayName}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="font-display text-xl font-bold text-white">{initials}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#14B8A6]">
              {user ? `Customer Account · ${getAuthProviderLabel(user)}` : 'Customer Settings · Guest Mode'}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold truncate">{displayName}</h1>
            <p className="text-xs text-white/75 truncate">
              {displayEmail || 'Sign in to sync profile, cart, wishlist & orders across devices'}
              {displayPhone ? ` · ${displayPhone}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <div className="px-3 py-2 rounded-xl bg-white/10 text-center min-w-[74px]">
            <p className="font-mono text-base font-bold tabular-nums">{orders.length}</p>
            <p className="text-[10px] text-white/75">Orders</p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white/10 text-center min-w-[74px]">
            <p className="font-mono text-base font-bold tabular-nums">{wishlistIds.length}</p>
            <p className="text-[10px] text-white/75">Wishlist</p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white/10 text-center min-w-[74px]">
            <p className="font-mono text-base font-bold tabular-nums">
              {cart.reduce((s, i) => s + i.quantity, 0)}
            </p>
            <p className="text-[10px] text-white/75">Cart</p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-[#F0FDFA] border-[#0D9488]/30 text-[#0F766E]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Customer Account Sign In / Create Account Card (shown when signed out) */}
      {!authLoading && !user && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="inline-flex items-center gap-2 text-[#0D9488] text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                Cross-Device Customer Account
              </div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Sign in or create your e MART account
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Keep your profile, delivery addresses, shopping cart, wishlist, order history,
                returns, and refund tracking securely synced across all your phones and devices.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0B1F3A] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </button>
              {isNativeAndroidWebView() && !hasNativeGoogleAuth() && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                  Please install the latest rebuilt e MART APK to enable native Google Sign-In, or
                  sign in with <strong>Email &amp; Password</strong> / <strong>Create Account</strong>.
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                Prefer guest shopping? You can still browse, add to cart, checkout, and track orders
                without signing in.
              </p>
            </div>

            <div className="lg:col-span-7 border-t lg:border-t-0 lg:border-l border-slate-200 pt-5 lg:pt-0 lg:pl-6 space-y-4">
              <div className="flex gap-2">
                {(
                  [
                    { id: 'login', label: 'Sign In' },
                    { id: 'signup', label: 'Create Account' },
                    { id: 'reset', label: 'Reset Password' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setAuthMode(m.id);
                      setAuthError('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      authMode === m.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        required
                        type="text"
                        maxLength={120}
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile Number (optional)
                      </label>
                      <input
                        type="tel"
                        maxLength={30}
                        value={authPhone}
                        onChange={(e) => setAuthPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    required
                    type="email"
                    maxLength={200}
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>

                {authMode !== 'reset' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className={authMode === 'login' ? 'sm:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password *
                      </label>
                      <input
                        required
                        type="password"
                        minLength={6}
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                      />
                    </div>
                    {authMode === 'signup' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Confirm Password *
                        </label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={authConfirmPassword}
                          onChange={(e) => setAuthConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {authError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {authBusy
                    ? 'Please wait...'
                    : authMode === 'login'
                    ? 'Sign In'
                    : authMode === 'signup'
                    ? 'Create Account'
                    : 'Send Password Reset Email'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Main Settings Layout */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-2xl p-2.5 lg:sticky lg:top-20">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto scrollbar-none">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors text-left ${
                    active
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#14B8A6]' : 'text-slate-400'}`}
                  />
                  {label}
                </button>
              );
            })}
            {user && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer text-red-600 hover:bg-red-50 text-left lg:mt-2 lg:border-t lg:border-slate-100 lg:pt-3"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Logout
              </button>
            )}
          </nav>
        </aside>

        {/* Active Content Card */}
        <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-2xl p-5 lg:p-7 space-y-6">
          {/* 1. MY PROFILE */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">My Profile</h2>
                <p className="text-xs text-slate-500">
                  {user
                    ? 'Changes are synced to your account across all your devices.'
                    : 'Saved locally on this device. Sign in above to sync across devices.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-[#F4F7FA] border border-slate-200">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-[#0B1F3A] text-white flex items-center justify-center shrink-0">
                  {photoUrl && isSafeImageUrl(photoUrl) ? (
                    <img
                      src={photoUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="font-display text-lg font-bold">{initials}</span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0B1F3A]">Profile Photo</p>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#0D9488]" />
                      Upload Photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handlePhotoUpload(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          setPhotoUrl('');
                          if (user) {
                            await saveCustomerProfile(user.uid, { photoUrl: '' });
                            notify('ok', 'Profile photo removed.');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      readOnly={Boolean(user)}
                      value={user ? user.email || '' : localDelivery.email}
                      onChange={(e) => {
                        if (!user) {
                          setLocalDelivery((p) => ({ ...p, email: e.target.value }));
                        }
                      }}
                      placeholder="you@example.com"
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm read-only:bg-slate-50 read-only:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                    {user && user.emailVerified && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Profile'}
              </button>
            </form>
          )}

          {/* 2. DELIVERY ADDRESSES */}
          {activeTab === 'addresses' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                    Delivery Addresses
                  </h2>
                  <p className="text-xs text-slate-500">
                    {user
                      ? 'Saved addresses sync across your devices and auto-fill during checkout.'
                      : 'Sign in to save multiple addresses across devices. Guests can save one address on this device.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewAddressForm}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Address
                </button>
              </div>

              {addrFormOpen && (
                <form
                  onSubmit={handleSaveAddress}
                  className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 space-y-3"
                >
                  <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
                    {editingAddrId ? 'Edit Address' : 'New Delivery Address'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Label
                      </label>
                      <select
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      >
                        <option value="Home">Home</option>
                        <option value="Work">Work</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Recipient Name *
                      </label>
                      <input
                        required
                        type="text"
                        minLength={2}
                        maxLength={120}
                        value={addrName}
                        onChange={(e) => setAddrName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile Number *
                      </label>
                      <input
                        required
                        type="tel"
                        minLength={6}
                        maxLength={30}
                        value={addrPhone}
                        onChange={(e) => setAddrPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address *
                    </label>
                    <input
                      required
                      type="text"
                      minLength={5}
                      maxLength={300}
                      value={addrStreet}
                      onChange={(e) => setAddrStreet(e.target.value)}
                      placeholder="House / flat, street, landmark"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        City *
                      </label>
                      <input
                        required
                        type="text"
                        maxLength={80}
                        value={addrCity}
                        onChange={(e) => setAddrCity(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        State *
                      </label>
                      <input
                        required
                        type="text"
                        maxLength={80}
                        value={addrState}
                        onChange={(e) => setAddrState(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        PIN Code *
                      </label>
                      <input
                        required
                        type="text"
                        minLength={3}
                        maxLength={20}
                        value={addrPin}
                        onChange={(e) => setAddrPin(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                  {user && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addrDefault}
                        onChange={(e) => setAddrDefault(e.target.checked)}
                        className="accent-[#0D9488]"
                      />
                      Set as default delivery address
                    </label>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Saving...' : 'Save Address'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddrFormOpen(false)}
                      className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {user ? (
                addresses.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                    No saved delivery addresses yet. Click <strong>Add Address</strong> to save one.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`p-4 rounded-xl border space-y-2 ${
                          addr.isDefault
                            ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0B1F3A]">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#0F766E]">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-[#0B1F3A]">
                          {addr.fullName} · {addr.phone}
                        </p>
                        <p className="text-xs text-slate-600">
                          {addr.shippingAddress}, {addr.city}, {addr.state} {addr.postalCode}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openEditAddressForm(addr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Edit
                          </button>
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => void handleSetDefaultAddress(addr.id)}
                              className="px-2.5 py-1 rounded border border-teal-200 bg-white text-[11px] font-semibold text-[#0F766E] cursor-pointer"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteAddress(addr.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 bg-white text-[11px] font-semibold text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                localDelivery.shippingAddress && (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs">
                    <p className="font-semibold text-[#0B1F3A]">
                      {localDelivery.fullName} · {localDelivery.phone}
                    </p>
                    <p className="text-slate-600">
                      {localDelivery.shippingAddress}, {localDelivery.city}, {localDelivery.state}{' '}
                      {localDelivery.postalCode}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        clearDeliveryProfile();
                        setLocalDelivery({
                          fullName: '',
                          email: '',
                          phone: '',
                          shippingAddress: '',
                          city: '',
                          state: '',
                          postalCode: '',
                        });
                        notify('ok', 'Cleared saved device address.');
                      }}
                      className="text-red-600 font-semibold mt-1 cursor-pointer"
                    >
                      Remove Device Address
                    </button>
                  </div>
                )
              )}
            </div>
          )}

          {/* 3. CHANGE PASSWORD */}
          {activeTab === 'password' && (
            <div className="space-y-4 max-w-md">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Change Password</h2>
                <p className="text-xs text-slate-500">
                  Update the password for your email/password customer account.
                </p>
              </div>
              {!user ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  Sign in with your customer account above to manage or reset your password.
                </div>
              ) : !isPasswordAccount ? (
                <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs text-slate-700 space-y-2">
                  <p className="font-semibold text-[#0B1F3A]">
                    Signed in via {getAuthProviderLabel(user)}
                  </p>
                  <p>
                    Your password is managed directly by Google. Password changes inside e MART are
                    only needed for email/password accounts.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Current Password *
                    </label>
                    <input
                      required
                      type="password"
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm New Password *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={confirmNewPwd}
                      onChange={(e) => setConfirmNewPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Updating...' : 'Update Password'}
                    </button>
                    {user.email && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await sendCustomerPasswordReset(user.email || '');
                            notify('ok', 'Password reset email sent.');
                          } catch (err) {
                            notify(
                              'err',
                              err instanceof Error ? err.message : 'Could not send reset email.'
                            );
                          }
                        }}
                        className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Send Reset Email Instead
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* 4. MY ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1F3A]">My Orders</h2>
                  <p className="text-xs text-slate-500">
                    Complete order history including delivered and cancelled orders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('my-orders')}
                  className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  Open Full My Orders
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'All',
                  'Pending',
                  'Order Confirmed',
                  'Processing',
                  'Ready for Pickup',
                  'Shipped',
                  'Out for Delivery',
                  'Delivered',
                  'Cancel Order',
                ].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      orderFilter === st
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {ordersLoading ? (
                <p className="text-xs text-slate-500 py-8 text-center">Loading orders...</p>
              ) : filteredOrders.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No orders found for this filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((ord) => {
                    const st = normalizeOrderStatus(ord.status);
                    return (
                      <div
                        key={ord.accessId}
                        className="p-4 rounded-xl border border-slate-200 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                              {ord.trackingNumber}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatTimestamp(ord.createdAt)} · {ord.paymentMethod} (
                              {ord.paymentStatus.replace(/_/g, ' ')})
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${orderStatusBadge(
                              st
                            )}`}
                          >
                            {st}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          {ord.items.map((i) => `${i.title} × ${i.quantity}`).join(' · ')}
                        </p>
                        {ord.deliveryPartner && (
                          <p className="text-xs text-[#0F766E] font-medium">
                            Courier: {ord.deliveryPartner}
                            {ord.carrierTrackingCode ? ` · Tracking ID: ${ord.carrierTrackingCode}` : ''}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums">
                            {formatMoney(ord.total, paymentSettings.currencySymbol)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onTrackOrder(ord.trackingNumber)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            View Tracking & Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 5. MY RETURNS */}
          {activeTab === 'returns' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1F3A]">My Returns</h2>
                  <p className="text-xs text-slate-500">
                    Returns are eligible within {configSettings.returnWindowHours} hours of delivery
                    for damaged or wrong items.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="px-3.5 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  Request Return via Track Order
                </button>
              </div>
              {returnsLoading ? (
                <p className="text-xs text-slate-500 py-8 text-center">Loading returns...</p>
              ) : returns.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  {user
                    ? 'No return requests submitted from your account yet.'
                    : 'Sign in to sync return requests across devices, or check Track Order with your Order ID.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {returns.map(({ ref, live }) => (
                    <div
                      key={ref.returnId}
                      className="p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="font-mono font-bold text-[#0B1F3A]">{ref.trackingNumber}</p>
                        <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#0F766E] border border-teal-200 font-semibold capitalize">
                          {live?.status || 'requested'}
                        </span>
                      </div>
                      <p className="text-slate-700">
                        <strong>{ref.productTitle || 'Order Item'}</strong> · {ref.reason}
                      </p>
                      {live?.adminNote && (
                        <p className="text-slate-600 bg-slate-50 rounded p-2">
                          Admin note: {live.adminNote}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onTrackOrder(ref.trackingNumber)}
                        className="text-[#0D9488] font-semibold cursor-pointer"
                      >
                        Open Tracking Details →
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. MY REFUNDS */}
          {activeTab === 'refunds' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">My Refunds</h2>
                <p className="text-xs text-slate-500">
                  Track refund review, processing, and completion status for approved returns.
                </p>
              </div>
              {refundEntries.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No refunds in progress or completed yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {refundEntries.map(({ ref, live }) => (
                    <div
                      key={ref.returnId}
                      className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <p className="font-mono font-bold text-[#0B1F3A]">{ref.trackingNumber}</p>
                        <p className="text-slate-600">{ref.productTitle || 'Returned item'}</p>
                        {live?.adminNote && <p className="text-slate-500">{live.adminNote}</p>}
                      </div>
                      <div className="text-right space-y-1">
                        <p className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums">
                          {formatMoney(
                            live?.refundAmount ?? ref.refundAmount ?? 0,
                            paymentSettings.currencySymbol
                          )}
                        </p>
                        <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold capitalize">
                          {live?.refundStatus || 'pending'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 7. PAYMENT HISTORY */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Payment History</h2>
                <p className="text-xs text-slate-500">
                  Payment method and verification status across your synced orders.
                </p>
              </div>
              {orders.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No payment records yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {orders.map((ord) => (
                    <div
                      key={ord.accessId}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs bg-white"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#0B1F3A]">{ord.trackingNumber}</p>
                        <p className="text-slate-500">
                          {formatTimestamp(ord.createdAt)} · {ord.paymentMethod}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-[#0B1F3A] tabular-nums">
                          {formatMoney(ord.total, paymentSettings.currencySymbol)}
                        </p>
                        <p className="capitalize font-semibold text-[#0F766E]">
                          {ord.paymentStatus.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 8. MY WISHLIST */}
          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  My Wishlist ({wishlistProducts.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {user
                    ? 'Synced across all devices you sign into.'
                    : 'Sign in to sync your wishlist across devices.'}
                </p>
              </div>
              {wishlistProducts.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 space-y-3">
                  <p>Your wishlist is empty.</p>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {wishlistProducts.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl border border-slate-200 flex gap-3 items-center"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProduct(p)}
                        className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <ProductImage
                          src={p.images[0]}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-[#0B1F3A] line-clamp-1">
                          {p.title}
                        </p>
                        <p className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                          {formatMoney(p.price, paymentSettings.currencySymbol)}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAddToCart(p, 1)}
                            className="px-2.5 py-1 rounded bg-[#0D9488] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Add to Cart
                          </button>
                          <button
                            type="button"
                            onClick={() => onBuyNow(p, 1)}
                            className="px-2.5 py-1 rounded bg-[#0B1F3A] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Buy Now
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleWishlist(p.id)}
                            className="px-2 py-1 rounded border border-slate-200 text-red-600 text-[11px] font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 9. MY SHOPPING CART */}
          {activeTab === 'cart' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  My Shopping Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
                </h2>
                <p className="text-xs text-slate-500">
                  {user
                    ? 'Synced across your signed-in devices.'
                    : 'Saved on this device. Sign in to sync your cart across devices.'}
                </p>
              </div>
              {cart.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 space-y-3">
                  <p>Your shopping cart is empty.</p>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                  >
                    Start Shopping
                  </button>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {cart.map(({ product, quantity }) => (
                      <div key={product.id} className="p-3.5 flex flex-wrap items-center gap-3">
                        <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <ProductImage
                            src={product.images[0]}
                            alt={product.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-[140px]">
                          <p className="text-sm font-semibold text-[#0B1F3A] line-clamp-1">
                            {product.title}
                          </p>
                          <p className="font-mono text-xs text-slate-600 tabular-nums">
                            {formatMoney(product.price, paymentSettings.currencySymbol)} each
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(product.id, quantity - 1)}
                            className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono text-xs font-semibold w-6 text-center tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(product.id, quantity + 1)}
                            className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCartItem(product.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      Subtotal:{' '}
                      <span className="font-mono tabular-nums">
                        {formatMoney(cartSubtotal, paymentSettings.currencySymbol)}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={onProceedCheckout}
                      className="px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Proceed to Checkout
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 10. NOTIFICATION SETTINGS */}
          {activeTab === 'notifications' && (
            <div className="space-y-4 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Notification Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Manage order, delivery, and offer alerts for your customer account.
                </p>
              </div>
              <div className="space-y-3 text-xs text-slate-700">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={orderAlerts}
                    onChange={(e) => setOrderAlerts(e.target.checked)}
                    className="accent-[#0D9488]"
                  />
                  Order confirmation & seller acceptance updates
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryAlerts}
                    onChange={(e) => setDeliveryAlerts(e.target.checked)}
                    className="accent-[#0D9488]"
                  />
                  Shipping, Out for Delivery & Delivered notifications
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoAlerts}
                    onChange={(e) => setPromoAlerts(e.target.checked)}
                    className="accent-[#0D9488]"
                  />
                  Discounts, coupons & marketplace offer alerts
                </label>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveNotifications()}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Notification Settings'}
              </button>
            </div>
          )}

          {/* 11. LANGUAGE SETTINGS */}
          {activeTab === 'language' && (
            <div className="space-y-4 max-w-xs">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Language Settings</h2>
                <p className="text-xs text-slate-500">
                  Select your preferred customer language.
                </p>
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveLanguage()}
                className="px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Language'}
              </button>
            </div>
          )}

          {/* 12. PRIVACY SETTINGS */}
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Privacy Settings</h2>
                <p className="text-xs text-slate-500">
                  Your personal data is protected and isolated from other shoppers, sellers, and
                  internal records.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200 text-xs text-slate-600 space-y-1.5">
                <p>• Only you can read or edit your customer profile, addresses, and saved order index.</p>
                <p>• Customer accounts cannot access Admin or Seller panels, records, or settings.</p>
                <p>• Your cart and wishlist are strictly isolated to your private account or browser ID.</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExportProfileData}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download My Summary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearLocalDeviceData();
                    onClearLocalCart();
                    setLocalDelivery({
                      fullName: '',
                      email: '',
                      phone: '',
                      shippingAddress: '',
                      city: '',
                      state: '',
                      postalCode: '',
                    });
                    notify('ok', 'Cleared local device cache, cart, and wishlist.');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                >
                  Clear Local Device Data
                </button>
              </div>
            </div>
          )}

          {/* 13. HELP & SUPPORT */}
          {activeTab === 'help' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">Help & Support</h2>
                <p className="text-xs text-slate-500">
                  Contact support or jump straight to order tracking and returns.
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

          {/* 14. ABOUT e MART */}
          {activeTab === 'about' && (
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
                  <strong>Shopping Options:</strong> Guest checkout or synced customer account with
                  Google & Email/Password sign-in.
                </p>
                <p>
                  <strong>Payments:</strong> Dynamic UPI QR with manual verification and Cash on
                  Delivery.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
