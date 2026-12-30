import { useMemo, useState } from 'react';
import { AlertTriangle, ImagePlus, Plus, RotateCcw, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  Category,
  compressUploadFile,
  isSafeImageUrl,
  LIMITS,
  Product,
  ProductAttribute,
  ProductStatus,
  Subcategory,
} from '../types/marketplace';
import {
  CATEGORY_ATTRIBUTE_HINTS,
  DEFAULT_CATEGORY_SUGGESTIONS,
  DEFAULT_SUBCATEGORY_SUGGESTIONS,
  STUDIO_GALLERY_CHOICES,
} from '../data/seedCatalog';
import { ProductImage } from './ProductImage';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  initialProduct?: Product | null;
  categories: Category[];
  subcategories?: Subcategory[];
  sellerId: string;
  sellerName: string;
  isAdmin?: boolean;
  onSave: (payload: {
    id?: string;
    sellerId: string;
    sellerName: string;
    title: string;
    description: string;
    brand: string;
    categoryId: string;
    categoryName: string;
    subcategoryId: string;
    subcategoryName: string;
    attributes: ProductAttribute[];
    sku: string;
    price: number;
    mrp: number;
    stock: number;
    images: string[];
    returnable: boolean;
    returnPolicyNote: string;
    status?: ProductStatus;
    featured: boolean;
    active: boolean;
    ratingAvg?: number;
    reviewCount?: number;
    unitsSold?: number;
  }) => Promise<void>;
}

export function ProductFormModal({
  open,
  onClose,
  initialProduct,
  categories,
  subcategories = [],
  sellerId,
  sellerName,
  isAdmin = false,
  onSave,
}: ProductFormModalProps) {
  const categoryOptions = categories.length > 0 ? categories : DEFAULT_CATEGORY_SUGGESTIONS;
  const subSource = subcategories.length > 0 ? subcategories : DEFAULT_SUBCATEGORY_SUGGESTIONS;
  const defaultCat = categoryOptions[0];

  const isSellerEditingBlocked = Boolean(
    initialProduct && initialProduct.status === 'blocked' && !isAdmin
  );

  const [title, setTitle] = useState(initialProduct?.title || '');
  const [brand, setBrand] = useState(initialProduct?.brand || '');
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [categoryId, setCategoryId] = useState(initialProduct?.categoryId || defaultCat.id);
  const [subcategoryId, setSubcategoryId] = useState(initialProduct?.subcategoryId || '');
  const [sku, setSku] = useState(initialProduct?.sku || '');
  const [price, setPrice] = useState(String(initialProduct?.price || ''));
  const [mrp, setMrp] = useState(String(initialProduct?.mrp || ''));
  const [stock, setStock] = useState(String(initialProduct?.stock ?? 10));
  const [images, setImages] = useState<string[]>(initialProduct?.images || []);
  const [attributes, setAttributes] = useState<ProductAttribute[]>(
    initialProduct?.attributes || []
  );
  const [attrKey, setAttrKey] = useState('');
  const [attrVal, setAttrVal] = useState('');
  const [returnable, setReturnable] = useState(initialProduct?.returnable !== false);
  const [returnPolicyNote, setReturnPolicyNote] = useState(
    initialProduct?.returnPolicyNote || ''
  );
  const [urlInput, setUrlInput] = useState('');
  const [featured, setFeatured] = useState(Boolean(initialProduct?.featured));
  const [lifecycle, setLifecycle] = useState<ProductStatus>(() => {
    if (!initialProduct) return 'live';
    if (initialProduct.status) return initialProduct.status;
    return initialProduct.active ? 'live' : 'draft';
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const availableSubs = useMemo(
    () => subSource.filter((s) => s.active && s.categoryId === categoryId),
    [subSource, categoryId]
  );

  const attributeHints = CATEGORY_ATTRIBUTE_HINTS[categoryId] || ['Specification', 'Color', 'Size'];

  if (!open) return null;

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!isSafeImageUrl(trimmed)) {
      setErr('Enter a valid HTTPS image URL.');
      return;
    }
    if (images.length >= LIMITS.maxImages) {
      setErr(`Maximum ${LIMITS.maxImages} photos allowed per product.`);
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setUrlInput('');
    setErr('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setErr('');
    const slotsLeft = LIMITS.maxImages - images.length;
    if (slotsLeft <= 0) {
      setErr(`Maximum ${LIMITS.maxImages} photos allowed.`);
      return;
    }
    try {
      const encoded: string[] = [];
      for (const file of files.slice(0, slotsLeft)) {
        const compressed = await compressUploadFile(file, 640, 120000);
        if (compressed.length <= 160000) encoded.push(compressed);
      }
      if (encoded.length === 0) {
        setErr('Selected image was too large. Try a smaller photo or HTTPS URL.');
        return;
      }
      setImages((prev) => [...prev, ...encoded].slice(0, LIMITS.maxImages));
    } catch {
      setErr('Could not process selected image file.');
    }
    e.target.value = '';
  };

  const handleAddAttribute = () => {
    const k = attrKey.trim();
    const v = attrVal.trim();
    if (!k || !v) return;
    if (attributes.length >= LIMITS.maxAttributes) {
      setErr(`Maximum ${LIMITS.maxAttributes} attributes allowed.`);
      return;
    }
    setAttributes((prev) => [...prev, { key: k.slice(0, 60), value: v.slice(0, 120) }]);
    setAttrKey('');
    setAttrVal('');
    setErr('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const pNum = Number(price);
    const mNum = Number(mrp || price);
    if (!title.trim() || !Number.isFinite(pNum) || pNum <= 0) {
      setErr('Enter a product title and valid selling price.');
      return;
    }
    if (images.length === 0) {
      setErr('Upload or add at least 1 product photo.');
      return;
    }
    const cat = categoryOptions.find((c) => c.id === categoryId) || defaultCat;
    const sub = availableSubs.find((s) => s.id === subcategoryId);
    const effectiveStatus: ProductStatus = isSellerEditingBlocked
      ? 'blocked'
      : lifecycle;
    const isActive = effectiveStatus === 'live' || effectiveStatus === 'out_of_stock';

    setSaving(true);
    try {
      await onSave({
        id: initialProduct?.id,
        sellerId: initialProduct?.sellerId || sellerId,
        sellerName: initialProduct?.sellerName || sellerName,
        title,
        description: description || title,
        brand,
        categoryId: cat.id,
        categoryName: cat.name,
        subcategoryId: sub?.id || '',
        subcategoryName: sub?.name || '',
        attributes,
        sku,
        price: pNum,
        mrp: Math.max(pNum, mNum),
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        images,
        returnable,
        returnPolicyNote,
        status: effectiveStatus,
        featured,
        active: isActive,
        ratingAvg: initialProduct?.ratingAvg ?? 0,
        reviewCount: initialProduct?.reviewCount ?? 0,
        unitsSold: initialProduct?.unitsSold ?? 0,
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="fixed inset-0 bg-[#0B1F3A]/50" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-xl border border-slate-200 p-6 space-y-5"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
            {initialProduct ? 'Edit Product' : 'Add New Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSellerEditingBlocked && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs text-red-800">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <div className="space-y-1">
              <p className="font-bold">
                This product is blocked: {initialProduct?.blockReason || 'Policy violation'}
              </p>
              {initialProduct?.blockNote && <p>{initialProduct.blockNote}</p>}
              <p className="text-red-700">
                Save your corrections below, then click <strong>Request Review</strong> on your product list so admin can review and unblock it.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Product Title *
            </label>
            <input
              required
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Main Category *
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubcategoryId('');
              }}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            >
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subcategory
            </label>
            <select
              value={subcategoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            >
              <option value="">Select subcategory (optional)</option>
              {availableSubs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
            <input
              type="text"
              maxLength={80}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
            <input
              type="text"
              maxLength={60}
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Selling Price *
            </label>
            <input
              required
              type="number"
              min={1}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              MRP (Original / List Price)
            </label>
            <input
              type="number"
              min={1}
              step="0.01"
              value={mrp}
              onChange={(e) => setMrp(e.target.value)}
              placeholder="Same as price if omitted"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stock Quantity *
            </label>
            <input
              required
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          {!isSellerEditingBlocked && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Listing Status
              </label>
              <select
                value={lifecycle === 'out_of_stock' ? 'live' : lifecycle}
                onChange={(e) => setLifecycle(e.target.value as ProductStatus)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              >
                <option value="live">Live (Published)</option>
                <option value="draft">Draft (Unpublished)</option>
                {isAdmin && <option value="pending_approval">Pending Approval</option>}
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description *
            </label>
            <textarea
              required
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>
        </div>

        {/* Product Attributes */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-semibold text-slate-700">
              Product Specifications / Attributes ({attributes.length}/{LIMITS.maxAttributes})
            </label>
            <div className="flex flex-wrap gap-1">
              {attributeHints.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  onClick={() => setAttrKey(hint)}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  + {hint}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              maxLength={60}
              value={attrKey}
              onChange={(e) => setAttrKey(e.target.value)}
              placeholder="e.g. Color, RAM, Size"
              className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              maxLength={120}
              value={attrVal}
              onChange={(e) => setAttrVal(e.target.value)}
              placeholder="e.g. Navy Blue, 8 GB, L"
              className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="button"
              onClick={handleAddAttribute}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          {attributes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attributes.map((attr, idx) => (
                <span
                  key={`${attr.key}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F4F7FA] border border-slate-200 text-xs text-[#0B1F3A]"
                >
                  <span className="font-semibold">{attr.key}:</span> {attr.value}
                  <button
                    type="button"
                    onClick={() =>
                      setAttributes((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Remove attribute"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Return Policy */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <RotateCcw className="w-3.5 h-3.5 text-[#0D9488]" />
            Product Return Policy
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label
              className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer ${
                returnable
                  ? 'border-[#0D9488] bg-[#F0FDFA]'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                checked={returnable}
                onChange={() => setReturnable(true)}
                className="mt-0.5 accent-[#0D9488]"
              />
              <div>
                <p className="font-semibold text-[#0B1F3A]">Returnable (24h Window)</p>
                <p className="text-slate-500 mt-0.5">
                  Damaged or wrong product delivered only.
                </p>
              </div>
            </label>
            <label
              className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer ${
                !returnable
                  ? 'border-amber-400 bg-amber-50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                checked={!returnable}
                onChange={() => setReturnable(false)}
                className="mt-0.5 accent-amber-600"
              />
              <div>
                <p className="font-semibold text-[#0B1F3A]">Non-Returnable</p>
                <p className="text-slate-500 mt-0.5">
                  Shows &ldquo;No Return Available&rdquo; to customers.
                </p>
              </div>
            </label>
          </div>
          <input
            type="text"
            maxLength={240}
            value={returnPolicyNote}
            onChange={(e) => setReturnPolicyNote(e.target.value)}
            placeholder="Optional return policy note (e.g., Unboxing video recommended)"
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        {/* Images */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              Product Photos ({images.length}/{LIMITS.maxImages})
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0FDFA] text-xs font-semibold text-[#0F766E] border border-teal-200 cursor-pointer hover:bg-teal-100/60">
              <ImagePlus className="w-4 h-4" />
              Upload Photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {images.map((img, i) => (
                <div
                  key={`${img.slice(0, 24)}-${i}`}
                  className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                >
                  <ProductImage
                    src={img}
                    alt={`Photo ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label="Remove photo"
                    className="absolute top-1 right-1 w-6 h-6 rounded bg-[#0B1F3A]/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Or paste HTTPS image URL..."
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
            <button
              type="button"
              onClick={handleAddUrl}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add URL
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STUDIO_GALLERY_CHOICES.map((ch) => (
              <button
                key={ch.label}
                type="button"
                onClick={() => {
                  if (images.length < LIMITS.maxImages && !images.includes(ch.url)) {
                    setImages((prev) => [...prev, ch.url]);
                  }
                }}
                className="text-[11px] px-2.5 py-1 rounded-md bg-[#F4F7FA] hover:bg-slate-200 text-[#0B1F3A] cursor-pointer"
              >
                + {ch.label}
              </button>
            ))}
          </div>
        </div>

        {!isSellerEditingBlocked && (
          <div className="flex flex-wrap items-center gap-5 pt-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#0D9488]"
              />
              Featured listing
            </label>
          </div>
        )}

        {err && (
          <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {err}
          </p>
        )}

        <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving
              ? 'Saving...'
              : isSellerEditingBlocked
              ? 'Save Corrections'
              : initialProduct
              ? 'Update Product'
              : lifecycle === 'draft'
              ? 'Save Draft'
              : 'Publish Product'}
          </button>
        </div>
      </form>
    </div>
  );
}
