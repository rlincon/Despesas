# ClaraFluxo Firestore Security Specification

## 1. Data Invariants
1. **Strict Single-User Isolation**: Every document in `/users/{userId}` and its subcollections (`categories`, `accounts`, `cards`, `transactions`, `cardPurchases`, `paidInvoices`) can only be read, listed, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate (Parent Existence)**: Subcollection writes require the parent `/users/{userId}` workspace document to exist.
3. **Identity & Immutability**: Every document carries `ownerId == request.auth.uid` and `createdAt == request.time` on creation; both `ownerId` and `createdAt` are immutable on update, while `updatedAt == request.time` is strictly enforced.
4. **Strict Schema & No Ghost Fields**: Every write validates required + allowed keys via `hasAll` + `hasOnly`, enforces `.size()` limits on all strings and bounded arrays (`dismissedAlertIds.size() <= 50`), and enforces `isValidId()` on document IDs and relational IDs.
5. **Relational & Atomic Integrity**:
   - `transactions` referencing `accountId` require that account to exist in `/users/{userId}/accounts/{accountId}` on create.
   - `cardPurchases` referencing `cardId` require that card to exist in `/users/{userId}/cards/{cardId}` on create.
   - `paidInvoices` require the corresponding `invoice_payment` transaction document to exist after the batch via `existsAfter(/databases/$(database)/documents/users/$(userId)/transactions/$(incoming().transactionId))`.
6. **Secure List Queries**: Every `allow list` verifies `isOwner(userId) && resource.data.ownerId == request.auth.uid` without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/userA/accounts/acc-1`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA`.
3. **Owner Spoofing**: User A creates `/users/userA/transactions/tx-1` with `ownerId: "userB"`.
4. **Ghost Field / Shadow Update**: User A updates `/users/userA/accounts/acc-1` adding an extra field `isAdmin: true`.
5. **Immutable Field Tampering**: User A updates `/users/userA/transactions/tx-1` changing `createdAt` or `ownerId`.
6. **Client-Spoofed Timestamp**: User A creates `/users/userA/categories/cat-1` with a backdated `createdAt` instead of `request.time`.
7. **ID Poisoning**: User A attempts to write `/users/userA/transactions/invalid$$id` or a 200-char ID.
8. **String Size Exhaustion**: User A creates a transaction with `description` of 500 characters (exceeds 140 max).
9. **Unbounded Array Attack**: User A updates `/users/userA` with 60 entries in `dismissedAlertIds` (exceeds 50 max).
10. **Invalid Value Type Poisoning**: User A updates `amount` on a transaction to a string `"999"` or negative number `-10`.
11. **Orphaned Card Purchase**: User A creates a `cardPurchase` pointing to a non-existent `cardId`.
12. **Non-Atomic Paid Invoice**: User A creates a `paidInvoice` referencing a `transactionId` that was not created atomically in the same batch.
