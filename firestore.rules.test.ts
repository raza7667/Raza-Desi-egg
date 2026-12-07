import assert from 'node:assert/strict';

/**
 * Security rules verification checklist & payload assertions for Raja Anda Dukaan.
 * Mirrors the Dirty Dozen payloads in security_spec.md.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: 'Unauthenticated list on /orders',
    path: '/orders',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Customer reading another customer order',
    path: '/orders/order_other',
    operation: 'get',
    auth: { uid: 'cust_1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Customer self-escalating profile role to admin',
    path: '/profiles/cust_1',
    operation: 'create',
    auth: { uid: 'cust_1', email_verified: true },
    data: { uid: 'cust_1', email: 'c@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified email spoofing admin email',
    path: '/products/prod_1',
    operation: 'update',
    auth: { uid: 'attacker', email: 'mdamir87sk@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Guest auto-verifying PhonePe payment on order creation',
    path: '/orders/ord_1',
    operation: 'create',
    auth: null,
    data: { paymentStatus: 'verified', orderStatus: 'Pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Guest creating order directly in Delivered state',
    path: '/orders/ord_2',
    operation: 'create',
    auth: null,
    data: { orderStatus: 'Delivered', paymentStatus: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Guest tampering finalTotal below subtotal + charges',
    path: '/orders/ord_3',
    operation: 'create',
    auth: null,
    data: { subtotal: 100, deliveryCharge: 20, weightCharge: 10, discountAmount: 0, finalTotal: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Guest injecting shadow field into order',
    path: '/orders/ord_4',
    operation: 'create',
    auth: null,
    data: { isAdminApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Non-admin modifying product price',
    path: '/products/omelette-1-egg',
    operation: 'update',
    auth: { uid: 'cust_1', email_verified: true },
    data: { price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Guest publishing review pre-approved',
    path: '/reviews/rev_1',
    operation: 'create',
    auth: null,
    data: { isApproved: true, rating: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Resource poisoning >128 char document ID',
    path: `/orders/${'a'.repeat(200)}`,
    operation: 'create',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unauthenticated list on /order_tracking',
    path: '/order_tracking',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
];

assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
