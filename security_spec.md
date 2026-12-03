# Vrindart Security Specification (Phase 0)

## Data Invariants
1. **Catalog Integrity**: Only verified Admins (`shivasainy47@gmail.com` with `email_verified == true` or explicit `/admins/{uid}` record) can create, update, or delete documents in `/products/{productId}`.
2. **PII Isolation**: `/users/{userId}` documents containing email, phone, and street address can never be read or listed by other customers.
3. **No Self-Assigned Roles**: Customers creating `/users/{userId}` can only write `role == "customer"` and can never modify `role` or `uid` on update.
4. **Order Ownership & Immutability**: Customers can only create orders with `userId == request.auth.uid` and read/list orders where `resource.data.userId == request.auth.uid`. Customers cannot modify `orderStatus`, `paymentStatus`, or `totalAmount` after creation; orders cannot be deleted.
5. **Email Verification & Strict Timestamps**: All authenticated writes require `request.auth.token.email_verified == true`, valid regex IDs, bounded strings/arrays, and server `request.time` timestamps.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Product Create**: Anonymous request writing to `/products/brass-01`.
2. **Non-Admin Product Create**: Verified customer (`alice@example.com`) writing to `/products/brass-02`.
3. **Unverified Admin Email Spoof**: Request with `token.email == "shivasainy47@gmail.com"` and `email_verified == false` writing to `/products/brass-03`.
4. **Shadow Field Injection on Product**: Admin writing extra key `isPromotedSecret: true` to `/products/brass-04`.
5. **ID Poisoning**: Creating `/products/invalid id with spaces and $chars!` or >128 char ID.
6. **Privilege Escalation on User Profile**: Customer creating `/users/{uid}` with `role: "admin"`.
7. **User Role Tampering on Update**: Customer updating `/users/{uid}` `role` from `"customer"` to `"admin"`.
8. **Cross-User PII Read**: Customer A reading `/users/{customerB}` or listing `/users`.
9. **Order Identity Spoofing**: Customer A creating `/orders/ord-1` with `userId: "{customerB}"`.
10. **Order Payment Status Tampering**: Customer updating `/orders/{orderId}` to change `paymentStatus` or `totalAmount`.
11. **Order Query Scraping**: Customer listing `/orders` without filtering to `userId == request.auth.uid`.
12. **Client Timestamp Spoofing**: Creating an order or user profile with a forged past/future `createdAt` instead of `request.time`.
