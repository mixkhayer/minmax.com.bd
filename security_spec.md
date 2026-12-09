# Firestore Security Specification & Dirty Dozen Payloads (Phase 0)

## 1. Data Invariants
1. All documents belong strictly to an authenticated Firebase user with a verified email (`request.auth.token.email_verified == true`).
2. `ownerUid` on `user_settings`, `workspace_links`, and `rack_project_notes` must equal `request.auth.uid` on creation and remain immutable on update.
3. All document IDs (`userId`, `linkId`, `noteId`) and `googleFileId` must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
4. All `createdAt` and `updatedAt` timestamps must match `request.time`; `createdAt` is immutable on updates.
5. Terminal state locking: once `workspace_links.status == 'archived'` or `rack_project_notes.status == 'archived'`, updates are denied unless performed by a verified admin.
6. Only `https://docs.google.com/`, `https://drive.google.com/`, or `https://slides.google.com/` URLs are allowed in `webViewUrl`.
7. No blanket `list` or `get`: list queries and single-doc reads are strictly restricted to `resource.data.ownerUid == request.auth.uid` or verified admin.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: `create /workspace_links/l1` without `request.auth`.
2. **Unverified Email Write**: `create /workspace_links/l1` with `email_verified: false`.
3. **Identity Spoofing**: `create /workspace_links/l1` with `ownerUid: "other-user"` != `request.auth.uid`.
4. **Shadow Field Injection**: `create /workspace_links/l1` including extra `"isAdmin": true`.
5. **Cross-Tenant List Read**: `list /workspace_links` without filtering `ownerUid == request.auth.uid`.
6. **Non-Owner Get**: `get /user_settings/victimUid` from a non-admin `attackerUid`.
7. **ID Poisoning**: `create /workspace_links/invalid id with spaces and $$$` or length > 128.
8. **XSS / Unsafe URL Scheme**: `create /workspace_links/l2` with `webViewUrl: "javascript:alert(1)"`.
9. **Client Timestamp Forgery**: `create /rack_project_notes/n1` with `createdAt: Timestamp(1999-01-01)`.
10. **Immutable Owner Mutation**: `update /rack_project_notes/n1` changing `ownerUid`.
11. **Terminal State Bypass**: `update /rack_project_notes/n1` changing `summary` after `status == "archived"`.
12. **Admin Email Spoof**: request with `email: "junayedsorkar@gmail.com"` and `email_verified: false`.
