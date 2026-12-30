import { useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  Advertisement,
  Campaign,
  Category,
  Coupon,
  formatMoney,
  MarketplaceSettings,
  Subcategory,
} from '../types/marketplace';
import {
  deleteAdvertisement,
  deleteCampaign,
  deleteCategory,
  deleteCoupon,
  saveAdvertisement,
  saveCampaign,
  saveCategory,
  saveCoupon,
} from '../lib/storefront';
import {
  deleteSubcategory,
  saveSubcategory,
  syncDefaultTaxonomyAdmin,
} from '../lib/marketplaceOps';

export function AdminCategoriesTab({
  categories,
  subcategories = [],
  onReload,
  notify,
}: {
  categories: Category[];
  subcategories?: Subcategory[];
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Package');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  const [subCategoryId, setSubCategoryId] = useState(categories[0]?.id || 'electronics');
  const [subName, setSubName] = useState('');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [filterCatId, setFilterCatId] = useState<string>('all');
  const [syncing, setSyncing] = useState(false);

  const handleSaveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const slug =
      editingCatId ||
      name
        .trim()
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    try {
      await saveCategory({
        id: slug,
        name,
        slug,
        icon,
        description,
        sortOrder: editingCatId
          ? categories.find((c) => c.id === editingCatId)?.sortOrder ?? categories.length + 1
          : categories.length + 1,
        active,
      });
      setName('');
      setDescription('');
      setIcon('Package');
      setActive(true);
      setEditingCatId(null);
      await onReload();
      notify(`Category "${name}" saved.`);
    } catch {
      notify('Failed to save category.');
    }
  };

  const handleSaveSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !subCategoryId) return;
    const slug = subName
      .trim()
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = editingSubId || `${subCategoryId}-${slug}`.slice(0, 120);
    try {
      await saveSubcategory({
        id,
        categoryId: subCategoryId,
        name: subName.trim(),
        slug,
        active: true,
      });
      setSubName('');
      setEditingSubId(null);
      await onReload();
      notify(`Subcategory "${subName.trim()}" saved.`);
    } catch {
      notify('Failed to save subcategory.');
    }
  };

  const handleSyncDefaults = async () => {
    setSyncing(true);
    try {
      await syncDefaultTaxonomyAdmin();
      await onReload();
      notify('Synced all 21 main categories and subcategories.');
    } catch {
      notify('Could not sync default taxonomy.');
    } finally {
      setSyncing(false);
    }
  };

  const visibleSubs =
    filterCatId === 'all'
      ? subcategories
      : subcategories.filter((s) => s.categoryId === filterCatId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
            Marketplace Taxonomy ({categories.length} Main · {subcategories.length} Subcategories)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Only admins can create, edit, or delete categories and subcategories. Sellers select from this list.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncDefaults}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#16345C] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Sync 21 Default Categories'}
        </button>
      </div>

      {/* Main Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveCat}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">
              {editingCatId ? 'Edit Main Category' : 'Add Main Category'}
            </h3>
            {editingCatId && (
              <button
                type="button"
                onClick={() => {
                  setEditingCatId(null);
                  setName('');
                  setDescription('');
                  setIcon('Package');
                  setActive(true);
                }}
                className="text-xs text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
          <input
            required
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category name"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <select
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          >
            <option value="Headphones">Electronics / Audio</option>
            <option value="Smartphone">Mobiles & Tablets</option>
            <option value="Shirt">Fashion</option>
            <option value="Sparkles">Beauty / Women</option>
            <option value="Baby">Kids & Baby</option>
            <option value="Footprints">Shoes & Footwear</option>
            <option value="Coffee">Home & Kitchen</option>
            <option value="Armchair">Furniture</option>
            <option value="ShoppingBasket">Grocery & Food</option>
            <option value="HeartPulse">Health & Wellness</option>
            <option value="Dumbbell">Sports & Fitness</option>
            <option value="BookOpen">Books & Stationery</option>
            <option value="Gamepad2">Toys & Games</option>
            <option value="Car">Automotive</option>
            <option value="Tv">Home Appliances</option>
            <option value="Gem">Accessories</option>
            <option value="Watch">Watches</option>
            <option value="Briefcase">Bags & Luggage</option>
            <option value="Package">General Package</option>
          </select>
          <input
            type="text"
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="accent-[#0D9488]"
            />
            Active on storefront
          </label>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {editingCatId ? 'Update Category' : 'Save Category'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500 sticky top-0">
              <tr>
                <th className="py-3 px-4 font-semibold">Main Category</th>
                <th className="py-3 px-4 font-semibold">Slug</th>
                <th className="py-3 px-4 font-semibold">Subs</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No categories synced yet. Click &ldquo;Sync 21 Default Categories&rdquo; above.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{cat.name}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{cat.slug}</td>
                    <td className="py-2.5 px-4 text-xs font-mono text-slate-600">
                      {subcategories.filter((s) => s.categoryId === cat.id).length}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold text-[#0F766E]">
                      {cat.active ? 'Active' : 'Hidden'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setName(cat.name);
                          setIcon(cat.icon || 'Package');
                          setDescription(cat.description || '');
                          setActive(cat.active);
                        }}
                        className="p-1.5 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                        aria-label="Edit category"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCategory(cat.id);
                          await onReload();
                          notify(`Removed category "${cat.name}".`);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Delete category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subcategories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSub}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">
              {editingSubId ? 'Edit Subcategory' : 'Add Subcategory'}
            </h3>
            {editingSubId && (
              <button
                type="button"
                onClick={() => {
                  setEditingSubId(null);
                  setSubName('');
                }}
                className="text-xs text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
          <select
            value={subCategoryId}
            onChange={(e) => setSubCategoryId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            required
            type="text"
            maxLength={100}
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            placeholder="Subcategory name"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <button
            type="submit"
            disabled={categories.length === 0}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {editingSubId ? 'Update Subcategory' : 'Add Subcategory'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between gap-2 p-3.5 bg-[#F8FAFC] border-b border-slate-200">
            <span className="text-xs font-semibold text-slate-600">Subcategories</span>
            <select
              value={filterCatId}
              onChange={(e) => setFilterCatId(e.target.value)}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs"
            >
              <option value="all">All main categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="max-h-[360px] overflow-y-auto overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Subcategory</th>
                  <th className="py-2.5 px-4 font-semibold">Parent Category</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSubs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      No subcategories found.
                    </td>
                  </tr>
                ) : (
                  visibleSubs.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{s.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {categories.find((c) => c.id === s.categoryId)?.name || s.categoryId}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubId(s.id);
                            setSubCategoryId(s.categoryId);
                            setSubName(s.name);
                          }}
                          className="p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                          aria-label="Edit subcategory"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSubcategory(s.id);
                            await onReload();
                            notify(`Removed subcategory "${s.name}".`);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete subcategory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminMarketingTab({
  coupons,
  campaigns,
  ads,
  settings,
  onReload,
  notify,
}: {
  coupons: Coupon[];
  campaigns: Campaign[];
  ads: Advertisement[];
  settings: MarketplaceSettings;
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'flat'>('percent');
  const [couponVal, setCouponVal] = useState('10');
  const [minOrder, setMinOrder] = useState('500');

  const [campTitle, setCampTitle] = useState('');
  const [campSub, setCampSub] = useState('');
  const [campCode, setCampCode] = useState('');

  const [adTitle, setAdTitle] = useState('');
  const [adCopy, setAdCopy] = useState('');
  const [adBudget, setAdBudget] = useState('0');

  return (
    <div className="space-y-6">
      {/* Coupons */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0B1F3A]">Coupons & Discounts</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!couponCode.trim()) return;
            await saveCoupon({
              code: couponCode,
              discountType: couponType,
              value: Number(couponVal) || 10,
              minOrder: Number(minOrder) || 0,
              maxDiscount: couponType === 'percent' ? 2000 : 0,
              active: true,
              usedCount: 0,
              usageLimit: 500,
              description: `${couponVal}${couponType === 'percent' ? '%' : ''} off`,
            });
            setCouponCode('');
            await onReload();
            notify('Coupon saved.');
          }}
          className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
        >
          <input
            required
            type="text"
            placeholder="SAVE10"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono uppercase"
          />
          <select
            value={couponType}
            onChange={(e) => setCouponType(e.target.value as 'percent' | 'flat')}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
          >
            <option value="percent">Percent (%)</option>
            <option value="flat">Flat Amount</option>
          </select>
          <input
            required
            type="number"
            min={1}
            value={couponVal}
            onChange={(e) => setCouponVal(e.target.value)}
            placeholder="Value"
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
          <input
            type="number"
            min={0}
            value={minOrder}
            onChange={(e) => setMinOrder(e.target.value)}
            placeholder="Min order"
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
          >
            Add Coupon
          </button>
        </form>
        <div className="divide-y divide-slate-100 text-sm">
          {coupons.map((c) => (
            <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold text-[#0B1F3A]">{c.code}</span>
                <span className="text-xs text-slate-500 ml-2">
                  {c.discountType === 'percent'
                    ? `${c.value}% off`
                    : `${formatMoney(c.value, settings.currencySymbol)} off`}{' '}
                  · Min {formatMoney(c.minOrder, settings.currencySymbol)}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteCoupon(c.id);
                  await onReload();
                }}
                className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Campaigns & Ads side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0B1F3A]">Campaign Management</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveCampaign({
                title: campTitle,
                subtitle: campSub,
                couponCode: campCode,
                active: true,
              });
              setCampTitle('');
              setCampSub('');
              setCampCode('');
              await onReload();
              notify('Campaign published.');
            }}
            className="space-y-2.5"
          >
            <input
              required
              type="text"
              placeholder="Campaign headline"
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Subtitle / offer"
                value={campSub}
                onChange={(e) => setCampSub(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="text"
                placeholder="Coupon code"
                value={campCode}
                onChange={(e) => setCampCode(e.target.value.toUpperCase())}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Publish Campaign
            </button>
          </form>
          <div className="divide-y divide-slate-100 text-sm">
            {campaigns.map((cmp) => (
              <div key={cmp.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#0B1F3A] text-xs">{cmp.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {cmp.subtitle} {cmp.couponCode ? `· Code: ${cmp.couponCode}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCampaign(cmp.id);
                    await onReload();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
            Advertisement Placements
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveAdvertisement({
                title: adTitle,
                copy: adCopy,
                placement: 'catalog_strip',
                budget: Number(adBudget) || 0,
                active: true,
              });
              setAdTitle('');
              setAdCopy('');
              setAdBudget('0');
              await onReload();
              notify('Advertisement created.');
            }}
            className="space-y-2.5"
          >
            <input
              required
              type="text"
              placeholder="Ad title"
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <input
                required
                type="text"
                placeholder="Ad copy"
                value={adCopy}
                onChange={(e) => setAdCopy(e.target.value)}
                className="col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder="Budget"
                value={adBudget}
                onChange={(e) => setAdBudget(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Create Ad Slot
            </button>
          </form>
          <div className="divide-y divide-slate-100 text-sm">
            {ads.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#0B1F3A] text-xs">{a.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {a.copy} · Budget {formatMoney(a.budget || 0, settings.currencySymbol)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAdvertisement(a.id);
                    await onReload();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
