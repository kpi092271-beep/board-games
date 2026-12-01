# Security Specification: OmniGame Portal Firestore Rules

## 1. Data Invariants
1. **Owner-Only Profile Access**: `/users/{userId}` can only be read (`get`), created, or updated by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **No Directory Enumeration or Deletion**: Listing `/users` (`allow list`) and deleting profiles (`allow delete`) are strictly denied.
3. **Immutable Identity & Role**: `uid`, `role` (strictly `'user'`), and `createdAt` cannot be forged on creation or altered on update.
4. **Server Timestamp Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on every update.
5. **Monotonic Record Progression & Strict Keys**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, strict string length bounds, valid theme enums, and non-decreasing wins / best scores via action-scoped `affectedKeys().hasOnly(...)` checks.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/users/userA)` with `auth: null`.
2. **Cross-User Read**: `get(/users/userA)` signed in as `userB`.
3. **Directory Enumeration (List)**: `list(/users)` signed in as `userA`.
4. **Unverified Email Write**: `create(/users/userA)` with `email_verified: false`.
5. **UID Spoofing on Create**: `create(/users/userA)` with payload `{ uid: "userB", ... }` while signed in as `userA`.
6. **Self-Assigned Admin Role**: `create(/users/userA)` with `role: "admin"`.
7. **Shadow Ghost Field Injection**: `create(/users/userA)` adding extra field `{ isAdmin: true }`.
8. **Client-Spoofed Timestamp**: `create(/users/userA)` with client `createdAt` / `updatedAt` != `request.time`.
9. **Oversized Nickname DoS**: `update(/users/userA)` with 200-char `nickname` (`> 40`).
10. **Immutable Field Tampering**: `update(/users/userA)` modifying `createdAt` or `role`.
11. **Invalid Theme Enum Injection**: `update(/users/userA)` setting `equipped.chess: "hacked_theme"`.
12. **Score/Stage Overflow or Regression**: `update(/users/userA)` setting `bestBombStage: 999` or negative `bestNeonDashScore: -10`.
