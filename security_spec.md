# Security Specification — 69319100018.Test WMS

## 1. Data Invariants
1. **Identity & Verification**: Every operation requires an authenticated Firebase user with `email_verified == true`.
2. **RBAC Enforcement**: Only `admin` can manage user roles/statuses or delete master records. `manager` and `admin` can create/edit products, categories, and suppliers, and approve/reject stock out requests. `staff` can read warehouse data and perform stock-in / stock-out movements only.
3. **No Self-Assigned Privilege Escalation**: Self-registration on `/users/{uid}` restricts `role` to `'staff'` (except bootstrapped owner email `69319100018@intrachai.ac.th`).
4. **No Negative Stock**: `products.stockQty` and `stock_out.newQty` must always be `>= 0`.
5. **Atomic Stock Integrity**: Every `stock_in` or approved `stock_out` creation enforces `getAfter()` on `/products/{productId}` so inventory balance, receipt/issue doc, and history log match synchronously.
6. **PII Isolation**: User email records in `/users/{userId}` are readable only by the account owner, `manager`, or `admin`—never by general staff or unauthenticated callers.
7. **Temporal Integrity**: `createdAt` and `updatedAt` are validated against `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/products` -> `PERMISSION_DENIED`
2. Unverified email write on `/products` -> `PERMISSION_DENIED`
3. Staff attempting self-promotion to `role: "admin"` on `/users/{uid}` -> `PERMISSION_DENIED`
4. Staff attempting to read another user's PII at `/users/{otherUid}` -> `PERMISSION_DENIED`
5. Shadow field injection (`isVerified: true`) on `/products/{id}` -> `PERMISSION_DENIED`
6. Oversized 1KB ID poisoning on `/products/{hugeId}` -> `PERMISSION_DENIED`
7. Staff deleting a product `/products/{id}` -> `PERMISSION_DENIED`
8. Negative stock withdrawal (`newQty: -5`) on `/stock_out/{id}` -> `PERMISSION_DENIED`
9. Orphaned `stock_in` referencing non-existent `productId` -> `PERMISSION_DENIED`
10. Spoofed `performedByUid` on `/stock_history/{id}` -> `PERMISSION_DENIED`
11. Forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
12. Mutating immutable `createdAt` or `createdBy` on `/products/{id}` update -> `PERMISSION_DENIED`
