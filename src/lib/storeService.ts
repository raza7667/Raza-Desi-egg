import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_BUSINESS_SETTINGS, DEFAULT_PRODUCTS } from './defaults.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { formatINR } from './pricing.ts';
import type {
  BillSummary,
  BusinessSettings,
  CartItem,
  Coupon,
  GpsStatus,
  Offer,
  OrderRecord,
  OrderStatus,
  OrderTrackingRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  Product,
  Review,
} from '../types.ts';

function generateId(prefix: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function generateOrderCode(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  return `RAD-${y}${m}${d}-${suffix}`;
}

export function subscribeProducts(
  onData: (products: Product[], hasLiveDocs: boolean) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), orderBy('sortOrder', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_PRODUCTS, false);
        return;
      }
      const list: Product[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<Product, 'id'>),
        id: d.id,
      }));
      onData(list, true);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'products');
    }
  );
}

export function subscribeBusinessSettings(
  onData: (settings: BusinessSettings, hasLiveDoc: boolean) => void
): Unsubscribe {
  const ref = doc(db, 'business_settings', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_BUSINESS_SETTINGS, false);
        return;
      }
      onData({ ...DEFAULT_BUSINESS_SETTINGS, ...(snap.data() as Partial<BusinessSettings>) }, true);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'business_settings/main');
    }
  );
}

export function subscribeOffers(onData: (offers: Offer[]) => void): Unsubscribe {
  const q = query(collection(db, 'offers'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: Offer[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<Offer, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'offers');
    }
  );
}

export function subscribeCoupons(
  isAdminView: boolean,
  onData: (coupons: Coupon[]) => void
): Unsubscribe {
  const col = collection(db, 'coupons');
  const q = isAdminView
    ? query(col, orderBy('createdAt', 'desc'), limit(50))
    : query(col, where('isActive', '==', true), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: Coupon[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<Coupon, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'coupons');
    }
  );
}

export function subscribeReviews(
  isAdminView: boolean,
  onData: (reviews: Review[]) => void
): Unsubscribe {
  const col = collection(db, 'reviews');
  const q = isAdminView
    ? query(col, orderBy('createdAt', 'desc'), limit(100))
    : query(col, where('isApproved', '==', true), orderBy('createdAt', 'desc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: Review[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<Review, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'reviews');
    }
  );
}

export function subscribeOrderTracking(
  trackingId: string,
  onData: (tracking: OrderTrackingRecord | null) => void
): Unsubscribe {
  const ref = doc(db, 'order_tracking', trackingId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as Omit<OrderTrackingRecord, 'id'>), id: snap.id });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `order_tracking/${trackingId}`);
    }
  );
}

export function subscribeOrdersAdmin(onData: (orders: OrderRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: OrderRecord[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<OrderRecord, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    }
  );
}

export function subscribePaymentRecordsAdmin(onData: (records: PaymentRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'payment_records'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: PaymentRecord[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<PaymentRecord, 'id'>),
        id: d.id,
      }));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'payment_records');
    }
  );
}

export interface PlaceOrderInput {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  landmark: string;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsStatus: GpsStatus;
  cartItems: CartItem[];
  couponCode: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentClaimed: boolean;
  cookingInstructions: string;
  deliveryInstructions: string;
  estimatedDeliveryTime: string;
}

export interface PlaceOrderResult {
  orderId: string;
  orderCode: string;
  trackingId: string;
  bill: BillSummary;
}

export async function placeOrderWithBackendValidation(
  input: PlaceOrderInput
): Promise<PlaceOrderResult> {
  // 1. Validate prices, weight charges, delivery, and coupon on backend
  const calcRes = await fetch('/api/orders/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: input.cartItems,
      couponCode: input.couponCode,
    }),
  });

  const calcJson = (await calcRes.json()) as {
    valid?: boolean;
    error?: string;
    summary?: BillSummary;
  };

  if (!calcRes.ok || !calcJson.summary) {
    throw new Error(calcJson.error || 'Could not validate order totals on server.');
  }

  const bill = calcJson.summary;
  const orderId = generateId('ord');
  const trackingId = generateId('trk');
  const paymentId = generateId('pay');
  const orderCode = generateOrderCode();
  const now = serverTimestamp();

  const itemsSummary = bill.lineBreakdowns
    .map((line) => {
      const wt = line.isWeightBased && line.weightKg > 0 ? ` [${line.weightKg}kg]` : '';
      return `${line.productName}${wt} x${line.quantity} (${formatINR(line.lineTotal)})`;
    })
    .join(', ');

  const paymentStatus: PaymentStatus =
    input.paymentMethod === 'phonepe_qr' && input.paymentClaimed
      ? 'customer_claimed'
      : 'pending';

  const batch = writeBatch(db);

  const orderDoc: Record<string, unknown> = {
    orderCode,
    trackingId,
    customerUid: auth.currentUser?.uid || null,
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    deliveryAddress: input.deliveryAddress.trim(),
    landmark: input.landmark.trim(),
    gpsLat: input.gpsLat,
    gpsLng: input.gpsLng,
    gpsStatus: input.gpsStatus,
    itemsSummary: itemsSummary.slice(0, 1950),
    totalQuantity: bill.totalQuantity,
    totalWeightKg: bill.totalWeightKg,
    subtotal: bill.subtotal,
    deliveryCharge: bill.deliveryCharge,
    weightCharge: bill.weightCharge,
    discountAmount: bill.discountAmount,
    couponCode: bill.appliedCouponCode,
    finalTotal: bill.finalTotal,
    paymentMethod: input.paymentMethod,
    paymentStatus,
    paymentReference: input.paymentReference.trim(),
    orderStatus: 'Pending',
    cookingInstructions: input.cookingInstructions.trim(),
    deliveryInstructions: input.deliveryInstructions.trim(),
    createdAt: now,
    updatedAt: now,
  };

  batch.set(doc(db, 'orders', orderId), orderDoc);

  for (let i = 0; i < bill.lineBreakdowns.length; i++) {
    const line = bill.lineBreakdowns[i];
    const itemId = `item_${i + 1}`;
    batch.set(doc(db, 'orders', orderId, 'order_items', itemId), {
      orderId,
      productId: line.productId,
      productName: line.productName,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      isWeightBased: line.isWeightBased,
      weightKg: line.weightKg,
      weightCharge: line.weightCharge,
      lineTotal: line.lineTotal,
    });
  }

  batch.set(doc(db, 'order_tracking', trackingId), {
    orderId,
    orderCode,
    orderStatus: 'Pending',
    paymentStatus,
    paymentMethod: input.paymentMethod,
    finalTotal: bill.finalTotal,
    estimatedDeliveryTime: input.estimatedDeliveryTime || '',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'payment_records', paymentId), {
    orderId,
    orderCode,
    amount: bill.finalTotal,
    method: input.paymentMethod,
    utrOrReference: input.paymentReference.trim(),
    customerNote:
      input.paymentMethod === 'phonepe_qr'
        ? input.paymentClaimed
          ? 'Customer marked PhonePe payment as completed'
          : 'Awaiting PhonePe QR payment'
        : 'Cash on Delivery selected',
    status: paymentStatus,
    verifiedByUid: null,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }

  return { orderId, orderCode, trackingId, bill };
}

export function buildWhatsAppOrderUrl(params: {
  whatsappNumber: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  landmark: string;
  gpsLat: number | null;
  gpsLng: number | null;
  bill: BillSummary;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  cookingInstructions: string;
  deliveryInstructions: string;
}): string {
  const digits = params.whatsappNumber.replace(/\D/g, '');
  const phoneWithCountry = digits.length === 10 ? `91${digits}` : digits;

  const lines: string[] = [
    `*NEW ORDER — RAJA ANDA DUKAAN*`,
    `Order ID: *${params.orderCode}*`,
    `Customer: ${params.customerName}`,
    `Mobile: ${params.customerPhone}`,
    ``,
    `*Ordered Items:*`,
  ];

  for (const item of params.bill.lineBreakdowns) {
    const wtPart = item.isWeightBased && item.weightKg > 0 ? ` (${item.weightKg} kg)` : '';
    lines.push(
      `• ${item.productName}${wtPart} — ${item.quantity} x ${formatINR(item.unitPrice)} = ${formatINR(item.lineSubtotal)}`
    );
    if (item.weightCharge > 0) {
      lines.push(`  ↳ Weight Charge (${item.weightKg} kg): ${formatINR(item.weightCharge)}`);
    }
  }

  lines.push(``);
  lines.push(`Total Qty: ${params.bill.totalQuantity}`);
  lines.push(`Items Subtotal: ${formatINR(params.bill.subtotal)}`);
  if (params.bill.weightCharge > 0) {
    lines.push(`Weight Extra Charge (${params.bill.totalWeightKg} kg): ${formatINR(params.bill.weightCharge)}`);
  }
  lines.push(`Delivery Charge: ${formatINR(params.bill.deliveryCharge)}`);
  if (params.bill.discountAmount > 0) {
    lines.push(`Discount (${params.bill.appliedCouponCode}): -${formatINR(params.bill.discountAmount)}`);
  }
  lines.push(`*Final Payable Total: ${formatINR(params.bill.finalTotal)}*`);
  lines.push(``);
  lines.push(`*Delivery Address:* ${params.deliveryAddress}`);
  if (params.landmark) {
    lines.push(`Landmark: ${params.landmark}`);
  }
  if (params.gpsLat != null && params.gpsLng != null) {
    lines.push(`Live GPS Location: https://www.google.com/maps?q=${params.gpsLat},${params.gpsLng}`);
  }
  lines.push(
    `Payment Method: ${
      params.paymentMethod === 'phonepe_qr' ? 'PhonePe QR' : 'Cash on Delivery'
    }${params.paymentReference ? ` (Ref: ${params.paymentReference})` : ''}`
  );
  if (params.cookingInstructions) {
    lines.push(`Cooking Note: ${params.cookingInstructions}`);
  }
  if (params.deliveryInstructions) {
    lines.push(`Delivery Note: ${params.deliveryInstructions}`);
  }

  return `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export async function submitCustomerReview(review: {
  customerName: string;
  area: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const reviewId = generateId('rev');
  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      customerName: review.customerName.trim(),
      area: review.area.trim() || 'Gaya',
      rating: Math.max(1, Math.min(5, Math.round(review.rating))),
      comment: review.comment.trim(),
      isApproved: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

// --- Admin Operations ---

export async function seedInitialStoreData(): Promise<void> {
  const batch = writeBatch(db);
  for (const product of DEFAULT_PRODUCTS) {
    batch.set(doc(db, 'products', product.id), {
      name: product.name,
      description: product.description,
      price: product.price,
      category: product.category,
      imageUrl: product.imageUrl,
      isAvailable: product.isAvailable,
      isSoldOut: product.isSoldOut,
      isWeightBased: product.isWeightBased,
      defaultWeightKg: product.defaultWeightKg,
      isFeatured: product.isFeatured,
      sortOrder: product.sortOrder,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'business_settings', 'main'), {
    ...DEFAULT_BUSINESS_SETTINGS,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products+business_settings');
  }
}

export async function saveProductAdmin(product: Omit<Product, 'id'> & { id?: string }): Promise<void> {
  const id =
    product.id && /^[a-zA-Z0-9_-]+$/.test(product.id)
      ? product.id
      : generateId('prod');
  try {
    await setDoc(doc(db, 'products', id), {
      name: product.name.trim(),
      description: product.description.trim(),
      price: Number(product.price) || 0,
      category: product.category.trim() || 'Specials',
      imageUrl: product.imageUrl.trim(),
      isAvailable: Boolean(product.isAvailable),
      isSoldOut: Boolean(product.isSoldOut),
      isWeightBased: Boolean(product.isWeightBased),
      defaultWeightKg: Number(product.defaultWeightKg) || 0,
      isFeatured: Boolean(product.isFeatured),
      sortOrder: Math.max(0, Math.round(Number(product.sortOrder) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function saveBusinessSettingsAdmin(settings: BusinessSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'business_settings', 'main'), {
      businessName: settings.businessName.trim(),
      taglineHindi: settings.taglineHindi.trim(),
      taglineEnglish: settings.taglineEnglish.trim(),
      whatsappNumber: settings.whatsappNumber.trim(),
      phoneNumber: settings.phoneNumber.trim(),
      address: settings.address.trim(),
      openingTime: settings.openingTime.trim(),
      closingTime: settings.closingTime.trim(),
      isOpen: Boolean(settings.isOpen),
      deliveryAvailable: Boolean(settings.deliveryAvailable),
      deliveryCharge: Math.max(0, Number(settings.deliveryCharge) || 0),
      minimumOrderAmount: Math.max(0, Number(settings.minimumOrderAmount) || 0),
      estimatedDeliveryTime: settings.estimatedDeliveryTime.trim(),
      deliveryZones: settings.deliveryZones.slice(0, 25),
      deliveryInstructions: settings.deliveryInstructions.trim(),
      codEnabled: Boolean(settings.codEnabled),
      phonePeQrImageUrl: settings.phonePeQrImageUrl.trim(),
      upiScanInstructions: settings.upiScanInstructions.trim(),
      weightChargeEnabled: Boolean(settings.weightChargeEnabled),
      weightChargePerKg: Math.max(0, Number(settings.weightChargePerKg) || 0),
      notificationSoundEnabled: Boolean(settings.notificationSoundEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'business_settings/main');
  }
}

export async function updateOrderStatusAdmin(
  order: OrderRecord,
  newStatus: OrderStatus,
  estimatedDeliveryTime?: string
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const { id, ...rest } = order;
  batch.set(doc(db, 'orders', id), {
    ...rest,
    orderStatus: newStatus,
    updatedAt: now,
  });

  if (order.trackingId) {
    batch.set(doc(db, 'order_tracking', order.trackingId), {
      orderId: id,
      orderCode: order.orderCode,
      orderStatus: newStatus,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      finalTotal: order.finalTotal,
      estimatedDeliveryTime: estimatedDeliveryTime || '',
      createdAt: order.createdAt || now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function updatePaymentVerificationAdmin(
  order: OrderRecord,
  paymentRecord: PaymentRecord | undefined,
  newPaymentStatus: PaymentStatus,
  estimatedDeliveryTime?: string
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const adminUid = auth.currentUser?.uid || null;

  const { id, ...rest } = order;
  batch.set(doc(db, 'orders', id), {
    ...rest,
    paymentStatus: newPaymentStatus,
    updatedAt: now,
  });

  if (order.trackingId) {
    batch.set(doc(db, 'order_tracking', order.trackingId), {
      orderId: id,
      orderCode: order.orderCode,
      orderStatus: order.orderStatus,
      paymentStatus: newPaymentStatus,
      paymentMethod: order.paymentMethod,
      finalTotal: order.finalTotal,
      estimatedDeliveryTime: estimatedDeliveryTime || '',
      createdAt: order.createdAt || now,
      updatedAt: now,
    });
  }

  if (paymentRecord) {
    const { id: payId, ...payRest } = paymentRecord;
    batch.set(doc(db, 'payment_records', payId), {
      ...payRest,
      status: newPaymentStatus,
      verifiedByUid: adminUid,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

export async function saveOfferAdmin(offer: Omit<Offer, 'id'> & { id?: string }): Promise<void> {
  const id = offer.id && /^[a-zA-Z0-9_-]+$/.test(offer.id) ? offer.id : generateId('off');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'offers', id), {
      title: offer.title.trim(),
      subtitle: offer.subtitle.trim(),
      badgeText: offer.badgeText.trim(),
      offerType: offer.offerType,
      comboPrice: Math.max(0, Number(offer.comboPrice) || 0),
      originalPrice: Math.max(0, Number(offer.originalPrice) || 0),
      isActive: Boolean(offer.isActive),
      validUntil: offer.validUntil.trim(),
      createdAt: offer.createdAt || now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `offers/${id}`);
  }
}

export async function deleteOfferAdmin(offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'offers', offerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `offers/${offerId}`);
  }
}

export async function saveCouponAdmin(coupon: Omit<Coupon, 'id'> & { id?: string }): Promise<void> {
  const id = coupon.id && /^[a-zA-Z0-9_-]+$/.test(coupon.id) ? coupon.id : generateId('cpn');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'coupons', id), {
      code: coupon.code.trim().toUpperCase(),
      description: coupon.description.trim(),
      discountType: coupon.discountType,
      discountValue: Math.max(0, Number(coupon.discountValue) || 0),
      minOrderAmount: Math.max(0, Number(coupon.minOrderAmount) || 0),
      maxDiscount: Math.max(0, Number(coupon.maxDiscount) || 0),
      isActive: Boolean(coupon.isActive),
      expiresAt: coupon.expiresAt.trim(),
      createdAt: coupon.createdAt || now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${id}`);
  }
}

export async function deleteCouponAdmin(couponId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coupons/${couponId}`);
  }
}

export async function moderateReviewAdmin(review: Review, isApproved: boolean): Promise<void> {
  const { id, ...rest } = review;
  try {
    await setDoc(doc(db, 'reviews', id), {
      ...rest,
      isApproved,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${id}`);
  }
}

export async function deleteReviewAdmin(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

export async function uploadStoreImage(file: File, kind: 'product' | 'qr'): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in as admin to upload images.');
  const token = await user.getIdToken();

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dataUrl, kind }),
  });

  const json = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !json.url) {
    throw new Error(json.error || 'Image upload failed.');
  }
  return json.url;
}
