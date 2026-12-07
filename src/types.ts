export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod = 'phonepe_qr' | 'cod';
export type PaymentStatus = 'pending' | 'customer_claimed' | 'verified' | 'rejected';
export type GpsStatus = 'shared' | 'denied' | 'unavailable' | 'not_requested';

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
  isAvailable: boolean;
  isSoldOut: boolean;
  isWeightBased: boolean;
  defaultWeightKg: number;
  isFeatured: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  unitPrice: number;
  imageUrl: string;
  quantity: number;
  isWeightBased: boolean;
  weightKg: number; // Weight per unit or total weight for this line item in kg
}

export interface BusinessSettings {
  businessName: string;
  taglineHindi: string;
  taglineEnglish: string;
  whatsappNumber: string;
  phoneNumber: string;
  address: string;
  openingTime: string;
  closingTime: string;
  isOpen: boolean;
  deliveryAvailable: boolean;
  deliveryCharge: number;
  minimumOrderAmount: number;
  estimatedDeliveryTime: string;
  deliveryZones: string[];
  deliveryInstructions: string;
  codEnabled: boolean;
  phonePeQrImageUrl: string;
  upiScanInstructions: string;
  weightChargeEnabled: boolean;
  weightChargePerKg: number;
  notificationSoundEnabled: boolean;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  isActive: boolean;
  expiresAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Offer {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  offerType: 'combo' | 'discount' | 'limited';
  comboPrice: number;
  originalPrice: number;
  isActive: boolean;
  validUntil: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  customerName: string;
  area: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt?: unknown;
}

export interface OrderItemRecord {
  id?: string;
  orderId: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  isWeightBased: boolean;
  weightKg: number;
  weightCharge: number;
  lineTotal: number;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  trackingId: string;
  customerUid: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  landmark: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  gpsStatus: GpsStatus;
  itemsSummary: string;
  totalQuantity: number;
  totalWeightKg: number;
  subtotal: number;
  deliveryCharge: number;
  weightCharge: number;
  discountAmount: number;
  couponCode: string;
  finalTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  orderStatus: OrderStatus;
  cookingInstructions: string;
  deliveryInstructions: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingRecord {
  id: string;
  orderId: string;
  orderCode: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  finalTotal: number;
  estimatedDeliveryTime: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderCode: string;
  amount: number;
  method: PaymentMethod;
  utrOrReference: string;
  customerNote: string;
  status: PaymentStatus;
  verifiedByUid?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BillSummary {
  totalQuantity: number;
  totalWeightKg: number;
  subtotal: number;
  weightCharge: number;
  deliveryCharge: number;
  discountAmount: number;
  finalTotal: number;
  appliedCouponCode: string;
  lineBreakdowns: Array<{
    productId: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    isWeightBased: boolean;
    weightKg: number;
    weightCharge: number;
    lineSubtotal: number;
    lineTotal: number;
  }>;
}
