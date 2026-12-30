import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, testConnection } from './lib/firebase';
import {
  fetchActiveProducts,
  fetchAdminPaymentSettings,
  fetchAdvertisements,
  fetchCampaigns,
  fetchCategories,
} from './lib/storefront';
import { fetchProductById, fetchSubcategories } from './lib/marketplaceOps';
import {
  clearCartDb,
  fetchMarketplaceConfig,
  getOrCreateCartId,
  loadCartFromDb,
  removeCartItemDb,
  upsertCartItemDb,
} from './lib/cartAndOrders';
import {
  AdminPaymentSettings,
  Advertisement,
  AppView,
  Campaign,
  CartItem,
  Category,
  CustomerAddress,
  DEFAULT_CONFIG_SETTINGS,
  DEFAULT_SETTINGS,
  MarketplaceConfigSettings,
  Product,
  Subcategory,
} from './types/marketplace';
import {
  fetchCustomerAddresses,
  mergeCartItemsOnLogin,
  mergeWishlistOnLogin,
  recordCustomerOrderRef,
  signInWithGoogleCredentialAuto,
  syncCustomerWishlist,
} from './lib/customerAccount';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { StorefrontView } from './components/StorefrontView';
import { ProductDetailView } from './components/ProductDetailView';
import { WishlistView } from './components/WishlistView';
import { CheckoutView } from './components/CheckoutView';
import { TrackOrderView } from './components/TrackOrderView';
import { MyOrdersView } from './components/MyOrdersView';
import { SettingsSectionId, SettingsView } from './components/SettingsView';
import { CustomerSettingsTab, CustomerSettingsView } from './components/CustomerSettingsView';
import {
  ADMIN_IDLE_TIMEOUT_MS,
  clearAdminUrl,
  createAdminSession,
  isAdminRouteRequested,
  revokeAdminSession,
  signOutAdmin,
  touchAdminSession,
  validateAdminSession,
  verifyAdminAccess,
} from './lib/adminAuth';
import { PrivateAdminGate } from './components/PrivateAdminGate';
import { SellerPanel } from './components/SellerPanel';
import { AdminDashboard } from './components/AdminDashboard';
import { DeliveryRegistrationView } from './components/DeliveryRegistrationView';
import { DeliveryPartnerApp } from './components/DeliveryPartnerApp';
import { isDeliveryAppRoute, isDeliveryRegisterRoute } from './lib/deliveryService';

const CART_KEY = 'emart_cart_v1';
const WISHLIST_KEY = 'emart_wishlist_v1';
const TRACKING_KEY = 'emart_recent_tracking_v1';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('store');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [directProduct, setDirectProduct] = useState<Product | null>(null);
  const [trackCode, setTrackCode] = useState<string>('');
  const [initialOrderToken, setInitialOrderToken] = useState<string>('');
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('account');
  const [customerSettingsTab, setCustomerSettingsTab] = useState<CustomerSettingsTab>('profile');
  const [settingsOrigin, setSettingsOrigin] = useState<'customer' | 'admin'>('customer');
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [settings, setSettings] = useState<AdminPaymentSettings>(DEFAULT_SETTINGS);
  const [configSettings, setConfigSettings] = useState<MarketplaceConfigSettings>(
    DEFAULT_CONFIG_SETTINGS
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>(CART_KEY, []));
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStorage<string[]>(WISHLIST_KEY, [])
  );
  const [recentTrackingCodes, setRecentTrackingCodes] = useState<string[]>(() =>
    readStorage<string[]>(TRACKING_KEY, [])
  );

  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);
  const [adminSessionId, setAdminSessionId] = useState<string | null>(null);
  const adminSessionIdRef = useRef<string | null>(null);
  const lastAdminActivityRef = useRef<number>(Date.now());
  const pendingAdminRouteRef = useRef<boolean>(isAdminRouteRequested());

  useEffect(() => {
    adminSessionIdRef.current = adminSessionId;
  }, [adminSessionId]);

  const cartId = useMemo(() => getOrCreateCartId(user?.uid), [user?.uid]);
  const lastLoadedCartIdRef = useRef<string>('');
  const lastSyncedUidRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // Load & merge isolated Firestore cart on mount or user switch
  useEffect(() => {
    if (authLoading) return;
    if (lastLoadedCartIdRef.current === cartId) return;
    lastLoadedCartIdRef.current = cartId;

    let cancelled = false;
    void loadCartFromDb(cartId).then(async (remoteItems) => {
      if (cancelled) return;
      if (user) {
        const merged = await mergeCartItemsOnLogin(user.uid, cart, remoteItems);
        if (!cancelled) setCart(merged);
      } else if (remoteItems.length > 0) {
        setCart(remoteItems);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cartId, authLoading, user]);

  // Sync customer wishlist & saved delivery addresses across devices on sign-in
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      lastSyncedUidRef.current = '';
      setCustomerAddresses([]);
      return;
    }
    if (lastSyncedUidRef.current === user.uid) return;
    lastSyncedUidRef.current = user.uid;

    let cancelled = false;
    void Promise.all([
      mergeWishlistOnLogin(user, wishlistIds),
      fetchCustomerAddresses(user.uid),
    ]).then(([mergedWish, addrs]) => {
      if (cancelled) return;
      setWishlistIds(mergedWish);
      setCustomerAddresses(addrs);
    });
    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [s, cfg, cats, subs, prods, camps, advs] = await Promise.all([
        fetchAdminPaymentSettings(),
        fetchMarketplaceConfig(),
        fetchCategories(),
        fetchSubcategories().catch(() => []),
        fetchActiveProducts(),
        fetchCampaigns(),
        fetchAdvertisements(),
      ]);
      setSettings(s);
      setConfigSettings(cfg);
      setCategories(cats);
      setSubcategories(subs);
      setProducts(prods);
      setCampaigns(camps);
      setAds(advs);
    } catch {
      // keep resilient empty state on transient failure
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Support direct links: standalone delivery partner app, delivery registration, private admin route, ?product=<id>, ?track=<code>, ?order=<code>&token=<accessId>
  useEffect(() => {
    if (isDeliveryAppRoute()) {
      setView('delivery-app');
      return;
    }
    if (isDeliveryRegisterRoute()) {
      setView('delivery-register');
      return;
    }
    if (isAdminRouteRequested()) {
      pendingAdminRouteRef.current = true;
      setView('admin');
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const prodId = params.get('product');
    const trk = params.get('track');
    const orderToken = params.get('token');
    const orderCode = params.get('order');
    if (orderToken) {
      setInitialOrderToken(orderToken);
      setView('my-orders');
    } else if (trk || orderCode) {
      setTrackCode((trk || orderCode || '').toUpperCase());
      setView('track');
    } else if (prodId) {
      setSelectedProductId(prodId);
      setView('product');
      void fetchProductById(prodId).then((p) => {
        if (p) setDirectProduct(p);
      });
    }
  }, []);

  // Backend-enforced Admin RBAC verification whenever auth state or admin route changes.
  // Never trusts frontend email comparisons; checks Firestore server rules directly.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    if (!user) {
      setIsVerifiedAdmin(false);
      setAdminCheckLoading(false);
      if (adminSessionIdRef.current) {
        void revokeAdminSession(adminSessionIdRef.current);
        setAdminSessionId(null);
      }
      if (settingsOrigin === 'admin' && view === 'settings') {
        setSettingsOrigin('customer');
        setView('store');
      }
      return;
    }

    // Only hit the backend verification probe when on a private admin route or already holding an admin session
    const shouldVerifyAdmin =
      view === 'admin' ||
      pendingAdminRouteRef.current ||
      (view === 'settings' && settingsOrigin === 'admin') ||
      Boolean(adminSessionIdRef.current);

    if (!shouldVerifyAdmin) return;

    setAdminCheckLoading(true);
    void verifyAdminAccess(user).then(async (allowed) => {
      if (cancelled) return;
      if (allowed) {
        setIsVerifiedAdmin(true);
        lastAdminActivityRef.current = Date.now();
        if (!adminSessionIdRef.current) {
          const sid = await createAdminSession(user);
          if (!cancelled) setAdminSessionId(sid);
        }
        if (pendingAdminRouteRef.current) {
          pendingAdminRouteRef.current = false;
          setView('admin');
        }
      } else {
        setIsVerifiedAdmin(false);
        if (adminSessionIdRef.current) {
          await revokeAdminSession(adminSessionIdRef.current);
          if (!cancelled) setAdminSessionId(null);
        }
        // Customer or Seller tried to open an Admin URL directly — deny & redirect safely!
        if (view === 'admin' || pendingAdminRouteRef.current || (view === 'settings' && settingsOrigin === 'admin')) {
          pendingAdminRouteRef.current = false;
          setSettingsOrigin('customer');
          clearAdminUrl();
          setView('store');
          showToast('Access denied. Redirected to home.');
        }
      }
      if (!cancelled) setAdminCheckLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, view, settingsOrigin, showToast]);

  // Protected Admin session idle timeout (30 min) + periodic backend validation (5 min)
  useEffect(() => {
    if (!isVerifiedAdmin || !user) return;
    lastAdminActivityRef.current = Date.now();

    const markActivity = () => {
      lastAdminActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });

    const intervalId = window.setInterval(async () => {
      const idleMs = Date.now() - lastAdminActivityRef.current;
      if (idleMs >= ADMIN_IDLE_TIMEOUT_MS) {
        const sid = adminSessionIdRef.current;
        setIsVerifiedAdmin(false);
        setAdminSessionId(null);
        setSettingsOrigin('customer');
        clearAdminUrl();
        setView('store');
        await signOutAdmin(sid);
        showToast('Session expired for security. Please sign in again.');
        return;
      }
      const sid = adminSessionIdRef.current;
      if (sid) {
        const [roleStillValid, sessionStillValid] = await Promise.all([
          verifyAdminAccess(user),
          validateAdminSession(sid),
        ]);
        if (!roleStillValid || !sessionStillValid) {
          setIsVerifiedAdmin(false);
          setAdminSessionId(null);
          setSettingsOrigin('customer');
          clearAdminUrl();
          setView('store');
          await signOutAdmin(sid);
          showToast('Session ended. Please sign in again.');
          return;
        }
        void touchAdminSession(sid);
      }
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', markActivity);
      window.clearInterval(intervalId);
    };
  }, [isVerifiedAdmin, user, showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(TRACKING_KEY, JSON.stringify(recentTrackingCodes));
    } catch {
      // ignore
    }
  }, [recentTrackingCodes]);

  const selectedProduct = useMemo(() => {
    if (directProduct && directProduct.id === selectedProductId) return directProduct;
    return products.find((p) => p.id === selectedProductId) || null;
  }, [products, selectedProductId, directProduct]);

  const navigate = useCallback(
    (next: AppView) => {
      // Never allow unauthorized users to switch into the admin view
      if (next === 'admin' && !isVerifiedAdmin) {
        clearAdminUrl();
        setView('store');
        showToast('Access denied. Redirected to home.');
        return;
      }
      if (next !== 'admin' && next !== 'settings' && isAdminRouteRequested()) {
        clearAdminUrl();
      }
      setView(next);
      if (next !== 'product') {
        setDirectProduct(null);
      }
      if (next !== 'checkout') {
        setBuyNowItem(null);
      }
      if (next === 'profile') {
        setSettingsOrigin('customer');
        setCustomerSettingsTab('profile');
      }
      if (next === 'settings') {
        setSettingsOrigin('customer');
        setCustomerSettingsTab('profile');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isVerifiedAdmin, showToast]
  );

  const handleGoCategories = useCallback(() => {
    setView('store');
    window.setTimeout(() => {
      const el = document.getElementById('catalog-categories');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  }, []);

  const handleOpenCustomerSettings = useCallback((tab: CustomerSettingsTab = 'profile') => {
    setSettingsOrigin('customer');
    setCustomerSettingsTab(tab);
    setView('settings');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenAdminSettings = useCallback(
    (section: SettingsSectionId = 'website') => {
      if (!isVerifiedAdmin) {
        clearAdminUrl();
        setView('store');
        showToast('Access denied. Redirected to home.');
        return;
      }
      setSettingsOrigin('admin');
      setSettingsSection(section);
      setView('settings');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isVerifiedAdmin, showToast]
  );

  const handleToggleWishlist = (id: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
      if (user) {
        void syncCustomerWishlist(user.uid, next);
      }
      return next;
    });
  };

  const handleAddToCart = (product: Product, qty = 1) => {
    const safeAdd = Math.max(1, qty);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      const nextQty = existing
        ? Math.min(product.stock || 99, existing.quantity + safeAdd)
        : Math.min(product.stock || 99, safeAdd);
      const next = existing
        ? prev.map((i) => (i.product.id === product.id ? { ...i, quantity: nextQty } : i))
        : [...prev, { product, quantity: nextQty }];
      const totalCount = next.reduce((s, i) => s + i.quantity, 0);
      void upsertCartItemDb(cartId, product, nextQty, totalCount, user?.uid);
      return next;
    });
    showToast('Added to cart');
  };

  const handleBuyNow = (product: Product, qty = 1) => {
    const safeQty = Math.max(1, Math.min(product.stock || 99, qty));
    setBuyNowItem({ product, quantity: safeQty });
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateQty = (productId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) {
        const next = prev.filter((i) => i.product.id !== productId);
        const totalCount = next.reduce((s, i) => s + i.quantity, 0);
        void removeCartItemDb(cartId, productId, totalCount, user?.uid);
        return next;
      }
      const target = prev.find((i) => i.product.id === productId);
      const clampedQty = Math.min(target?.product.stock || 99, qty);
      const next = prev.map((i) =>
        i.product.id === productId ? { ...i, quantity: clampedQty } : i
      );
      if (target) {
        const totalCount = next.reduce((s, i) => s + i.quantity, 0);
        void upsertCartItemDb(cartId, target.product, clampedQty, totalCount, user?.uid);
      }
      return next;
    });
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => {
      const next = prev.filter((i) => i.product.id !== productId);
      const totalCount = next.reduce((s, i) => s + i.quantity, 0);
      void removeCartItemDb(cartId, productId, totalCount, user?.uid);
      return next;
    });
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogleCredentialAuto();
      showToast('Signed in successfully');
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : 'Sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out');
  };

  const handleAdminSignOut = async () => {
    const sid = adminSessionIdRef.current;
    setIsVerifiedAdmin(false);
    setAdminSessionId(null);
    setSettingsOrigin('customer');
    pendingAdminRouteRef.current = false;
    await signOutAdmin(sid);
    clearAdminUrl();
    setView('store');
    showToast('Signed out securely');
  };

  const handleAdminAuthorized = async (authorizedUser: User) => {
    const stillValid = await verifyAdminAccess(authorizedUser);
    if (!stillValid) {
      pendingAdminRouteRef.current = false;
      clearAdminUrl();
      setView('store');
      showToast('Access denied. Redirected to home.');
      return;
    }
    if (!adminSessionIdRef.current) {
      const sid = await createAdminSession(authorizedUser);
      adminSessionIdRef.current = sid;
      setAdminSessionId(sid);
    }
    setIsVerifiedAdmin(true);
    pendingAdminRouteRef.current = false;
    lastAdminActivityRef.current = Date.now();
    setView('admin');
  };

  const handleUnauthorizedAdminRedirect = (msg?: string) => {
    pendingAdminRouteRef.current = false;
    setSettingsOrigin('customer');
    clearAdminUrl();
    setView('store');
    if (msg) showToast(msg);
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const checkoutItems = buyNowItem ? [buyNowItem] : cart;

  // Completely separate standalone shell for the e MART Delivery Partner App
  if (view === 'delivery-app') {
    return (
      <ErrorBoundary>
        <DeliveryPartnerApp
          user={user}
          authLoading={authLoading}
          currencySymbol={settings.currencySymbol}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F4F7FA]">
        <Header
          view={view}
          onNavigate={navigate}
          onGoCategories={handleGoCategories}
          onOpenSettings={view === 'seller' ? undefined : () => handleOpenCustomerSettings('profile')}
          showSettings={view !== 'seller'}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          cartCount={cartCount}
          wishlistCount={wishlistIds.length}
          onOpenCart={() => setCartOpen(true)}
        />

        {configSettings.maintenanceMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-medium text-amber-800">
            Marketplace notice: scheduled updates are in progress — existing orders and tracking
            remain active.
          </div>
        )}

        <main className="flex-1">
          {view === 'store' && (
            <StorefrontView
              products={products}
              categories={categories}
              subcategories={subcategories}
              campaigns={campaigns}
              ads={ads}
              settings={settings}
              announcement={configSettings.announcement}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onBuyNow={(p) => handleBuyNow(p, 1)}
              onSelectProduct={(p) => {
                setDirectProduct(null);
                setSelectedProductId(p.id);
                navigate('product');
              }}
              loading={catalogLoading}
            />
          )}

          {view === 'product' && selectedProduct && (
            <ProductDetailView
              product={selectedProduct}
              settings={settings}
              wishlisted={wishlistIds.includes(selectedProduct.id)}
              onToggleWishlist={() => handleToggleWishlist(selectedProduct.id)}
              onBack={() => navigate('store')}
              onAddToCart={handleAddToCart}
              onBuyNow={(p, q) => handleBuyNow(p, q)}
            />
          )}

          {view === 'product' && !selectedProduct && (
            <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
              <p className="font-display text-lg font-semibold text-[#0B1F3A]">
                {catalogLoading ? 'Loading product...' : 'Product not available'}
              </p>
              <p className="text-sm text-slate-500">
                {catalogLoading
                  ? 'Checking product details and availability.'
                  : 'This listing may have been removed or is currently unavailable.'}
              </p>
              {!catalogLoading && (
                <button
                  type="button"
                  onClick={() => navigate('store')}
                  className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
                >
                  Back to Home
                </button>
              )}
            </div>
          )}

          {view === 'wishlist' && (
            <WishlistView
              products={products}
              wishlistIds={wishlistIds}
              settings={settings}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onBuyNow={(p) => handleBuyNow(p, 1)}
              onSelectProduct={(p) => {
                setSelectedProductId(p.id);
                navigate('product');
              }}
              onBrowse={() => navigate('store')}
            />
          )}

          {view === 'checkout' && (
            <CheckoutView
              items={checkoutItems}
              settings={settings}
              savedAddresses={customerAddresses}
              customerEmailDefault={user?.email || ''}
              isBuyNow={Boolean(buyNowItem)}
              orderPrefix={configSettings.orderPrefix}
              onBack={() => navigate('store')}
              onOrderSuccess={(payload) => {
                if (buyNowItem) {
                  // Only clear the direct Buy Now item; preserve the regular cart!
                  setBuyNowItem(null);
                } else {
                  setCart([]);
                  void clearCartDb(cartId, user?.uid);
                }
                if (user) {
                  void recordCustomerOrderRef(user.uid, {
                    orderId: payload.orderId,
                    trackingNumber: payload.trackingNumber,
                    accessId: payload.accessId,
                    paymentMethod: payload.paymentMethod,
                    paymentStatus: payload.paymentStatus,
                    total: payload.total,
                    itemCount: payload.itemCount,
                    itemsSummary: payload.itemsSummary,
                  });
                }
                setRecentTrackingCodes((prev) =>
                  [payload.trackingNumber, ...prev.filter((c) => c !== payload.trackingNumber)].slice(0, 10)
                );
              }}
              onTrackOrder={(trackingNumber) => {
                setTrackCode(trackingNumber);
                navigate('track');
              }}
              onOpenMyOrders={() => navigate('my-orders')}
            />
          )}

          {view === 'my-orders' && (
            <MyOrdersView
              settings={settings}
              user={user}
              allowCustomerCancel={configSettings.allowCustomerCancelBeforeShipment}
              initialOrderToken={initialOrderToken}
              onBackHome={() => navigate('store')}
              onTrackOrder={(trackingNumber) => {
                setTrackCode(trackingNumber);
                navigate('track');
              }}
            />
          )}

          {view === 'track' && (
            <TrackOrderView
              initialCode={trackCode}
              recentCodes={recentTrackingCodes}
              settings={settings}
              user={user}
              onBackHome={() => navigate('store')}
            />
          )}

          {view === 'settings' && settingsOrigin === 'admin' && isVerifiedAdmin ? (
            <SettingsView
              user={user}
              isVerifiedAdmin={isVerifiedAdmin}
              authLoading={authLoading || adminCheckLoading}
              onSignIn={handleSignIn}
              onSignOut={handleAdminSignOut}
              paymentSettings={settings}
              configSettings={configSettings}
              onPaymentSettingsSaved={(next) => {
                setSettings(next);
                void loadCatalog();
              }}
              onConfigSettingsSaved={(next) => {
                setConfigSettings(next);
              }}
              onBackHome={() => navigate('admin')}
              onNavigate={navigate}
              initialSection={settingsSection}
              onClearLocalCart={() => {
                setCart([]);
                setWishlistIds([]);
                void clearCartDb(cartId, user?.uid);
              }}
            />
          ) : (
            (view === 'settings' || view === 'profile') && (
              <CustomerSettingsView
                user={user}
                authLoading={authLoading}
                paymentSettings={settings}
                configSettings={configSettings}
                products={products}
                cart={cart}
                wishlistIds={wishlistIds}
                initialTab={customerSettingsTab}
                onBackHome={() => navigate('store')}
                onNavigate={navigate}
                onTrackOrder={(trackingNumber) => {
                  setTrackCode(trackingNumber);
                  navigate('track');
                }}
                onToggleWishlist={handleToggleWishlist}
                onAddToCart={(p, q) => handleAddToCart(p, q ?? 1)}
                onBuyNow={(p, q) => handleBuyNow(p, q ?? 1)}
                onUpdateCartQty={handleUpdateQty}
                onRemoveCartItem={handleRemoveCartItem}
                onProceedCheckout={() => {
                  setBuyNowItem(null);
                  navigate('checkout');
                }}
                onSelectProduct={(p) => {
                  setDirectProduct(null);
                  setSelectedProductId(p.id);
                  navigate('product');
                }}
                onClearLocalCart={() => {
                  setCart([]);
                  setWishlistIds([]);
                  void clearCartDb(cartId, user?.uid);
                }}
                onAddressesChanged={setCustomerAddresses}
                onToast={showToast}
              />
            )
          )}

          {view === 'seller' && (
            <SellerPanel
              user={user}
              authLoading={authLoading}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              categories={categories}
              subcategories={subcategories}
              settings={settings}
              onCatalogMutated={loadCatalog}
              onBackHome={() => navigate('store')}
            />
          )}

          {view === 'delivery-register' && (
            <DeliveryRegistrationView
              user={user}
              onBackHome={() => navigate('store')}
              onOpenDeliveryApp={() => {
                window.history.pushState({}, '', '/delivery-partner');
                setView('delivery-app');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {view === 'admin' &&
            (authLoading || adminCheckLoading ? (
              <div className="max-w-lg mx-auto px-4 py-20 text-center text-sm text-slate-500">
                Verifying permissions...
              </div>
            ) : isVerifiedAdmin && user ? (
              <AdminDashboard
                user={user}
                isVerifiedAdmin={isVerifiedAdmin}
                authLoading={authLoading || adminCheckLoading}
                onSignOut={handleAdminSignOut}
                settings={settings}
                onSettingsUpdated={(next) => {
                  setSettings(next);
                  void loadCatalog();
                }}
                onCatalogMutated={loadCatalog}
                onBackHome={() => navigate('store')}
                onOpenSettings={() => handleOpenAdminSettings('website')}
              />
            ) : !user ? (
              <PrivateAdminGate
                onAuthorized={handleAdminAuthorized}
                onUnauthorizedRedirect={handleUnauthorizedAdminRedirect}
              />
            ) : null)}
        </main>

        <Footer settings={settings} onNavigate={navigate} />

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cart}
          settings={settings}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemoveCartItem}
          onCheckout={() => {
            setBuyNowItem(null);
            setCartOpen(false);
            navigate('checkout');
          }}
        />

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold shadow-lg">
            {toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
