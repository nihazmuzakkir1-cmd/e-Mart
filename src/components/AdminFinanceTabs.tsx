import { useEffect, useState } from 'react';
import { Download, QrCode, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  compressUploadFile,
  Employee,
  EmployeeRole,
  Expense,
  ExpenseCategory,
  formatMoney,
  formatTimestamp,
  isCancelledOrder,
  isSafeImageUrl,
  MarketplaceSettings,
  normalizeOrderStatus,
  Order,
  Payout,
} from '../types/marketplace';
import {
  addExpenseAdmin,
  deleteEmployeeAdmin,
  deleteExpenseAdmin,
  saveAdminPaymentSettings,
  saveEmployeeAdmin,
  updatePayoutStatusAdmin,
} from '../lib/storefront';

export function AdminFinanceTab({
  orders,
  expenses,
  payouts,
  settings,
  onReload,
  notify,
}: {
  orders: Order[];
  expenses: Expense[];
  payouts: Payout[];
  settings: MarketplaceSettings;
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Operations');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const validOrders = orders.filter((o) => !isCancelledOrder(o.status));
  const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
  const totalVat = validOrders.reduce((s, o) => s + o.vatAmount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const totalPayouts = payouts
    .filter((p) => p.status === 'processed')
    .reduce((s, p) => s + p.amount, 0);

  const exportVatCsv = () => {
    const header = 'Tracking,Date,Status,PaymentMethod,PaymentStatus,Subtotal,Discount,VAT,Shipping,Total\n';
    const rows = orders
      .map(
        (o) =>
          `${o.trackingNumber},"${formatTimestamp(o.createdAt)}",${normalizeOrderStatus(o.status)},${o.paymentMethod},${o.paymentStatus},${o.subtotal},${o.discountAmount},${o.vatAmount},${o.shippingFee},${o.total}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `emart-sales-vat-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Sales & VAT Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Gross Sales (excl. cancelled)', value: formatMoney(totalSales, settings.currencySymbol) },
          { label: 'VAT Collected', value: formatMoney(totalVat, settings.currencySymbol) },
          { label: 'Recorded Expenses', value: formatMoney(totalExpenses, settings.currencySymbol) },
          { label: 'Processed Seller Payouts', value: formatMoney(totalPayouts, settings.currencySymbol) },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500 mb-1">{card.label}</p>
            <p className="font-mono text-xl font-bold text-[#0B1F3A] tabular-nums">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={exportVatCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#132D52] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Sales & VAT CSV
        </button>
      </div>

      {/* Expense Tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0B1F3A]">Expense Reports</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await addExpenseAdmin({
              title,
              category,
              amount: Number(amount) || 0,
              date,
            });
            setTitle('');
            setAmount('');
            await onReload();
            notify('Expense recorded.');
          }}
          className="grid grid-cols-1 sm:grid-cols-6 gap-2.5"
        >
          <input
            required
            type="text"
            placeholder="Expense title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <input
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
          >
            {['Marketing', 'Logistics', 'Operations', 'Technology', 'Tax', 'Other'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            required
            type="number"
            min={0}
            step="0.01"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
          >
            Log Expense
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Date</th>
                <th className="py-2.5 px-3 font-semibold">Title</th>
                <th className="py-2.5 px-3 font-semibold">Category</th>
                <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{exp.date}</td>
                  <td className="py-2.5 px-3 text-[#0B1F3A]">{exp.title}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{exp.category}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {formatMoney(exp.amount, settings.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteExpenseAdmin(exp.id);
                        await onReload();
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {expenses.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 text-xs">
                    No expenses logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Seller Wallet Payout Requests */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
          Seller Wallet Payouts
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Seller</th>
                <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 text-xs">
                    No seller payout requests.
                  </td>
                </tr>
              ) : (
                payouts.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">{pay.sellerName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatMoney(pay.amount, settings.currencySymbol)}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-xs font-medium text-[#0F766E]">
                      {pay.status}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-2">
                      {pay.status === 'requested' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await updatePayoutStatusAdmin(pay.id, 'processed', `TXN-${Date.now().toString().slice(-6)}`);
                              await onReload();
                              notify('Payout marked processed.');
                            }}
                            className="px-2.5 py-1 rounded bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updatePayoutStatusAdmin(pay.id, 'rejected');
                              await onReload();
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 text-xs cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const ROLE_PERMISSIONS: Record<EmployeeRole, string[]> = {
  Operations: ['orders', 'delivery', 'returns'],
  Finance: ['finance', 'payouts', 'vat_reports', 'expenses'],
  Support: ['orders', 'returns', 'customers'],
  'Catalog Manager': ['products', 'categories', 'campaigns'],
  'Delivery Coordinator': ['delivery', 'orders'],
};

export function AdminTeamTab({
  employees,
  onReload,
  notify,
}: {
  employees: Employee[];
  onReload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<EmployeeRole>('Operations');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await saveEmployeeAdmin({
            name,
            email,
            role,
            permissions: ROLE_PERMISSIONS[role],
            active: true,
          });
          setName('');
          setEmail('');
          await onReload();
          notify('Employee role added.');
        }}
        className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
      >
        <h3 className="font-display text-sm font-semibold text-[#0B1F3A]">Add Employee Role</h3>
        <input
          required
          type="text"
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
        />
        <input
          required
          type="email"
          placeholder="staff@emart.store"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as EmployeeRole)}
          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
        >
          {Object.keys(ROLE_PERMISSIONS).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">
          Permissions: {ROLE_PERMISSIONS[role].join(', ')}
        </p>
        <button
          type="submit"
          className="w-full py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
        >
          Save Staff Member
        </button>
      </form>

      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">Employee</th>
              <th className="py-3 px-4 font-semibold">Role</th>
              <th className="py-3 px-4 font-semibold">Permissions</th>
              <th className="py-3 px-4 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                  No staff roles assigned yet.
                </td>
              </tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0B1F3A]">{emp.name}</p>
                    <p className="text-xs text-slate-500">{emp.email}</p>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-[#0B1F3A]">{emp.role}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{emp.permissions.join(' · ')}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteEmployeeAdmin(emp.id);
                        await onReload();
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminSettingsTab({
  settings,
  onSaved,
  notify,
}: {
  settings: MarketplaceSettings;
  onSaved: (next: MarketplaceSettings) => void;
  notify: (m: string) => void;
}) {
  const [form, setForm] = useState<MarketplaceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const dataUrl = await compressUploadFile(file, 640, 150000);
      setForm((prev) => ({ ...prev, qrCodeUrl: dataUrl }));
      notify('QR code image ready. Click Save Settings to publish to checkout.');
    } catch {
      notify('Could not process that QR image. Use a JPG, PNG, or WebP file.');
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminPaymentSettings(form);
      onSaved(form);
      notify('Admin payment, UPI QR & marketplace settings published to guest checkout.');
    } catch {
      notify('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const upiPreviewUri = form.upiId.trim()
    ? `upi://pay?pa=${encodeURIComponent(form.upiId.trim())}&pn=${encodeURIComponent(
        form.paymentName.trim() || 'e MART'
      )}&cu=INR`
    : '';
  const hasUploadedQr = Boolean(form.qrCodeUrl && isSafeImageUrl(form.qrCodeUrl));

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div>
          <h3 className="font-display text-base font-semibold text-[#0B1F3A]">
            Admin UPI, Payment QR & Checkout Settings
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Changes saved here automatically appear on the customer guest checkout page.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID (VPA)
                </label>
                <input
                  type="text"
                  placeholder="merchant@upi"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Display Name
                </label>
                <input
                  required
                  type="text"
                  placeholder="e MART Official Payments"
                  value={form.paymentName}
                  onChange={(e) => setForm({ ...form, paymentName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Instructions (shown at checkout)
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={form.instructions || ''}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                placeholder="Scan the QR or pay to the UPI ID shown, then enter your 12-digit UTR reference number for admin verification."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.upiEnabled}
                  onChange={(e) => setForm({ ...form, upiEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#0D9488]"
                />
                Enable UPI / QR Payments
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.codEnabled}
                  onChange={(e) => setForm({ ...form, codEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#0D9488]"
                />
                Enable Cash on Delivery (COD)
              </label>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-between gap-3">
            <div className="text-center">
              <p className="text-xs font-semibold text-[#0B1F3A] flex items-center justify-center gap-1.5">
                <QrCode className="w-4 h-4 text-[#0D9488]" />
                Checkout QR Preview
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {hasUploadedQr
                  ? 'Using uploaded QR image'
                  : upiPreviewUri
                  ? 'Auto-generated from UPI ID'
                  : 'Upload QR or enter UPI ID'}
              </p>
            </div>

            <div className="w-40 h-40 bg-white border border-slate-200 rounded-xl flex items-center justify-center p-2 overflow-hidden">
              {hasUploadedQr ? (
                <img
                  src={form.qrCodeUrl}
                  alt="Admin payment QR code"
                  className="w-full h-full object-contain"
                />
              ) : upiPreviewUri ? (
                <QRCodeSVG value={upiPreviewUri} size={136} />
              ) : (
                <QrCode className="w-12 h-12 text-slate-300" />
              )}
            </div>

            <div className="flex items-center gap-2 w-full">
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132D52] text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingQr ? 'Reading...' : hasUploadedQr ? 'Replace QR' : 'Upload QR'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleQrUpload}
                  className="hidden"
                />
              </label>
              {hasUploadedQr && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, qrCodeUrl: '' }))}
                  title="Remove uploaded QR image"
                  className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              VAT / GST Rate (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              value={form.vatRate}
              onChange={(e) => setForm({ ...form, vatRate: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Commission (%)
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={form.defaultCommissionRate}
              onChange={(e) =>
                setForm({ ...form, defaultCommissionRate: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Flat Shipping Fee
            </label>
            <input
              type="number"
              min={0}
              value={form.shippingFee}
              onChange={(e) => setForm({ ...form, shippingFee: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Free Shipping Threshold
            </label>
            <input
              type="number"
              min={0}
              value={form.freeShippingThreshold}
              onChange={(e) =>
                setForm({ ...form, freeShippingThreshold: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Currency Symbol
            </label>
            <input
              type="text"
              maxLength={8}
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Support Email
            </label>
            <input
              type="email"
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingQr}
          className="px-6 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Payment & Store Settings'}
        </button>
      </form>

      <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-[#0B1F3A]">Security & Multi-Device Access Note</p>
          <p>
            Admin access is verified at the database rule level using your verified Google account.
            To allow sellers to sign in with email/password on multiple phones or enable optional
            two-factor authentication (2FA), toggle Email/Password and Multi-Factor Authentication
            inside the Firebase Console under Authentication.
          </p>
        </div>
      </div>
    </div>
  );
}
