import type { BillSummary, BusinessSettings, CartItem, Coupon, Product } from '../types.ts';

export function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/**
 * Computes weight-based extra charge.
 * Rule:
 * - Only applies when settings.weightChargeEnabled is true AND product.isWeightBased is true.
 * - First 1 kg = weightChargePerKg (default ₹5), every additional 1 kg = weightChargePerKg (₹5),
 *   and fractional weights calculate proportionately (weightKg * weightChargePerKg).
 * - Never applies to regular omelette or non-weight-based items.
 */
export function calculateWeightCharge(
  weightKg: number,
  isWeightBased: boolean,
  settings: Pick<BusinessSettings, 'weightChargeEnabled' | 'weightChargePerKg'>
): number {
  if (!isWeightBased || !settings.weightChargeEnabled) {
    return 0;
  }
  const safeWeight = Math.max(0, Number.isFinite(weightKg) ? weightKg : 0);
  const rate = Math.max(0, Number.isFinite(settings.weightChargePerKg) ? settings.weightChargePerKg : 5);
  return roundCurrency(safeWeight * rate);
}

export function calculateBill(
  cartItems: CartItem[],
  products: Product[],
  settings: BusinessSettings,
  coupon?: Coupon | null
): BillSummary {
  const productMap = new Map(products.map((p) => [p.id, p]));

  let totalQuantity = 0;
  let totalWeightKg = 0;
  let subtotal = 0;
  let weightCharge = 0;

  const lineBreakdowns = cartItems
    .filter((item) => item.quantity > 0)
    .map((item) => {
      const authoritative = productMap.get(item.productId);
      const unitPrice = authoritative ? authoritative.price : item.unitPrice;
      const isWeightBased = authoritative ? authoritative.isWeightBased : item.isWeightBased;
      const productName = authoritative ? authoritative.name : item.name;
      const quantity = Math.max(1, Math.floor(item.quantity));
      const itemWeightKg = isWeightBased ? Math.max(0, Number(item.weightKg) || 0) : 0;
      const itemWeightCharge = calculateWeightCharge(itemWeightKg, isWeightBased, settings);
      const lineSubtotal = roundCurrency(unitPrice * quantity);
      const lineTotal = roundCurrency(lineSubtotal + itemWeightCharge);

      totalQuantity += quantity;
      totalWeightKg = roundCurrency(totalWeightKg + itemWeightKg);
      subtotal = roundCurrency(subtotal + lineSubtotal);
      weightCharge = roundCurrency(weightCharge + itemWeightCharge);

      return {
        productId: item.productId,
        productName,
        unitPrice,
        quantity,
        isWeightBased,
        weightKg: itemWeightKg,
        weightCharge: itemWeightCharge,
        lineSubtotal,
        lineTotal,
      };
    });

  const deliveryCharge =
    lineBreakdowns.length > 0 && settings.deliveryAvailable
      ? roundCurrency(Math.max(0, settings.deliveryCharge))
      : 0;

  let discountAmount = 0;
  let appliedCouponCode = '';

  if (coupon && coupon.isActive && subtotal >= coupon.minOrderAmount && lineBreakdowns.length > 0) {
    const isExpired = coupon.expiresAt ? new Date(coupon.expiresAt).getTime() < Date.now() : false;
    if (!isExpired) {
      if (coupon.discountType === 'flat') {
        discountAmount = Math.min(subtotal, Math.max(0, coupon.discountValue));
      } else {
        const pct = (subtotal * Math.max(0, coupon.discountValue)) / 100;
        discountAmount = coupon.maxDiscount > 0 ? Math.min(pct, coupon.maxDiscount) : pct;
      }
      discountAmount = roundCurrency(Math.min(discountAmount, subtotal + deliveryCharge + weightCharge));
      appliedCouponCode = coupon.code;
    }
  }

  const finalTotal = roundCurrency(Math.max(0, subtotal + weightCharge + deliveryCharge - discountAmount));

  return {
    totalQuantity,
    totalWeightKg,
    subtotal,
    weightCharge,
    deliveryCharge,
    discountAmount,
    finalTotal,
    appliedCouponCode,
    lineBreakdowns,
  };
}

export function formatINR(amount: number): string {
  const num = roundCurrency(amount);
  return Number.isInteger(num) ? `₹${num}` : `₹${num.toFixed(2)}`;
}
