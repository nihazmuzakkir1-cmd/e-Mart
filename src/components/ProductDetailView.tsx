import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import {
  formatMoney,
  formatTimestamp,
  getEffectiveProductStatus,
  MarketplaceSettings,
  Product,
  ProductReview,
} from '../types/marketplace';
import { addProductReview, fetchProductReviews } from '../lib/storefront';
import { ProductImage } from './ProductImage';

interface ProductDetailViewProps {
  product: Product;
  settings: MarketplaceSettings;
  wishlisted: boolean;
  onToggleWishlist: () => void;
  onBack: () => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product, qty: number) => void;
}

export function ProductDetailView({
  product,
  settings,
  wishlisted,
  onToggleWishlist,
  onBack,
  onAddToCart,
  onBuyNow,
}: ProductDetailViewProps) {
  const [selectedImg, setSelectedImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [authorName, setAuthorName] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const status = getEffectiveProductStatus(product);
  const isBlocked = status === 'blocked';
  const isReturnable = product.returnable !== false;

  useEffect(() => {
    setSelectedImg(0);
    setQty(1);
    if (isBlocked) return;
    let mounted = true;
    setLoadingReviews(true);
    fetchProductReviews(product.id)
      .then((list) => {
        if (mounted) setReviews(list);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingReviews(false);
      });
    return () => {
      mounted = false;
    };
  }, [product.id, isBlocked]);

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?product=${encodeURIComponent(
      product.id
    )}`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  if (isBlocked) {
    return (
      <div className="max-w-2xl mx-auto px-4 lg:px-6 py-10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <div className="bg-white border-2 border-red-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#0B1F3A]">
                This Product Has Been Blocked
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                For shopper safety, e MART has temporarily removed this listing from purchase and search.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-red-50 border border-red-200 p-4 space-y-1.5 text-sm text-red-900">
            <p className="text-xs font-bold uppercase tracking-wide text-red-700">
              Admin-Provided Block Reason
            </p>
            <p className="font-semibold">
              {product.blockReason || 'Policy violation'}
            </p>
            {product.blockNote && (
              <p className="text-xs text-red-800 leading-relaxed">{product.blockNote}</p>
            )}
            {product.blockedAt != null && (
              <p className="text-[11px] text-red-700 pt-1">
                Blocked on {formatTimestamp(product.blockedAt)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F4F7FA] border border-slate-200">
            <div className="w-16 h-16 rounded-md overflow-hidden bg-slate-200 shrink-0 opacity-60">
              <ProductImage
                src={product.images[0] || ''}
                alt={product.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-[#0B1F3A] truncate">
                {product.title}
              </p>
              <p className="text-xs text-slate-500">
                Seller: {product.sellerName} · Currently unavailable for purchase
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-sm font-semibold cursor-pointer"
          >
            Browse Safe Marketplace Products
          </button>
        </div>
      </div>
    );
  }

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authorName.trim().length < 2 || comment.trim().length < 3) {
      setReviewMsg('Please enter your name and review comment.');
      return;
    }
    setSubmittingReview(true);
    setReviewMsg('');
    try {
      await addProductReview(product.id, { authorName, rating, title, comment });
      const fresh = await fetchProductReviews(product.id);
      setReviews(fresh);
      setAuthorName('');
      setTitle('');
      setComment('');
      setRating(5);
      setReviewMsg('Review submitted. Thank you for sharing your feedback.');
    } catch {
      setReviewMsg('Could not submit review right now. Please try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const outOfStock = product.stock <= 0;
  const images = product.images.length > 0 ? product.images : [''];
  const avgRating =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : product.ratingAvg || 4.7;

  return (
    <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-6">
      <div className="flex items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to catalog
        </button>
        <button
          type="button"
          onClick={handleCopyShareLink}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0B1F3A] hover:border-[#0D9488] cursor-pointer"
        >
          {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0D9488]" /> : <Share2 className="w-3.5 h-3.5" />}
          {copiedLink ? 'Link Copied' : 'Share Link'}
        </button>
      </div>

      {/* Main Split PDP */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F7FA] border border-slate-100">
            <ProductImage
              src={images[selectedImg]}
              alt={product.title}
              className="w-full h-full object-cover"
            />
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2.5">
              {images.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setSelectedImg(i)}
                  className={`aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer transition-colors ${
                    selectedImg === i ? 'border-[#0D9488]' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <ProductImage
                    src={img}
                    alt={`${product.title} ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Module */}
        <div className="lg:col-span-6 flex flex-col">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>{product.categoryName}</span>
            {product.subcategoryName && (
              <>
                <span>›</span>
                <span>{product.subcategoryName}</span>
              </>
            )}
            {product.brand && (
              <>
                <span>·</span>
                <span>{product.brand}</span>
              </>
            )}
            {product.sku && (
              <>
                <span>·</span>
                <span className="font-mono">{product.sku}</span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl lg:text-3xl font-bold text-[#0B1F3A] leading-tight mb-3">
            {product.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 mb-5 pb-5 border-b border-slate-100">
            <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
              <Star className="w-4 h-4 fill-[#D97706] text-[#D97706]" />
              {avgRating.toFixed(1)}
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-sm text-slate-600 tabular-nums">
              {reviews.length} customer {reviews.length === 1 ? 'review' : 'reviews'}
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1 text-sm text-slate-600">
              <Store className="w-3.5 h-3.5 text-[#0D9488]" />
              {product.sellerName}
            </span>
          </div>

          <div className="mb-5">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
                {formatMoney(product.price, settings.currencySymbol)}
              </span>
              {product.mrp > product.price && (
                <>
                  <span className="font-mono text-base text-slate-400 line-through tabular-nums">
                    {formatMoney(product.mrp, settings.currencySymbol)}
                  </span>
                  <span className="text-sm font-semibold text-[#0F766E] tabular-nums">
                    Save {product.discountPercent}%
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Exclusive of {settings.vatRate}% VAT calculated at checkout.
            </p>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed mb-5">{product.description}</p>

          {/* Product Attributes */}
          {product.attributes && product.attributes.length > 0 && (
            <div className="mb-5 border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-[#0B1F3A]">
                Specifications
              </div>
              <dl className="divide-y divide-slate-100 text-xs">
                {product.attributes.map((attr, idx) => (
                  <div key={`${attr.key}-${idx}`} className="grid grid-cols-2 px-3.5 py-2">
                    <dt className="text-slate-500 font-medium">{attr.key}</dt>
                    <dd className="text-[#0B1F3A] font-semibold">{attr.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {/* Return Policy Callout */}
          <div
            className={`mb-5 rounded-lg p-3 border text-xs flex items-start gap-2.5 ${
              isReturnable
                ? 'bg-[#F0FDFA] border-teal-200 text-[#0F766E]'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {isReturnable ? 'Returnable within 24 hours of delivery' : 'No Return Available'}
              </p>
              <p className="mt-0.5">
                {isReturnable
                  ? product.returnPolicyNote ||
                    'Eligible only for damaged or wrong product delivered with photo evidence.'
                  : product.returnPolicyNote || 'This item is marked non-returnable by the seller.'}
              </p>
            </div>
          </div>

          {/* Availability & Quantity */}
          <div className="flex flex-wrap items-center gap-4 mb-6">
            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <span
              className={`text-sm font-medium ${
                outOfStock ? 'text-red-600' : 'text-[#0F766E]'
              }`}
            >
              {outOfStock ? 'Currently out of stock' : `${product.stock} units in stock`}
            </span>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onAddToCart(product, qty)}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white font-display font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              Add to Cart
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onBuyNow(product, qty)}
              className="flex-1 py-3 px-5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-display font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              Buy Now (Guest Checkout)
            </button>
            <button
              type="button"
              onClick={onToggleWishlist}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className={`w-12 h-12 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                wishlisted
                  ? 'border-red-200 bg-red-50 text-red-500'
                  : 'border-slate-200 text-slate-500 hover:border-slate-300'
              }`}
            >
              <Heart className={`w-5 h-5 ${wishlisted ? 'fill-red-500' : ''}`} />
            </button>
          </div>

          {/* Service Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-5 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <Truck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <span>
                Free delivery over{' '}
                {formatMoney(settings.freeShippingThreshold, settings.currencySymbol)}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <span>Verified UPI QR & Cash on Delivery</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-8 bg-white border border-slate-200 rounded-xl p-5 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5">
          <h2 className="font-display text-xl font-semibold text-[#0B1F3A] mb-1">
            Customer Reviews
          </h2>
          <p className="text-sm text-slate-500 mb-5">
            Share your experience — no account required.
          </p>

          <form onSubmit={handleSubmitReview} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Your Name</label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g., Arjun Nair"
                maxLength={80}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Rating</label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating
                          ? 'fill-[#D97706] text-[#D97706]'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Headline (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summary of your experience"
                maxLength={120}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Review</label>
              <textarea
                required
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How is the build quality, value, and delivery?"
                maxLength={1000}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submittingReview ? 'Submitting...' : 'Post Review'}
            </button>

            {reviewMsg && <p className="text-xs text-[#0F766E] font-medium">{reviewMsg}</p>}
          </form>
        </div>

        <div className="lg:col-span-7 divide-y divide-slate-100">
          {loadingReviews ? (
            <p className="text-sm text-slate-500 py-6">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No reviews yet. Be the first shopper to review this product.
            </div>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="py-4 first:pt-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#0B1F3A]">{rev.authorName}</span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-mono text-[#D97706]">
                      <Star className="w-3.5 h-3.5 fill-[#D97706]" />
                      {rev.rating}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">{formatTimestamp(rev.createdAt)}</span>
                </div>
                {rev.title && (
                  <p className="text-sm font-semibold text-[#0B1F3A] mb-0.5">{rev.title}</p>
                )}
                <p className="text-sm text-slate-600 leading-relaxed">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
