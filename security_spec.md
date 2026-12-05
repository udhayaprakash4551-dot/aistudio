# Knowly AI — Firestore Security Specification (Phase 0)

## 1. Security Invariants
1. **Default Deny**: Every unmatched path is denied for both read and write.
2. **Verified Identity**: All access requires `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Strict Ownership Isolation**:
   - `users/{userId}`: Only `request.auth.uid == userId` (or verified admin) may read or update. Users cannot self-assign `role == 'admin'`.
   - `workspaces/{workspaceId}`: Only documents where `ownerId == request.auth.uid` may be created, read, listed, updated, or deleted.
   - `documents/{documentId}`: Only documents where `ownerId == request.auth.uid` may be created, read, listed, updated, or deleted.
   - `documents/{documentId}/extracted/{chunkId}`: Only chunks where `ownerId == request.auth.uid` AND parent document `ownerId == request.auth.uid` may be created, read, listed, updated, or deleted.
4. **Immutable Ownership & Audit Fields**: `ownerId`, `id`, `uid`, `createdAt`, `uploadedAt`, and `checksumSha256` (except during verified reprocessing) cannot be tampered with to hijack ownership.
5. **Strict Schema & Bounds**:
   - All collections reject unexpected keys (`hasOnly`).
   - All strings enforce explicit `.size()` upper bounds.
   - All lists (`tags`, `warnings`, `collections`) enforce max counts.
   - All numeric fields (`sizeBytes`, `processingProgress`, `chunkIndex`, `totalChunks`) enforce bounded ranges.
   - All `createdAt` / `updatedAt` timestamps use server timestamps validated against `request.time`.
6. **Bounded Queries**: All `allow list` rules require `request.query.limit <= 100` and ownership filter match (`resource.data.ownerId == request.auth.uid`).

## 2. Adversarial Threat Matrix (Dirty Dozen)
1. **Unauthenticated read/write**: Denied on `/users`, `/workspaces`, `/documents`, `/documents/{id}/extracted`.
2. **Unverified email token**: Denied because `email_verified == true` is required.
3. **Cross-user read (IDOR)**: User B reading User A's workspace, document, or extracted chunk -> Denied.
4. **Cross-user list leak**: User B querying `documents` without `ownerId == UserB` -> Denied.
5. **Privilege escalation**: User creating or updating `users/{uid}` with `role: 'admin'` -> Denied.
6. **Ownership transfer**: User A updating `ownerId` on their document to User B -> Denied.
7. **Schema pollution**: Extra unallowed field injected on create or update -> Denied (`hasOnly`).
8. **Storage bomb**: Oversized `description` (> 500 chars), oversized `tags` (> 12), or oversized `payloadJson` (> 500,000 chars) -> Denied.
9. **Invalid enum / status spoofing**: Writing `status: 'hacked'` or `category: 'executable'` -> Denied.
10. **Negative or out-of-range numbers**: `processingProgress: 999` or `sizeBytes: -5` -> Denied.
11. **Backdated / forged timestamps**: Writing client-forged `createdAt` or `updatedAt != request.time` -> Denied.
12. **Orphan / mismatched subcollection write**: Writing `documents/{docA}/extracted/chunk-0` with `documentId != docA` or parent owned by another user -> Denied.
