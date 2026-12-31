# Security Specification — Delta Force 1 : Shadow Protocol

## Data Invariants
1. Every document in `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`. No listing or cross-user reads are allowed.
2. Every document in `/leaderboard/{userId}` contains zero PII (callsign + numeric game stats only). Anyone may view the leaderboard, while only the verified authenticated owner (`request.auth.uid == userId`) can create or update their own entry.
3. All writes enforce strict key allowlists (`hasAll` + `hasOnly`), bounded string/array sizes, non-negative finite numbers, `ownerId == request.auth.uid`, and `updatedAt == request.time`.
4. Deletes are disallowed on both collections so stats/saves cannot be wiped maliciously via client rules.

## Dirty Dozen Adversarial Payloads
1. Shadow field injection on `/users/{uid}` (`isAdmin: true`). -> DENIED by `hasOnly`.
2. Owner spoofing (`ownerId: "victim-uid"`). -> DENIED by `ownerId == request.auth.uid`.
3. Cross-user read of `/users/other-uid`. -> DENIED by `isOwner(userId)`.
4. Unbounded `clearedMissions` array (500 entries). -> DENIED by `.size() <= 40`.
5. Unbounded `secretsFound` array (100 entries). -> DENIED by `.size() <= 10`.
6. Client-forged `updatedAt` timestamp in the future. -> DENIED by `updatedAt == request.time`.
7. Negative `kills` or `dCoins` value (`-999`). -> DENIED by `>= 0`.
8. Oversized callsign string (200 chars). -> DENIED by `.size() <= 16`.
9. Malicious doc ID containing slashes/spaces/1KB junk. -> DENIED by `isValidId`.
10. Unverified email account writing to `/leaderboard/{uid}`. -> DENIED by `email_verified == true`.
11. Mutating `ownerId` on update. -> DENIED by `incoming().ownerId == existing().ownerId`.
12. Deleting another user's leaderboard entry. -> DENIED by `allow delete: if false`.
