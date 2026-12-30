import { Heart, ShoppingCart, Trash2, Zap } from 'lucide-react';
import { formatMoney, MarketplaceSettings, Product } from '../types/marketplace';
import { ProductImage } from './ProductImage';

interface WishlistViewProps {
  products: Product[];
  wishlistIds: string[];
  settings: MarketplaceSettings;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onBrowse: () => void;
}

export function WishlistView({
  products,
  wishlistIds,
  settings,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onBrowse,
}: WishlistViewProps) {
  const saved = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Saved Wishlist</h1>
          <p className="text-sm text-slate-500">
            Stored on this device — no login required.
          </p>
        </div>
        <span className="font-mono text-sm text-slate-500 tabular-nums">
          {saved.length} {saved.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {saved.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Heart className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display font-semibold text-[#0B1F3A] mb-1">No saved items yet</h2>
          <p className="text-sm text-slate-500 mb-5">
            Tap the heart icon on any product to keep it here for later.
          </p>
          <button
            type="button"
            onClick={onBrowse}
            className="px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
          >
            Explore Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {saved.map((product) => {
            const outOfStock = product.stock <= 0;
            return (
              <article
                key={product.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="aspect-[4/3] bg-[#F4F7FA] overflow-hidden cursor-pointer"
                >
                  <ProductImage
                    src={product.images[0]}
                    alt={product.title}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="p-4 flex flex-col flex-1">
                  <p className="text-[11px] text-slate-500 mb-1">{product.categoryName}</p>
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="text-left font-display text-sm font-semibold text-[#0B1F3A] line-clamp-2 hover:text-[#0D9488] mb-2 cursor-pointer"
                  >
                    {product.title}
                  </button>
                  <div className="flex items-baseline gap-2 mb-3 mt-auto">
                    <span className="font-mono text-base font-semibold text-[#0B1F3A] tabular-nums">
                      {formatMoney(product.price, settings.currencySymbol)}
                    </span>
                    {product.mrp > product.price && (
                      <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                        {formatMoney(product.mrp, settings.currencySymbol)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => onAddToCart(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Add
                      </button>
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => onBuyNow(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Buy Now
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(product.id)}
                        aria-label="Remove from wishlist"
                        className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
