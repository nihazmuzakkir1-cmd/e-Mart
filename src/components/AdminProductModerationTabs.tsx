import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLOCK_REASONS,
  Category,
  formatMoney,
  formatTimestamp,
  getEffectiveProductStatus,
  getProductStatusMeta,
  Product,
  ProductBlockLog,
  ProductReviewRequest,
  ProductStatus,
  RefundRecord,
  ReturnRequest,
  ReturnStatus,
  SellerProfile,
} from '../types/marketplace';
import {
  blockProductAdmin,
  decideProductReviewRequestAdmin,
  decideReturnRequestAdmin,
  setProductLifecycleAdmin,
  unblockProductAdmin,
} from '../lib/marketplaceOps';
import { deleteProduct } from '../lib/storefront';
import { ProductImage } from './ProductImage';

export function AdminProductsTab({
  products,
  categories,
  sellers,
  currency,
  onEdit,
  onReload,
  onCatalogMutated,
  notify,
}: {
  products: Product[];
  categories: Category[];
  sellers: SellerProfile[];
  currency: string;
  onEdit: (product: Product) => void;
  onReload: () => Promise<void>;
  onCatalogMutated: () => void;
  notify: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [sellerFilter, setSellerFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');

  const [blockingProduct, setBlockingProduct] = useState<Product | null>(null);
  const [blockReason, setBlockReason] = useState<string>(BLOCK_REASONS[0]);
  const [blockNote, setBlockNote] = useState('');
  const [submittingBlock, setSubmittingBlock] = useState(false);

  const sellerOptions = useMemo(() => {
    const map = new Map<string, string>();
    sellers.forEach((s) => map.set(s.uid, s.storeName));
    products.forEach((p) => {
      if (!map.has(p.sellerId)) map.set(p.sellerId, p.sellerName);
    });
    return Array.from(map.entries());
  }, [sellers, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const st = getEffectiveProductStatus(p);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (sellerFilter !== 'all' && p.sellerId !== sellerFilter) return false;
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.sellerName} ${p.categoryName} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, sellerFilter, catFilter, statusFilter]);

  const handleConfirmBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockingProduct) return;
    setSubmittingBlock(true);
    try {
      await blockProductAdmin(blockingProduct, blockReason, blockNote);
      setBlockingProduct(null);
      setBlockNote('');
      await onReload();
      onCatalogMutated();
      notify(`Blocked "${blockingProduct.title}" — ${blockReason}.`);
    } catch {
      notify('Could not block product. Please try again.');
    } finally {
      setSubmittingBlock(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, seller, SKU..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <select
          value={sellerFilter}
          onChange={(e) => setSellerFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
        >
          <option value="all">All sellers</option>
          {sellerOptions.map(([uid, name]) => (
            <option key={uid} value={uid}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
        >
          <option value="all">All statuses ({products.length})</option>
          <option value="live">Live</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="blocked">Blocked</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[900px]">
          <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">Product</th>
              <th className="py-3 px-4 font-semibold">Seller</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Price</th>
              <th className="py-3 px-4 font-semibold text-right">Stock</th>
              <th className="py-3 px-4 text-right font-semibold">Moderation & Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                  No products match the current filters.
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const eff = getEffectiveProductStatus(p);
                const meta = getProductStatusMeta(eff);
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <ProductImage
                            src={p.images[0]}
                            alt={p.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0B1F3A] truncate max-w-[240px]">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {p.categoryName}
                            {p.subcategoryName ? ` › ${p.subcategoryName}` : ''}
                          </p>
                          {eff === 'blocked' && p.blockReason && (
                            <p className="text-[11px] text-red-600 font-medium truncate max-w-[260px]">
                              Reason: {p.blockReason}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{p.sellerName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.className}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {formatMoney(p.price, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {p.stock}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      {eff === 'blocked' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await unblockProductAdmin(p, 'Unblocked by admin', true);
                            await onReload();
                            onCatalogMutated();
                            notify(`Unblocked "${p.title}" and restored to Live.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Unblock
                        </button>
                      ) : (
                        <>
                          {eff === 'live' || eff === 'out_of_stock' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await setProductLifecycleAdmin(p, 'draft');
                                await onReload();
                                onCatalogMutated();
                                notify(`Unpublished "${p.title}".`);
                              }}
                              title="Unpublish"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              Hide
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await setProductLifecycleAdmin(p, 'live');
                                await onReload();
                                onCatalogMutated();
                                notify(`Published "${p.title}" to Live storefront.`);
                              }}
                              title="Approve & Publish"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Publish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setBlockingProduct(p);
                              setBlockReason(BLOCK_REASONS[0]);
                              setBlockNote('');
                            }}
                            title="Block Product"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Block
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(p)}
                        className="p-1.5 text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
                        aria-label="Edit product"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteProduct(p.id, true);
                          await onReload();
                          onCatalogMutated();
                          notify(`Deleted product "${p.title}".`);
                        }}
                        className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer"
                        aria-label="Delete product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Block Product Modal */}
      {blockingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#0B1F3A]/50"
            onClick={() => setBlockingProduct(null)}
          />
          <form
            onSubmit={handleConfirmBlock}
            className="relative z-10 w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-red-700 font-display font-bold text-base">
                <ShieldAlert className="w-5 h-5" />
                Block Product
              </div>
              <button
                type="button"
                onClick={() => setBlockingProduct(null)}
                className="p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Blocking <strong>{blockingProduct.title}</strong> removes it immediately from customer search and shopping. Direct links will show your exact reason below, and the seller will be notified.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Block Reason *
              </label>
              <select
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              >
                {BLOCK_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Detailed Note (shown to seller & customers) *
              </label>
              <textarea
                required
                rows={3}
                maxLength={500}
                value={blockNote}
                onChange={(e) => setBlockNote(e.target.value)}
                placeholder="Explain specifically what needs to be fixed..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockingProduct(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBlock}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingBlock ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminReviewRequestsTab({
  reviewRequests,
  blockLogs,
  onReload,
  onCatalogMutated,
  notify,
}: {
  reviewRequests: ProductReviewRequest[];
  blockLogs: ProductBlockLog[];
  onReload: () => Promise<void>;
  onCatalogMutated: () => void;
  notify: (msg: string) => void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0B1F3A]">
          Seller Review Requests ({reviewRequests.filter((r) => r.status === 'pending').length} pending)
        </h3>
        {reviewRequests.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No blocked-product review appeals submitted yet.
          </p>
        ) : (
          <div className="space-y-3">
            {reviewRequests.map((req) => (
              <div
                key={req.id}
                className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-[#F8FAFC]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[#0B1F3A]">{req.productTitle}</p>
                    <p className="text-xs text-slate-500">
                      Seller: {req.sellerName} · Previous Block:{' '}
                      <span className="text-red-600 font-medium">{req.previousBlockReason}</span>
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                      req.status === 'pending'
                        ? 'bg-amber-100 text-amber-800'
                        : req.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
                <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                  <strong>Seller explanation:</strong> {req.sellerNote}
                </p>
                {req.status === 'pending' ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notes[req.id] || ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                      placeholder="Admin review note (optional for approve, recommended for reject)"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await decideProductReviewRequestAdmin(
                            req,
                            'approved',
                            notes[req.id] || 'Approved after review.'
                          );
                          await onReload();
                          onCatalogMutated();
                          notify(`Approved review request and unblocked "${req.productTitle}".`);
                        } finally {
                          setBusyId('');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Unblock
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await decideProductReviewRequestAdmin(
                            req,
                            'rejected',
                            notes[req.id] || 'Issues remain unresolved.'
                          );
                          await onReload();
                          notify(`Rejected review request for "${req.productTitle}".`);
                        } finally {
                          setBusyId('');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  req.adminNote && (
                    <p className="text-[11px] text-slate-600">
                      <strong>Admin note:</strong> {req.adminNote}
                    </p>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
            Product Block Audit Log ({blockLogs.length})
          </h3>
        </div>
        <table className="w-full text-xs text-left min-w-[680px]">
          <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Date</th>
              <th className="py-2.5 px-4 font-semibold">Product</th>
              <th className="py-2.5 px-4 font-semibold">Action</th>
              <th className="py-2.5 px-4 font-semibold">Reason & Note</th>
              <th className="py-2.5 px-4 font-semibold">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {blockLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  No block or unblock actions recorded yet.
                </td>
              </tr>
            ) : (
              blockLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                    {formatTimestamp(log.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{log.productTitle}</td>
                  <td className="py-2.5 px-4 capitalize font-semibold">
                    <span className={log.action === 'blocked' ? 'text-red-600' : 'text-emerald-700'}>
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {log.reason}
                    {log.note ? ` — ${log.note}` : ''}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{log.actorEmail}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminReturnsRefundsTab({
  returnRequests,
  refundRecords,
  currency,
  onReload,
  notify,
}: {
  returnRequests: ReturnRequest[];
  refundRecords: RefundRecord[];
  currency: string;
  onReload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<Record<string, 'UPI' | 'COD' | 'Original Source'>>({});
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState('');

  const handleDecision = async (ret: ReturnRequest, decision: ReturnStatus) => {
    setBusyId(ret.id);
    try {
      await decideReturnRequestAdmin(ret, decision, notes[ret.id] || '', {
        amount: Number(amounts[ret.id] ?? ret.refundAmount ?? 0),
        method: methods[ret.id] || 'Original Source',
        reference: refs[ret.id] || '',
      });
      await onReload();
      notify(`Updated return ${ret.trackingNumber} -> ${decision}.`);
    } catch {
      notify('Failed to update return request.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {returnRequests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
            No 24-hour return requests submitted yet.
          </div>
        ) : (
          returnRequests.map((ret) => (
            <div key={ret.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                    {ret.trackingNumber}
                  </p>
                  <p className="text-xs text-slate-700">
                    <strong>{ret.productTitle || 'Order Item'}</strong> · {ret.reason}
                  </p>
                  {ret.customerNote && (
                    <p className="text-xs text-slate-500 mt-0.5">{ret.customerNote}</p>
                  )}
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Submitted {formatTimestamp(ret.createdAt)}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize bg-[#F0FDFA] text-[#0F766E] border border-teal-200">
                  {ret.status}
                </span>
              </div>

              {ret.evidencePhotos && ret.evidencePhotos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ret.evidencePhotos.map((src, i) => (
                    <button
                      key={`${ret.id}-ev-${i}`}
                      type="button"
                      onClick={() => setPreviewImg(src)}
                      className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 hover:border-[#0D9488] cursor-pointer"
                    >
                      <img
                        src={src}
                        alt={`Evidence ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {(ret.status === 'requested' || ret.status === 'approved') && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={notes[ret.id] ?? ret.adminNote ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [ret.id]: e.target.value }))}
                    placeholder="Admin decision note"
                    className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={amounts[ret.id] ?? String(ret.refundAmount ?? 0)}
                    onChange={(e) => setAmounts((p) => ({ ...p, [ret.id]: e.target.value }))}
                    placeholder="Refund amount"
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                  <select
                    value={methods[ret.id] || 'Original Source'}
                    onChange={(e) =>
                      setMethods((p) => ({
                        ...p,
                        [ret.id]: e.target.value as 'UPI' | 'COD' | 'Original Source',
                      }))
                    }
                    className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="Original Source">Original Source</option>
                    <option value="UPI">UPI</option>
                    <option value="COD">COD / Bank</option>
                  </select>
                  <input
                    type="text"
                    value={refs[ret.id] || ''}
                    onChange={(e) => setRefs((p) => ({ ...p, [ret.id]: e.target.value }))}
                    placeholder="Refund UTR / Ref"
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                  <div className="sm:col-span-2 flex gap-1.5 justify-end">
                    {ret.status === 'requested' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === ret.id}
                          onClick={() => handleDecision(ret, 'approved')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ret.id}
                          onClick={() => handleDecision(ret, 'rejected')}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ret.status === 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === ret.id}
                        onClick={() => handleDecision(ret, 'refunded')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                      >
                        Mark Refunded
                      </button>
                    )}
                  </div>
                </div>
              )}

              {ret.adminNote && ret.status !== 'requested' && ret.status !== 'approved' && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <strong>Admin note:</strong> {ret.adminNote}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Refund Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
            Refund Ledger ({refundRecords.length})
          </h3>
        </div>
        <table className="w-full text-xs text-left min-w-[680px]">
          <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Tracking</th>
              <th className="py-2.5 px-4 font-semibold">Method</th>
              <th className="py-2.5 px-4 font-semibold">Status</th>
              <th className="py-2.5 px-4 font-semibold">Reference</th>
              <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {refundRecords.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  No refund records created yet.
                </td>
              </tr>
            ) : (
              refundRecords.map((rf) => (
                <tr key={rf.id}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1F3A]">
                    {rf.trackingNumber}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{rf.method}</td>
                  <td className="py-2.5 px-4 capitalize font-semibold text-[#0F766E]">
                    {rf.status}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{rf.reference || '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(rf.amount, currency)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F3A]/80"
          onClick={() => setPreviewImg(null)}
        >
          <div className="relative max-w-2xl max-h-[85vh] bg-white rounded-xl p-2">
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-[#0B1F3A] flex items-center justify-center shadow cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewImg}
              alt="Customer evidence"
              className="max-h-[80vh] rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
