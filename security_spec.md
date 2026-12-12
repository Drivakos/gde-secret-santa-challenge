# Security Specification for Secret Santa Gift Matchmaker & Gift Vault

## Data Invariants
1. Every `Recipient` document MUST have `ownerId == request.auth.uid` on create and read/update/delete; `ownerId` and `createdAt` are immutable.
2. Every `SavedGift` document MUST have `ownerId == request.auth.uid` and MUST reference an existing `Recipient` document whose `ownerId == request.auth.uid`.
3. `createdAt` and `updatedAt` MUST equal `request.time` on creation, and `updatedAt` MUST equal `request.time` on updates.
4. All strings and numeric budgets/prices are strictly bounded in size and range; no unvalidated shadow keys are permitted.
5. A `SavedGift` may carry an optional `photoUrl`: an `https://` link of at most 2048 characters with no whitespace. Updates may change only `bought`, `photoUrl` and `updatedAt`.
6. Only Google-authenticated users with `request.auth.token.email_verified == true` may create, update, or delete records.

## Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/list on `/recipients`** -> Missing `request.auth`.
2. **Unverified email write on `/recipients/{id}`** -> `request.auth.token.email_verified == false`.
3. **Cross-user ownerId spoofing on create `/recipients/{id}`** -> `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`.
4. **Shadow/ghost field injection on create `/recipients/{id}`** -> Adding `isAdmin: true` to valid recipient payload.
5. **ID poisoning on `/recipients/{id}`** -> Document ID containing invalid characters or exceeding 128 chars (e.g. `bad/../../id` or 200-char string).
6. **Oversized hobbies/notes Denial-of-Wallet payload** -> `hobbies` string > 400 chars or `notes` > 400 chars.
7. **Invalid budget/vibe on `/recipients/{id}`** -> `budget: -10` or `vibe: "chaos"`.
8. **Client-forged timestamp on `/recipients/{id}`** -> `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
9. **Immutable ownerId/createdAt tampering on update `/recipients/{id}`** -> Attempting to change `ownerId` or `createdAt` during update.
10. **Orphaned gift creation on `/savedGifts/{id}`** -> `recipientId: "non-existent-id"` or referencing another user's recipient.
11. **Cross-user gift tampering on update `/savedGifts/{id}`** -> Updating `bought: true` or `title` on a gift owned by another user.
12. **Disallowed field mutation on update `/savedGifts/{id}`** -> Trying to alter `estimatedPriceEur` or `recipientId` during a `bought` or `photoUrl` update.
13. **Unsafe or oversized photo on `/savedGifts/{id}`** -> `photoUrl: "javascript:alert(1)"`, an `http://` link, a link containing whitespace, or one longer than 2048 chars.
