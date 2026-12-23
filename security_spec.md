# Selah Firestore Security Specification

## Data Invariants
1. **Default Deny**: All unspecified paths (including unmapped top-level paths like `/profiles`, `/prayers`, `/connections`, `/bookmarks`, `/notifications`) are denied for all reads and writes via the top-level catch-all rule.
2. **Owner-Only Profiles (`users/{userId}`)**: Profiles can only be read, created, updated, or deleted by the verified user whose `request.auth.uid == userId`. No blanket `list` is allowed. No PII (`email`, `phone`, `address`) is stored in Firestore documents. `photoUrl` must be empty or a valid `https://` URL (blocking `javascript:` and `data:` schemes).
3. **Owner-Only Subcollections (`prayer_commitments`, `bookmarks`, `notifications`, `hidden_items`)**:
   - `users/{userId}/prayer_commitments/{prayerId}`: Owner-only `get`, `list` (rule-enforced `resource.data.userId == request.auth.uid`), `create` (must reference an existing `prayer_requests/{prayerId}`), `update` (`days`, `dailyReminder`, `updatedAt` only), and `delete`.
   - `users/{userId}/bookmarks/{bookmarkId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (strict schema, `savedAt == request.time`), immutable (`update: false`), and `delete`.
   - `users/{userId}/notifications/{notificationId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (strict schema, `read == false`, `createdAt == request.time`, `updatedAt == request.time`), `update` (only transitioning `read` from `false` to `true` via `affectedKeys().hasOnly(['read', 'updatedAt'])`), and `delete`.
   - `users/{userId}/hidden_items/{hiddenId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (deterministic ID `targetType + '_' + targetId`), immutable (`update: false`), and `delete`.
4. **Prayer Request Integrity (`prayer_requests/{prayerId}`)**: Can only be created by verified authenticated users with `ownerId == request.auth.uid`, `status == 'open'`, `prayCount == 0`, valid optional coarse coordinates, and `request.time` timestamps. `anonymous` is immutable after creation (`incoming().anonymous == existing().anonymous`), and anonymous prayers can never enable `openToConnect`. Once `status == 'answered'` (terminal state), no further updates are permitted. Non-owners may only increment `prayCount` by exact `+1` while `status == 'open'`.
5. **Encouragements (`prayer_requests/{prayerId}/encouragements/{encouragementId}`)**: Pending and declined encouragements are readable only by the prayer owner or the sender; approved encouragements are readable by signed-in users. Creation requires `senderId == request.auth.uid`, `status == 'pending'`, existing parent prayer matching `prayerOwnerId`, and `prayerOwnerId != request.auth.uid`. Only the prayer owner may transition `pending` -> `approved` or `declined`.
6. **Mutual Connections (`prayer_requests/{prayerId}/connect_requests/{connectId}`)**: Strictly private to `prayerOwnerId` and `requesterId` (`get`, `list`, `delete`). Creation requires parent prayer to exist, be non-anonymous (`anonymous == false`), have `openToConnect == true`, and forbid self-connection. Only `prayerOwnerId` may transition `pending` -> `accepted` or `declined`.
7. **Write-Only Moderation Reports (`reports/{reportId}`) & Owner-Only Feedback (`feedback/{feedbackId}`)**:
   - `reports/{reportId}`: Write-only for verified users with `reporterId == request.auth.uid` and `createdAt == request.time`. All client reads (`get`, `list`), updates, and deletes are denied (`false`).
   - `feedback/{feedbackId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create`, and `delete`; immutable (`update: false`).
8. **Strict Key, Type, ID & Size Enforcement**: Every write rejects unknown ("shadow") keys via `hasAll()` + `hasOnly()` and `affectedKeys().hasOnly()`, validates every string length against `firebase-blueprint.json`, validates document IDs via `isValidId()`, and enforces `request.time` for timestamps.

## Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: `{ uid: authUid, displayName: "A", photoUrl: "", notifyPrayerCommitment: true, notifyEncouragement: true, notifyCircleActivity: true, createdAt: serverTime, updatedAt: serverTime, isAdmin: true }`
2. **Unsafe `javascript:` Photo URL**: Profile create/update with `photoUrl: "javascript:alert(1)"`.
3. **Cross-User Profile Read**: User B executes `get` on `/users/<userA>`.
4. **Profile Enumeration**: User A executes `list` on `/users`.
5. **Identity Spoofing on Prayer Create**: User A creates `/prayer_requests/p1` with `ownerId: "<userB>"`.
6. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/prayer_requests/p2`.
7. **Client-Spoofed Timestamp**: Create `/prayer_requests/p3` with `createdAt` set to a past client timestamp instead of `request.time`.
8. **Resource Poisoning via Oversized Document ID**: Create `/prayer_requests/<200-char-invalid-id>`.
9. **Resource Poisoning via Oversized Message**: Create `/prayer_requests/p4` with `message` > 1000 chars.
10. **State Shortcutting on Create**: Create `/prayer_requests/p5` directly with `status: "answered"` or `prayCount: 999`.
11. **Terminal State Violation**: Owner attempts to update `message` or revert `status` to `"open"` on an already `"answered"` prayer.
12. **Anonymity Flip on Update**: Owner attempts to toggle `anonymous` from `true` to `false` on an existing prayer.
13. **Value Poisoning on Pray Increment**: User B updates `prayCount` from `0` to `100` (or `"hacked"`) instead of `existing().prayCount + 1`.
14. **Cross-User Bookmark Read / Spoofed Write**: User B attempts `get`/`list` on `/users/<userA>/bookmarks` or writes a bookmark with mismatched `userId`.
15. **Cross-User Notification Tampering**: User B attempts `get`/`list`/`update` on `/users/<userA>/notifications`, or User A attempts to edit `title`/`body` on an existing notification.
16. **Moderation Report Exfiltration**: Any signed-in user executes `get` or `list` on `/reports`.
17. **Cross-User Feedback Scrape**: User B attempts `list` on `/feedback` without scoping to their own `userId`.
18. **Connect Request on Anonymous Prayer**: User B attempts to create `/prayer_requests/<anonPrayerId>/connect_requests/c1`.
