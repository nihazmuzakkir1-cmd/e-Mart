import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { CartItem, formatMoney, MarketplaceSettings } from '../types/marketplace';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: MarketplaceSettings;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemove: (productId: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  settings,
  onUpdateQty,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const mrpTotal = items.reduce((s, i) => s + i.product.mrp * i.quantity, 0);
  const savings = Math.max(0, mrpTotal - subtotal);
  const qualifiesFreeShipping = subtotal >= settings.freeShippingThreshold;
  const deliveryCharge = qualifiesFreeShipping || items.length === 0 ? 0 : settings.shippingFee;
  const estimatedTotal = subtotal + deliveryCharge;
  const remainingForFree = Math.max(0, settings.freeShippingThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative w-full max-w-md bg-white h-full flex flex-col border-l border-slate-200 z-10">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#0D9488]" />
            <h2 className="font-display text-lg font-semibold text-[#0B1F3A]">
              Shopping Cart
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              ({items.reduce((s, i) => s + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {items.length > 0 && (
          <div className="px-5 py-2.5 bg-[#F0FDFA] border-b border-teal-100 text-xs text-[#0F766E]">
            {qualifiesFreeShipping ? (
              <span>Free delivery unlocked on this order.</span>
            ) : (
              <span>
                Add{' '}
                <strong className="font-mono tabular-nums">
                  {formatMoney(remainingForFree, settings.currencySymbol)}
                </strong>{' '}
                more for free delivery.
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <p className="font-display font-semibold text-[#0B1F3A] mb-1">Your cart is empty</p>
              <p className="text-sm text-slate-500 max-w-[240px]">
                Add items from the marketplace to continue with guest checkout.
              </p>
            </div>
          ) : (
            items.map(({ product, quantity }) => (
              <div key={product.id} className="py-4 flex gap-3.5 first:pt-1">
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F4F7FA] shrink-0 border border-slate-100">
                  <ProductImage
                    src={product.images[0]}
                    alt={product.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-500 truncate">{product.categoryName}</p>
                  <h3 className="text-sm font-semibold text-[#0B1F3A] line-clamp-2 leading-snug">
                    {product.title}
                  </h3>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-mono text-sm font-semibold text-[#0B1F3A] tabular-nums">
                      {formatMoney(product.price, settings.currencySymbol)}
                    </span>
                    {product.mrp > product.price && (
                      <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                        {formatMoney(product.mrp, settings.currencySymbol)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-2.5">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, quantity - 1)}
                        className="w-8 h-8 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQty(product.id, Math.min(product.stock || 99, quantity + 1))
                        }
                        className="w-8 h-8 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(product.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-slate-200 bg-[#F8FAFC] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                  {formatMoney(subtotal, settings.currencySymbol)}
                </span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-[#0F766E]">
                  <span>MRP Savings</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(savings, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery Charge</span>
                <span className="font-mono tabular-nums text-[#0B1F3A]">
                  {deliveryCharge === 0
                    ? 'Free'
                    : formatMoney(deliveryCharge, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-[#0B1F3A]">
                <span>Total (excl. VAT)</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(estimatedTotal, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Cart is securely saved across refreshes</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-display font-semibold text-sm transition-colors cursor-pointer"
            >
              Proceed to Guest Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
