# ONENU Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`threads`, `messages`, `workspaces`, `memories`, `handoffs`) belongs strictly to the verified Firebase Auth user matching `{userId}` (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. `users/{userId}` contains private PII (`email`, `displayName`); `list` on `/users` is strictly denied (`allow list: if false`) and `get`/`write` require `isOwner(userId)`.
3. Subcollection documents (`threads`, `workspaces`, `memories`, `handoffs`) cannot be created without an existing parent `/users/{userId}` profile document (`exists(...)`).
4. `messages/{messageId}` cannot be created without an existing parent `/users/{userId}/threads/{threadId}` owned by `request.auth.uid`, and `messages` are append-only (`allow update: if false`).
5. `ownerId`, `threadId`, and `createdAt` are immutable once created; all `createdAt`/`updatedAt` timestamps must match `request.time`.
6. `DeviceHandoff.status` starts as `'pending'` on create and can transition once to `'opened'` (terminal state lock prevents reverting or mutating `'opened'` handoffs).
7. Every ID path segment and string field enforces strict character patterns and bounded `.size()` limits to prevent shadow fields and resource exhaustion. Optional Workspace brand kit fields (`brandPrimary`, `brandAccent`, `brandFont`, `brandTagline`) are strictly hex/enum/length-validated.
8. `/appConfig/creatorProfile` stores non-PII public creator portfolio metadata readable (`get` only, `list` denied) by verified users, and writable/updatable strictly by the verified creator email (`request.auth.token.email == 'eleboryison@gmail.com' && request.auth.token.email_verified == true`) with strict schema & timestamp checks.

## 2. Dirty Dozen Payloads (Must All Return `PERMISSION_DENIED`)
1. Unauthenticated read/write to `/users/uid1`.
2. Unverified token (`email_verified: false`) creating `/users/uid1`.
3. Cross-user read (`uid2` reading `/users/uid1` or `/users/uid1/workspaces/w1`).
4. Listing `/users` collection without owner path.
5. Identity spoofing: `uid1` creating `/users/uid1/memories/m1` with `ownerId: "uid2"`.
6. Shadow field injection: adding `"isAdmin": true` on `/users/uid1/workspaces/w1`.
7. Orphaned workspace/memory/handoff creation before `/users/uid1` exists.
8. Orphaned message creation referencing a non-existent `threadId`.
9. Oversized payload: `fact` > 400 chars in `memories` or `prompt` > 8000 chars in `handoffs`.
10. Client-forged timestamp (`createdAt` != `request.time`) on `create`.
11. Mutating an immutable field (`ownerId` or `createdAt`) on `threads` or `workspaces` update.
12. Terminal state violation: reverting `DeviceHandoff.status` from `'opened'` back to `'pending'`, or non-creator / unverified email updating `/appConfig/creatorProfile`.

