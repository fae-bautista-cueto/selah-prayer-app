# Selah Firestore Security Specification

## Data Invariants
1. **Default Deny**: All unspecified paths (including unmapped top-level paths like `/profiles`, `/prayers`, `/connections`, `/bookmarks`, `/notifications`) are denied for all reads and writes via the top-level catch-all rule.
2. **Owner-Only Profiles (`users/{userId}`)**: Profiles can only be read, created, updated, or deleted by the verified user whose `request.auth.uid == userId`. No blanket `list` is allowed. No PII (`email`, `phone`, `address`) is stored in Firestore documents. `displayName` must be 1–60 non-blank characters with no ASCII control characters (`^[^\x00-\x1F\x7F]+$`). `photoUrl` must be empty or a valid `https://` URL with no whitespace from trusted avatar hosts (`lh*.googleusercontent.com` or `firebasestorage.googleapis.com`).
3. **Owner-Only Subcollections (`prayer_commitments`, `bookmarks`, `notifications`, `hidden_items`)**:
   - `users/{userId}/prayer_commitments/{prayerId}`: Owner-only `get`, `list` (rule-enforced `resource.data.userId == request.auth.uid`), `create` (must reference an existing `prayer_requests/{prayerId}`), `update` (`days`, `dailyReminder`, `updatedAt` only), and `delete`.
   - `users/{userId}/bookmarks/{bookmarkId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (strict schema, `savedAt == request.time`), immutable (`update: false`), and `delete`.
   - `users/{userId}/notifications/{notificationId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (strict schema, `read == false`, `createdAt == request.time`, `updatedAt == request.time`), `update` (only transitioning `read` from `false` to `true` via `affectedKeys().hasOnly(['read', 'updatedAt'])`), and `delete`. Optional `targetPath` is restricted to `'/'` or `^/[^/].*$` (max 200 chars), blocking protocol-relative open redirects (`//evil.com`).
   - `users/{userId}/hidden_items/{hiddenId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create` (deterministic ID `targetType + '_' + targetId`), immutable (`update: false`), and `delete`.
4. **Prayer Request Integrity (`prayer_requests/{prayerId}`) & Atomic Pray Receipts (`prayer_requests/{prayerId}/prays/{userId}`)**: Can only be created by verified authenticated users with `ownerId == request.auth.uid`, `status == 'open'`, `prayCount == 0`, valid optional coarse coordinates, and `request.time` timestamps. `anonymous` is immutable after creation (`incoming().anonymous == existing().anonymous`), and anonymous prayers can never enable `openToConnect`. Once `status == 'answered'` (terminal state), no further updates are permitted. Non-owners (`!isOwner(existing().ownerId)`) may increment `prayCount` by exact `+1` at most once per user while `status == 'open'`, atomically paired with creating an immutable receipt at `prayer_requests/{prayerId}/prays/{request.auth.uid}` (`!exists(...) && existsAfter(...)`, parent `status == 'open'`). Receipts allow owner-only `get` and deny `list`, `update`, and `delete`.
5. **Encouragements (`prayer_requests/{prayerId}/encouragements/{encouragementId}`)**: Strictly private to `prayerOwnerId` and `senderId` for all reads (`get`, `list`) and deletes, regardless of approval status—preventing third-party harvesting of encouragement notes or sender identities. Creation requires `senderId == request.auth.uid`, valid `senderName` (1–60 chars, no control chars, matching `/users/{uid}.displayName` when a profile exists), non-blank `body` (1–500 chars), `status == 'pending'`, existing parent prayer matching `prayerOwnerId`, and `prayerOwnerId != request.auth.uid`. Only the prayer owner may transition `pending` -> `approved` or `declined`.
6. **Mutual Connections (`prayer_requests/{prayerId}/connect_requests/{connectId}`)**: Strictly private to `prayerOwnerId` and `requesterId` (`get`, `list`, `delete`). Creation requires valid `requesterName` (1–60 chars, no control chars, matching `/users/{uid}.displayName` when a profile exists), parent prayer to exist, be non-anonymous (`anonymous == false`), have `openToConnect == true`, and forbid self-connection. Only `prayerOwnerId` may transition `pending` -> `accepted` or `declined`.
7. **Write-Only Moderation Reports (`reports/{reportId}`) & Owner-Only Feedback (`feedback/{feedbackId}`)**:
   - `reports/{reportId}`: Write-only for verified users with `reporterId == request.auth.uid` and `createdAt == request.time`. All client reads (`get`, `list`), updates, and deletes are denied (`false`).
   - `feedback/{feedbackId}`: Owner-only `get`, `list` (`resource.data.userId == request.auth.uid`), `create`, and `delete`; immutable (`update: false`).
8. **Strict Key, Type, ID, Text & Size Enforcement**: Every write rejects unknown ("shadow") keys via `hasAll()` + `hasOnly()` and `affectedKeys().hasOnly()`, enforces non-blank trimmed lengths and blocks ASCII control characters across all string fields, validates document IDs via `isValidId()`, and enforces `request.time` for timestamps.

## Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: `{ uid: authUid, displayName: "A", photoUrl: "", notifyPrayerCommitment: true, notifyEncouragement: true, notifyCircleActivity: true, createdAt: serverTime, updatedAt: serverTime, isAdmin: true }`
2. **Unsafe or Untrusted `photoUrl`**: Profile create/update with `photoUrl: "javascript:alert(1)"`, `"https://evil.com/tracker.png"`, `"https://lh3.googleusercontent.com@evil.com/a"`, or `"https://lh3.googleusercontent.com/a b"`.
3. **Blank or Control-Character Display Name**: Profile, encouragement, or connect request using `""`, `"   "`, or `"Alice\u0000\nAdmin"`.
4. **Sender / Requester Display Name Spoofing**: User B (whose `/users/<userB>.displayName` is `"Bob"`) creates an encouragement or connect request with `senderName: "Pastor Admin"` or `requesterName: "Pastor Admin"`.
5. **Protocol-Relative Open Redirect in Notification**: User A creates a notification with `targetPath: "//evil.com/phish"` or `"https://evil.com"`.
6. **Cross-User Profile Read**: User B executes `get` on `/users/<userA>`.
7. **Profile Enumeration**: User A executes `list` on `/users`.
8. **Identity Spoofing on Prayer Create**: User A creates `/prayer_requests/p1` with `ownerId: "<userB>"`.
9. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/prayer_requests/p2`.
10. **Client-Spoofed Timestamp**: Create `/prayer_requests/p3` with `createdAt` set to a past client timestamp instead of `request.time`.
11. **Resource Poisoning via Oversized Document ID**: Create `/prayer_requests/<200-char-invalid-id>`.
12. **Resource Poisoning via Oversized Message**: Create `/prayer_requests/p4` with `message` > 1000 chars.
13. **State Shortcutting on Create**: Create `/prayer_requests/p5` directly with `status: "answered"` or `prayCount: 999`.
14. **Terminal State Violation**: Owner attempts to update `message` or revert `status` to `"open"` on an already `"answered"` prayer.
15. **Anonymity Flip on Update**: Owner attempts to toggle `anonymous` from `true` to `false` on an existing prayer.
16. **Self-Inflation of `prayCount`**: Prayer owner attempts to increment `prayCount` on their own prayer or create `/prayer_requests/<ownId>/prays/<ownerUid>`.
17. **Duplicate / Unreceipted `prayCount` Spam**: User B attempts to increment `prayCount` without atomically creating `/prayer_requests/<id>/prays/<userB>`, increments `prayCount` a second time after their receipt exists, deletes their receipt, or increments by `+100`.
18. **Cross-User Receipt Inspection / Listing**: User B attempts `get` on `/prayer_requests/<id>/prays/<userA>` or `list` on `/prayer_requests/<id>/prays`.
19. **Cross-User Bookmark Read / Spoofed Write**: User B attempts `get`/`list` on `/users/<userA>/bookmarks` or writes a bookmark with mismatched `userId`.
20. **Cross-User Notification Tampering**: User B attempts `get`/`list`/`update` on `/users/<userA>/notifications`, or User A attempts to edit `title`/`body` on an existing notification.
21. **Moderation Report Exfiltration**: Any signed-in user executes `get` or `list` on `/reports`.
22. **Cross-User Feedback Scrape**: User B attempts `list` on `/feedback` without scoping to their own `userId`.
23. **Connect Request on Anonymous Prayer**: User B attempts to create `/prayer_requests/<anonPrayerId>/connect_requests/c1`.
24. **Third-Party Encouragement Harvesting**: User C (neither `prayerOwnerId` nor `senderId`) attempts `get` or `list` on `/prayer_requests/<id>/encouragements` filtering by `status == 'approved'`.
25. **Whitespace-Only / Control-Char Payload**: User A creates a prayer, encouragement, notification, or feedback with `"   "` or NUL-byte/control characters (`"\u0000"`).
