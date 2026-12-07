import React, { useState } from 'react';
import { Minus, Plus, Scale, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { calculateWeightCharge, formatINR } from '../lib/pricing.ts';
import type { BillSummary, BusinessSettings, CartItem, Coupon } from '../types.ts';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  bill: BillSummary;
  settings: BusinessSettings;
  coupons: Coupon[];
  couponCode: string;
  onCouponCodeChange: (code: string) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onUpdateWeight: (productId: string, weightKg: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cartItems,
  bill,
  settings,
  coupons,
  couponCode,
  onCouponCodeChange,
  onUpdateQuantity,
  onUpdateWeight,
  onRemoveItem,
  onProceedToCheckout,
}) => {
  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponMessage, setCouponMessage] = useState<string>('');

  if (!isOpen) return null;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = couponInput.trim().toUpperCase();
    if (!cleaned) {
      onCouponCodeChange('');
      setCouponMessage('');
      return;
    }
    const found = coupons.find((c) => c.code.toUpperCase() === cleaned && c.isActive);
    if (!found) {
      onCouponCodeChange('');
      setCouponMessage('Coupon code not found or inactive.');
      return;
    }
    if (bill.subtotal < found.minOrderAmount) {
      onCouponCodeChange('');
      setCouponMessage(`Minimum order of ${formatINR(found.minOrderAmount)} required for ${found.code}.`);
      return;
    }
    if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
      onCouponCodeChange('');
      setCouponMessage('This coupon has expired.');
      return;
    }
    onCouponCodeChange(found.code);
    setCouponMessage(`Coupon ${found.code} applied!`);
  };

  const minOrderNotMet =
    settings.minimumOrderAmount > 0 && bill.subtotal > 0 && bill.subtotal < settings.minimumOrderAmount;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Shopping Cart">
      <div className="w-full max-w-md bg-[#FAF7F0] text-[#12231B] h-full flex flex-col shadow-2xl border-l border-[#0E291D]/15">
        <div className="flex items-center justify-between px-5 py-4 bg-[#0E291D] text-[#FAF7F0]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#F0B941]" />
            <h2 className="font-display text-lg font-bold">Your Order Basket</h2>
            <span className="text-xs font-mono tabular-nums text-[#F0B941]">
              ({bill.totalQuantity} {bill.totalQuantity === 1 ? 'item' : 'items'})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#FAF7F0]/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {cartItems.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0E291D]/10 text-[#0E291D] flex items-center justify-center">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <p className="font-display text-xl font-semibold text-[#0E291D]">Your basket is empty</p>
              <p className="text-sm text-[#4A5D53] max-w-xs mx-auto">
                Add fresh hot omelettes, Anda Bhurji, boiled eggs, or poached eggs from the menu.
              </p>
            </div>
          ) : (
            cartItems.map((item) => {
              const itemWeightCharge = calculateWeightCharge(
                item.weightKg,
                item.isWeightBased,
                settings
              );
              const lineSubtotal = item.unitPrice * item.quantity;

              return (
                <div
                  key={item.productId}
                  className="rounded-2xl bg-white border border-[#0E291D]/10 p-3.5 shadow-xs space-y-3"
                >
                  <div className="flex gap-3">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-18 h-18 rounded-xl object-cover shrink-0 bg-[#0E291D]/5"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm text-[#0E291D] truncate">{item.name}</h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 rounded-lg text-[#4A5D53] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#4A5D53] font-mono tabular-nums mt-0.5">
                        {formatINR(item.unitPrice)} each
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0]">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.productId, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center text-[#0E291D] hover:bg-[#0E291D]/10 rounded-l-xl"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={item.quantity}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (!Number.isNaN(parsed) && parsed >= 1) {
                                onUpdateQuantity(item.productId, Math.min(5000, parsed));
                              }
                            }}
                            aria-label={`Custom quantity for ${item.name}`}
                            className="w-14 h-9 text-center text-sm font-mono font-semibold tabular-nums bg-transparent text-[#0E291D] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.productId, item.quantity + 1)}
                            aria-label={`Increase quantity for ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center text-[#0E291D] hover:bg-[#0E291D]/10 rounded-r-xl"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-mono font-bold text-sm tabular-nums text-[#0E291D]">
                          {formatINR(lineSubtotal + itemWeightCharge)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {item.isWeightBased && (
                    <div className="pt-2.5 border-t border-[#0E291D]/10 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#0E291D]">
                          <Scale className="w-3.5 h-3.5 text-[#A67010]" />
                          Weight (kg)
                        </span>
                        <span className="font-mono tabular-nums text-[#4A5D53]">
                          {settings.weightChargeEnabled
                            ? `+${formatINR(itemWeightCharge)} (${formatINR(settings.weightChargePerKg)}/kg)`
                            : 'Weight charge disabled'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[0.5, 1, 2, 3, 5, 10].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => onUpdateWeight(item.productId, preset)}
                            className={`px-2 py-1 text-xs font-mono rounded-lg border transition-colors ${
                              item.weightKg === preset
                                ? 'bg-[#0E291D] text-[#F0B941] border-[#0E291D]'
                                : 'bg-[#FAF7F0] text-[#12231B] border-[#0E291D]/15 hover:border-[#0E291D]/40'
                            }`}
                          >
                            {preset}kg
                          </button>
                        ))}
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          max="500"
                          value={item.weightKg}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onUpdateWeight(item.productId, Number.isFinite(val) && val >= 0 ? val : 0);
                          }}
                          aria-label={`Custom weight in kg for ${item.name}`}
                          className="w-18 px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-[#0E291D]/20 bg-white focus:outline-none focus:border-[#0E291D]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="border-t border-[#0E291D]/15 bg-white p-5 space-y-4">
            <form onSubmit={handleApplyCoupon} className="space-y-1.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-[#4A5D53] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="w-full min-h-[42px] pl-9 pr-3 text-sm rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] focus:outline-none focus:border-[#0E291D]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-[#0E291D]/10 text-[#0E291D] text-xs font-semibold hover:bg-[#0E291D]/15 transition-colors whitespace-nowrap"
                >
                  Apply
                </button>
              </div>
              {couponMessage && (
                <p className={`text-xs ${bill.discountAmount > 0 ? 'text-emerald-700' : 'text-[#B91C1C]'}`}>
                  {couponMessage}
                </p>
              )}
            </form>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4A5D53]">
                <span>Total Quantity</span>
                <span className="font-mono tabular-nums">{bill.totalQuantity}</span>
              </div>
              <div className="flex justify-between text-[#4A5D53]">
                <span>Items Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(bill.subtotal)}</span>
              </div>
              {bill.weightCharge > 0 && (
                <div className="flex justify-between text-[#A67010] font-medium">
                  <span>Weight Extra Charge ({bill.totalWeightKg} kg)</span>
                  <span className="font-mono tabular-nums">+{formatINR(bill.weightCharge)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4A5D53]">
                <span>Delivery Charges</span>
                <span className="font-mono tabular-nums">
                  {settings.deliveryAvailable
                    ? bill.deliveryCharge === 0
                      ? 'Free'
                      : formatINR(bill.deliveryCharge)
                    : 'Pickup Only'}
                </span>
              </div>
              {bill.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Coupon Discount ({bill.appliedCouponCode})</span>
                  <span className="font-mono tabular-nums">-{formatINR(bill.discountAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-[#0E291D]/10 flex justify-between items-baseline text-base font-bold text-[#0E291D]">
                <span>Final Payable</span>
                <span className="font-mono text-lg tabular-nums">{formatINR(bill.finalTotal)}</span>
              </div>
            </div>

            {minOrderNotMet && (
              <p className="text-xs text-[#B91C1C] font-medium">
                Minimum order amount is {formatINR(settings.minimumOrderAmount)}. Add{' '}
                {formatINR(settings.minimumOrderAmount - bill.subtotal)} more to checkout.
              </p>
            )}

            <button
              type="button"
              disabled={minOrderNotMet}
              onClick={onProceedToCheckout}
              className="w-full min-h-[48px] rounded-xl bg-[#0E291D] text-[#F0B941] font-semibold text-sm hover:bg-[#163B2A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md"
            >
              Proceed to Checkout · {formatINR(bill.finalTotal)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
