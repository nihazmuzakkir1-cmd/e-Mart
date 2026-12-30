import {
  Heart,
  MapPin,
  Menu,
  Package,
  Search,
  Settings,
  ShoppingCart,
  Store,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AppView, BRAND_LOGO_PATH } from '../types/marketplace';

interface HeaderProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  onGoCategories?: () => void;
  onOpenSettings?: () => void;
  showSettings?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
}

export function Header({
  view,
  onNavigate,
  onGoCategories,
  onOpenSettings,
  showSettings = true,
  searchQuery,
  onSearchChange,
  cartCount,
  wishlistCount,
  onOpenCart,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view !== 'store') onNavigate('store');
  };

  const handleCategoriesClick = () => {
    if (onGoCategories) {
      onGoCategories();
    } else {
      onNavigate('store');
    }
    setMobileMenuOpen(false);
  };

  const handleSettingsClick = () => {
    if (onOpenSettings) {
      onOpenSettings();
    } else {
      onNavigate('settings');
    }
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0B1F3A] text-white border-b border-white/10">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6">
        <div className="h-16 flex items-center justify-between gap-3 lg:gap-5">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-lg"
            aria-label="e MART Home"
          >
            <img
              src={BRAND_LOGO_PATH}
              alt="e MART"
              className="w-9 h-9 rounded-lg object-cover bg-white/10 shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="font-display text-xl font-bold tracking-tight text-white">
              e <span className="text-[#14B8A6]">MART</span>
            </span>
          </button>

          {/* Search Bar (Desktop) */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex flex-1 max-w-md xl:max-w-lg items-center bg-white rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-[#14B8A6]"
          >
            <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (view !== 'store') onNavigate('store');
              }}
              placeholder="Search products, brands, categories..."
              aria-label="Search marketplace products"
              className="w-full py-2 px-2.5 text-sm text-[#0B1F3A] placeholder:text-slate-400 bg-transparent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="p-2 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Actions */}
          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-4 shrink-0">
            <button
              type="button"
              onClick={handleCategoriesClick}
              className="inline-flex items-center text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer text-white/85 hover:text-white transition-colors"
            >
              Categories
            </button>

            <button
              type="button"
              onClick={() => onNavigate('my-orders')}
              className={`inline-flex items-center gap-1.5 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                view === 'my-orders' ? 'text-[#14B8A6]' : 'text-white/85 hover:text-white'
              }`}
            >
              <Package className="w-4 h-4" />
              My Orders
            </button>

            <button
              type="button"
              onClick={() => onNavigate('track')}
              className={`inline-flex items-center gap-1.5 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                view === 'track' ? 'text-[#14B8A6]' : 'text-white/85 hover:text-white'
              }`}
            >
              <MapPin className="w-4 h-4" />
              Track
            </button>

            <button
              type="button"
              onClick={() => onNavigate('seller')}
              className={`inline-flex items-center gap-1.5 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                view === 'seller' ? 'text-[#14B8A6]' : 'text-white/85 hover:text-white'
              }`}
            >
              <Store className="w-4 h-4" />
              Seller
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wishlist')}
              className={`relative inline-flex items-center gap-1 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                view === 'wishlist' ? 'text-[#14B8A6]' : 'text-white/85 hover:text-white'
              }`}
              aria-label={`Wishlist (${wishlistCount})`}
              title="Wishlist"
            >
              <Heart className="w-4 h-4" />
              {wishlistCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#14B8A6]">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg cursor-pointer transition-colors ${
                view === 'profile'
                  ? 'bg-white/15 text-[#14B8A6]'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
              aria-label="Profile & Delivery Details"
              title="Profile & Delivery Details"
            >
              <User className="w-4 h-4" />
            </button>

            {showSettings && (
              <button
                type="button"
                onClick={handleSettingsClick}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg cursor-pointer transition-colors ${
                  view === 'settings'
                    ? 'bg-white/15 text-[#14B8A6]'
                    : 'text-white/85 hover:text-white hover:bg-white/10'
                }`}
                aria-label="Settings"
                title="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              Cart
              <span className="font-mono tabular-nums text-xs bg-white/20 px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            </button>
          </nav>

          {/* Mobile Actions */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            {showSettings && (
              <button
                type="button"
                onClick={handleSettingsClick}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-lg cursor-pointer ${
                  view === 'settings' ? 'bg-white/15 text-[#14B8A6]' : 'text-white hover:bg-white/10'
                }`}
                aria-label="Settings"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCart}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#0D9488] text-white cursor-pointer"
              aria-label={`Open cart (${cartCount} items)`}
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#0B1F3A] font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/10 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <form onSubmit={handleSearchSubmit} className="md:hidden pb-3">
          <div className="flex items-center bg-white rounded-lg overflow-hidden">
            <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (view !== 'store') onNavigate('store');
              }}
              placeholder="Search products, brands..."
              className="w-full py-2 px-2.5 text-sm text-[#0B1F3A] placeholder:text-slate-400 bg-transparent focus:outline-none"
            />
          </div>
        </form>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#0F2748] border-t border-white/10 px-4 py-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              onNavigate('store');
              setMobileMenuOpen(false);
            }}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
              view === 'store' ? 'bg-[#0D9488] text-white' : 'text-white/90 hover:bg-white/10'
            }`}
          >
            Home — All Products
          </button>
          <button
            type="button"
            onClick={handleCategoriesClick}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer text-white/90 hover:bg-white/10"
          >
            Categories
          </button>
          {[
            { label: 'My Orders', target: 'my-orders' as AppView },
            { label: `Wishlist (${wishlistCount})`, target: 'wishlist' as AppView },
            { label: 'Track Order', target: 'track' as AppView },
            { label: 'Profile / Delivery Details', target: 'profile' as AppView },
            ...(showSettings ? [{ label: 'Settings', target: 'settings' as AppView }] : []),
            { label: 'Seller Panel', target: 'seller' as AppView },
          ].map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => {
                onNavigate(item.target);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                view === item.target
                  ? 'bg-[#0D9488] text-white'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
