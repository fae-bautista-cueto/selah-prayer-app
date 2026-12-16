# Selah Firestore Security Specification

## Data Invariants
1. **Default Deny**: All unspecified paths are denied for read and write.
2. **Owner-Only Profiles**: `users/{userId}` can only be read, created, updated, or deleted by the verified user whose `request.auth.uid == userId`. No blanket `list` is allowed. No PII (`email`, `phone`, `address`) is stored in Firestore documents.
3. **Prayer Request Integrity**: `prayer_requests/{prayerId}` can only be created by verified authenticated users with `ownerId == request.auth.uid`, `status == 'open'`, `prayCount == 0`, and server timestamp `request.time`. Once `status == 'answered'` (terminal state), no further updates are permitted. Non-owners may only increment `prayCount` by 1 while `status == 'open'`.
4. **Owner-Only Feedback**: `feedback/{feedbackId}` can only be created and read by the verified user whose `userId == request.auth.uid`; feedback is immutable once submitted.
5. **Strict Key & Size Enforcement**: Every write rejects unknown ("shadow") keys via `hasOnly()` / `affectedKeys().hasOnly()`, validates every string length against `firebase-blueprint.json`, validates document IDs via `isValidId()`, and enforces `request.time` for timestamps.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: `{ uid: authUid, displayName: "A", photoUrl: "", notifyPrayerCommitment: true, notifyEncouragement: true, notifyCircleActivity: true, createdAt: serverTime, updatedAt: serverTime, isAdmin: true }`
2. **Cross-User Profile Read**: User B executes `get` on `/users/<userA>`.
3. **Profile Enumeration**: User A executes `list` on `/users`.
4. **Identity Spoofing on Prayer Create**: User A creates `/prayer_requests/p1` with `ownerId: "<userB>"`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/prayer_requests/p2`.
6. **Client-Spoofed Timestamp**: Create `/prayer_requests/p3` with `createdAt` set to a past client timestamp instead of `request.time`.
7. **Resource Poisoning via Oversized Document ID**: Create `/prayer_requests/<200-char-invalid-id>`.
8. **Resource Poisoning via Oversized Message**: Create `/prayer_requests/p4` with `message` > 1000 chars.
9. **State Shortcutting on Create**: Create `/prayer_requests/p5` directly with `status: "answered"` or `prayCount: 999`.
10. **Terminal State Violation**: Owner attempts to update `message` or revert `status` to `"open"` on an already `"answered"` prayer.
11. **Value Poisoning on Pray Increment**: User B updates `prayCount` from `0` to `100` (or `"hacked"`) instead of `existing().prayCount + 1`.
12. **Cross-User Feedback Scrape**: User B attempts `list` on `/feedback` without scoping to their own `userId`.
