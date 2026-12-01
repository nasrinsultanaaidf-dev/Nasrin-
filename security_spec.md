# Security Specification — Khati Mosla Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **PII Isolation**: `users/{userId}` and `orders/{orderId}` contain PII (`email`, `phone`, `address`) and are strictly readable only by the document owner (`userId == request.auth.uid`) or the verified store admin (`nasrinsultana.aidf@gmail.com` with `email_verified == true`).
3. **Identity Integrity**: On creation, `userId` (orders) and `uid` (users) must strictly equal `request.auth.uid` and remain immutable on every subsequent update.
4. **Strict Keys & Schema Bounds**: Every document enforces `hasAll` + `hasOnly` on creation, `affectedKeys().hasOnly(...)` on update, bounded string sizes on every string, bounded list size (`1..20`) on `items`, and `isValidId()` regex validation on document IDs.
5. **State Machine & Terminal Locking**: Orders must start at `status == 'pending'`, may only step forward (`pending -> shipped -> delivered`), and cannot be modified once `delivered` (except via the verified admin override).
6. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and is immutable thereafter; `updatedAt` must equal `request.time` on both creation and update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Order)**: Authenticated user A creates `/orders/KM-9001` with `userId: "user_B"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection (Order)**: Authenticated user A creates `/orders/KM-9002` with extra ghost field `isVerifiedAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Role Self-Escalation (User)**: Authenticated user A creates `/users/{uid}` with extra `role: "admin"`. Expected: `PERMISSION_DENIED`.
4. **ID Poisoning**: Authenticated user creates `/orders/..$invalid!id` with non-alphanumeric chars or >128 bytes. Expected: `PERMISSION_DENIED`.
5. **Oversized String Exhaustion**: Authenticated user submits `address` with 500 characters (>300 limit). Expected: `PERMISSION_DENIED`.
6. **Unbounded Array / Empty Items**: Authenticated user submits `items: []` or 25 items (>20 limit). Expected: `PERMISSION_DENIED`.
7. **State Shortcutting on Create**: Authenticated user creates an order directly with `status: "delivered"`. Expected: `PERMISSION_DENIED`.
8. **State Shortcutting on Update**: Owner attempts to jump directly from `status: "pending"` to `status: "delivered"`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Owner attempts to update an order whose `existing().status == "delivered"`. Expected: `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Owner attempts to change `total` or `createdAt` or `receiptNumber` during a status update. Expected: `PERMISSION_DENIED`.
11. **PII Cross-User Read**: Authenticated user B attempts `get` or `list` on user A's order containing phone/address. Expected: `PERMISSION_DENIED`.
12. **Unverified Admin Email Spoofing**: User with `email: "nasrinsultana.aidf@gmail.com"` and `email_verified: false` attempts admin read/write. Expected: `PERMISSION_DENIED`.
