import { AppView, BRAND_LOGO_PATH, MarketplaceSettings } from '../types/marketplace';

interface FooterProps {
  settings: MarketplaceSettings;
  onNavigate: (view: AppView) => void;
}

export function Footer({ settings, onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#0B1F3A] text-white/80 mt-16 border-t border-white/10">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3 mb-3">
              <img
                src={BRAND_LOGO_PATH}
                alt="e MART"
                className="w-10 h-10 rounded-lg object-cover bg-white/10"
                referrerPolicy="no-referrer"
              />
              <div>
                <p className="font-display text-xl font-bold text-white leading-tight">
                  e <span className="text-[#14B8A6]">MART</span>
                </p>
                <p className="text-xs text-white/60">Shop Smart, Live Better</p>
              </div>
            </div>
            <p className="text-sm text-white/70 max-w-md leading-relaxed">
              Multi-vendor online marketplace built for fast guest checkout with UPI QR and Cash on
              Delivery, real-time order tracking, and independent verified sellers.
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-white mb-3">Shopping</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('store')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  All Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('my-orders')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  My Orders
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('wishlist')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Saved Wishlist
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Track & Return Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Delivery Profile
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-white mb-3">Account & Partners</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Settings
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('seller')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Sell on e MART
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('delivery-register')}
                  className="hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Become a Delivery Partner
                </button>
              </li>
              <li className="text-white/60 text-xs pt-1">{settings.supportEmail}</li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/55">
          <p>© {new Date().getFullYear()} e MART — Shop Smart, Live Better.</p>
          <p>Guest checkout · UPI Dynamic QR & Cash on Delivery</p>
        </div>
      </div>
    </footer>
  );
}
