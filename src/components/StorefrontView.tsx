import { useMemo, useState } from 'react';
import {
  Briefcase,
  Coffee,
  Footprints,
  Headphones,
  Heart,
  Package,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Star,
  Tag,
  Watch,
  X,
  Zap,
} from 'lucide-react';
import {
  Advertisement,
  Campaign,
  Category,
  formatMoney,
  MarketplaceSettings,
  Product,
  Subcategory,
} from '../types/marketplace';
import { ProductImage } from './ProductImage';

interface StorefrontViewProps {
  products: Product[];
  categories: Category[];
  subcategories?: Subcategory[];
  campaigns: Campaign[];
  ads: Advertisement[];
  settings: MarketplaceSettings;
  searchQuery: string;
  onClearSearch: () => void;
  wishlistIds: string[];
  onToggleWishlist: (id: string) => void;
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  loading: boolean;
  announcement?: string;
}

function CategoryIcon({ name }: { name?: string }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (name) {
    case 'Smartphone':
      return <Smartphone className={cls} />;
    case 'Headphones':
      return <Headphones className={cls} />;
    case 'Watch':
      return <Watch className={cls} />;
    case 'Footprints':
      return <Footprints className={cls} />;
    case 'Coffee':
      return <Coffee className={cls} />;
    case 'Briefcase':
      return <Briefcase className={cls} />;
    default:
      return <Package className={cls} />;
  }
}

export function StorefrontView({
  products,
  categories,
  subcategories = [],
  campaigns,
  ads,
  settings,
  searchQuery,
  onClearSearch,
  wishlistIds,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  loading,
  announcement,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating' | 'discount'>('featured');
  const [maxPrice, setMaxPrice] = useState<number>(100000);
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  const activeCampaigns = useMemo(() => campaigns.filter((c) => c.active), [campaigns]);
  const activeStripAds = useMemo(
    () => ads.filter((a) => a.active && a.placement === 'catalog_strip'),
    [ads]
  );

  const activeSubcategories = useMemo(
    () =>
      selectedCategory === 'all'
        ? []
        : subcategories.filter((s) => s.active && s.categoryId === selectedCategory),
    [subcategories, selectedCategory]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (p.status === 'blocked' || p.status === 'draft' || p.status === 'pending_approval') {
          return false;
        }
        if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
        if (selectedSubcategory !== 'all' && p.subcategoryId !== selectedSubcategory) return false;
        if (q) {
          const hay = `${p.title} ${p.brand || ''} ${p.categoryName} ${p.subcategoryName || ''} ${p.description} ${p.sellerName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (p.price > maxPrice) return false;
        if (p.discountPercent < minDiscount) return false;
        if (inStockOnly && p.stock <= 0) return false;
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'price_asc':
            return a.price - b.price;
          case 'price_desc':
            return b.price - a.price;
          case 'rating':
            return (b.ratingAvg || 0) - (a.ratingAvg || 0);
          case 'discount':
            return (b.discountPercent || 0) - (a.discountPercent || 0);
          default:
            return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        }
      });
  }, [products, selectedCategory, selectedSubcategory, searchQuery, maxPrice, minDiscount, inStockOnly, sortBy]);

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setMaxPrice(100000);
    setMinDiscount(0);
    setInStockOnly(false);
    setSortBy('featured');
    onClearSearch();
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    maxPrice < 100000 ||
    minDiscount > 0 ||
    inStockOnly ||
    searchQuery.trim().length > 0;

  return (
    <div className="bg-[#F4F7FA]">
      {announcement && (
        <div className="bg-[#0F2748] text-white/95 text-xs py-2 px-4 text-center font-medium">
          {announcement}
        </div>
      )}
      {/* Compact Category Bar (No large homepage banner) */}
      <section id="catalog-categories" className="bg-white border-b border-slate-200 scroll-mt-16">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedSubcategory('all');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-[#F4F7FA] text-[#0B1F3A] hover:bg-slate-200/70'
              }`}
            >
              All Categories
            </button>
            {categories
              .filter((c) => c.active)
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setSelectedSubcategory('all');
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-[#F4F7FA] text-[#0B1F3A] hover:bg-slate-200/70'
                  }`}
                >
                  <CategoryIcon name={cat.icon} />
                  {cat.name}
                </button>
              ))}
          </div>

          {activeSubcategories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-3 pt-0.5">
              <button
                type="button"
                onClick={() => setSelectedSubcategory('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSubcategory === 'all'
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All in {categories.find((c) => c.id === selectedCategory)?.name}
              </button>
              {activeSubcategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubcategory(sub.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSubcategory === sub.id
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-6">
        {/* Optional Compact Campaign / Ad Strip (only if admin created one) */}
        {(activeCampaigns.length > 0 || activeStripAds.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            {activeCampaigns.slice(0, 1).map((cmp) => (
              <div
                key={cmp.id}
                className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B1F3A] truncate">{cmp.title}</p>
                  {cmp.subtitle && <p className="text-xs text-slate-600 truncate">{cmp.subtitle}</p>}
                </div>
                {cmp.couponCode && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-teal-200 px-2.5 py-1 rounded shrink-0">
                    <Tag className="w-3 h-3" />
                    {cmp.couponCode}
                  </span>
                )}
              </div>
            ))}
            {activeStripAds.slice(0, 1).map((ad) => (
              <div
                key={ad.id}
                className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500">Sponsored</p>
                  <p className="text-sm font-semibold text-[#0B1F3A] truncate">{ad.title}</p>
                  <p className="text-xs text-slate-600 truncate">{ad.copy}</p>
                </div>
              </div>
            ))}
          </div>
        )}



        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block w-64 shrink-0 bg-white border border-slate-200 rounded-xl p-5 sticky top-20">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Filters</h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-[#0D9488] hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Max Price:{' '}
                  <span className="font-mono text-[#0B1F3A] tabular-nums">
                    {formatMoney(maxPrice, settings.currencySymbol)}
                  </span>
                </label>
                <input
                  type="range"
                  min={500}
                  max={100000}
                  step={500}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="w-full accent-[#0D9488]"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                  <span>{settings.currencySymbol}500</span>
                  <span>{settings.currencySymbol}1,00,000</span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">Minimum Discount</p>
                <div className="space-y-1.5">
                  {[0, 10, 20, 30].map((d) => (
                    <label
                      key={d}
                      className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer hover:text-[#0B1F3A]"
                    >
                      <input
                        type="radio"
                        name="minDiscount"
                        checked={minDiscount === d}
                        onChange={() => setMinDiscount(d)}
                        className="accent-[#0D9488]"
                      />
                      <span>{d === 0 ? 'All items' : `${d}% off or more`}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0D9488]"
                  />
                  <span>In stock only</span>
                </label>
              </div>
            </div>
          </aside>

          {/* Main Catalog Column */}
          <div className="flex-1 min-w-0 w-full">
            {/* Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm min-w-0">
                <h1 className="font-display font-semibold text-[#0B1F3A] truncate">
                  {selectedCategory === 'all'
                    ? 'Marketplace Catalog'
                    : categories.find((c) => c.id === selectedCategory)?.name || 'Products'}
                </h1>
                <span className="text-slate-300">·</span>
                <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                  {filteredProducts.length} items
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#0B1F3A] cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filters
                </button>
                <label className="text-xs text-slate-500 hidden sm:inline" htmlFor="sort-select">
                  Sort:
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="text-xs font-medium text-[#0B1F3A] bg-[#F4F7FA] border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="featured">Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                  <option value="discount">Biggest Discount</option>
                </select>
              </div>
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-slate-100" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 bg-slate-100 rounded w-1/2" />
                      <div className="h-4 bg-slate-100 rounded w-11/12" />
                      <div className="h-4 bg-slate-100 rounded w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="font-display font-semibold text-[#0B1F3A] mb-1">
                  {products.length === 0 ? 'No products published yet' : 'No matching products'}
                </h3>
                <p className="text-sm text-slate-500 mb-4 max-w-md mx-auto">
                  {products.length === 0
                    ? 'Sign in to the Admin dashboard or an approved Seller account to publish real products to the live marketplace catalog.'
                    : 'Try clearing your search term or widening your filter range.'}
                </p>
                {products.length > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-sm font-medium hover:bg-[#132D52] transition-colors cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredProducts.map((product) => {
                  const wishlisted = wishlistIds.includes(product.id);
                  const outOfStock = product.stock <= 0;
                  return (
                    <article
                      key={product.id}
                      className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="relative aspect-[4/3] bg-[#F4F7FA] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="w-full h-full block cursor-pointer focus-visible:outline-none"
                          aria-label={`View ${product.title}`}
                        >
                          <ProductImage
                            src={product.images[0]}
                            alt={product.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(product.id)}
                          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer ${
                            wishlisted ? 'text-red-500' : 'text-slate-400 hover:text-[#0B1F3A]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-red-500' : ''}`} />
                        </button>
                      </div>

                      <div className="p-3.5 sm:p-4 flex flex-col flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                          <span className="truncate">{product.brand || product.categoryName}</span>
                          <span className="inline-flex items-center gap-0.5 font-mono text-[#0B1F3A] tabular-nums shrink-0">
                            <Star className="w-3 h-3 fill-[#D97706] text-[#D97706]" />
                            {(product.ratingAvg || 4.5).toFixed(1)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left font-display text-sm font-semibold text-[#0B1F3A] line-clamp-2 leading-snug hover:text-[#0D9488] transition-colors cursor-pointer mb-2"
                        >
                          {product.title}
                        </button>

                        <div className="mt-auto">
                          <div className="flex flex-wrap items-baseline gap-1.5 mb-1">
                            <span className="font-mono text-base font-semibold text-[#0B1F3A] tabular-nums">
                              {formatMoney(product.price, settings.currencySymbol)}
                            </span>
                            {product.mrp > product.price && (
                              <>
                                <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                                  {formatMoney(product.mrp, settings.currencySymbol)}
                                </span>
                                <span className="text-xs font-semibold text-[#0F766E] tabular-nums">
                                  {product.discountPercent}% off
                                </span>
                              </>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-500 mb-3">
                            {outOfStock
                              ? 'Out of stock'
                              : product.stock <= 10
                              ? `Only ${product.stock} left · ${product.sellerName}`
                              : `In stock · ${product.sellerName}`}
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => onAddToCart(product)}
                              className={`w-full inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                                outOfStock
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-[#0B1F3A] hover:bg-[#132D52] text-white cursor-pointer'
                              }`}
                            >
                              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                              {outOfStock ? 'Unavailable' : 'Add to Cart'}
                            </button>
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => onBuyNow(product)}
                              className={`w-full inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                                outOfStock
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-[#0D9488] hover:bg-[#0F766E] text-white cursor-pointer'
                              }`}
                            >
                              <Zap className="w-3.5 h-3.5 shrink-0" />
                              Buy Now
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
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/45"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl p-5 space-y-5 z-10">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display font-semibold text-[#0B1F3A]">Filter Products</h3>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1.5 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Max Price: {formatMoney(maxPrice, settings.currencySymbol)}
              </label>
              <input
                type="range"
                min={500}
                max={100000}
                step={500}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#0D9488]"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">Discount</p>
              <div className="flex flex-wrap gap-2">
                {[0, 10, 20, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMinDiscount(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      minDiscount === d
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-slate-100 text-[#0B1F3A]'
                    }`}
                  >
                    {d === 0 ? 'All' : `${d}%+`}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-4 h-4 accent-[#0D9488]"
              />
              In stock only
            </label>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={resetFilters}
                className="flex-1 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-[#0B1F3A] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
              >
                Apply ({filteredProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
