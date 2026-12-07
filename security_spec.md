# Security Specification — Raja Anda Dukaan

## 1. Data Invariants
1. **Default Deny**: No Firestore document can be read or written unless explicitly matched by a rule.
2. **PII Isolation**: Customer names, mobile numbers, delivery addresses, and GPS coordinates in `/orders/{orderId}` and `/profiles/{uid}` are strictly readable only by authenticated admins (`isAdmin()`) or the authenticated owner (`customerUid == request.auth.uid`). Guest order tracking reads only `/order_tracking/{trackingId}`, which holds zero PII and disallows `list`.
3. **Role Immutability**: Customers cannot self-assign `role: 'admin'` in `/profiles/{uid}` or create records in `/admins/{uid}`. Admin access requires verified email (`mdamir87sk@gmail.com` with `email_verified == true`) or explicit `/admins/{uid}` membership.
4. **Menu & Settings Integrity**: Only verified admins can create, edit, or delete `/products`, `/business_settings`, `/offers`, `/coupons`, or verify `/payment_records`.
5. **Mathematical Total Integrity**: Created `/orders` enforce `finalTotal` consistency (`subtotal + deliveryCharge + weightCharge - discountAmount`) and non-negative numeric bounds, and initial status must be `'Pending'` with `paymentStatus` in `['pending', 'customer_claimed']` (never `'verified'`).
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
7. **Atomic Order Integrity**: `/orders/{orderId}/order_items/{itemId}`, `/order_tracking/{trackingId}`, and `/payment_records/{paymentId}` require `existsAfter(/databases/$(database)/documents/orders/$(orderId))`.

## 2. Dirty Dozen Attack Payloads
1. Unauthenticated `list` on `/orders` (PII scraping) -> `PERMISSION_DENIED`.
2. Authenticated customer `get` on another user's `/orders/{otherOrderId}` -> `PERMISSION_DENIED`.
3. Customer self-escalating `role: 'admin'` on `/profiles/{uid}` -> `PERMISSION_DENIED`.
4. Unverified-email token spoofing admin email on `/products` write -> `PERMISSION_DENIED`.
5. Guest creating `/orders/{id}` with `paymentStatus: 'verified'` (auto-verifying payment) -> `PERMISSION_DENIED`.
6. Guest creating `/orders/{id}` with `orderStatus: 'Delivered'` -> `PERMISSION_DENIED`.
7. Guest creating `/orders/{id}` with manipulated negative `finalTotal: -100` -> `PERMISSION_DENIED`.
8. Guest injecting shadow field `isAdminApproved: true` into `/orders/{id}` -> `PERMISSION_DENIED`.
9. Guest updating `/products/{id}` price to `1` -> `PERMISSION_DENIED`.
10. Guest creating `/reviews/{id}` with `isApproved: true` (bypassing moderation) -> `PERMISSION_DENIED`.
11. Resource poisoning with >128 char document ID on `/orders/{junkId}` -> `PERMISSION_DENIED`.
12. Unauthenticated `list` on `/order_tracking` -> `PERMISSION_DENIED`.
