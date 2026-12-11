# Security Specification — HadirKu Firestore Architecture

## 1. Data Invariants
1. **Master System Status Isolation (`system/status`)**: `system/status` stores only non-PII initialization flags (`initialized`, `adminCount`, `updatedAt`). It cannot be listed (`allow list: if false`), cannot be overwritten by non-admins once created, and can only be initialized once atomically alongside the first Master Admin grant.
2. **Trusted RBAC Root (`admins/{uid}` & `user_links/{uid}`)**: Admin privileges are never inferred from client claims. `admins/{uid}` may only be created by an existing admin, by the bootstrapped admin email (`email_verified == true`), during first-time atomic initialization (`existsAfter(/system/status)`), or when matching a pre-registered active `admin_users` email (`email_verified == true`). Non-admin users cannot elevate `role` in `user_links/{uid}` beyond their assigned `employees/{userId}.base_role`.
3. **PII Split Collection (`employees` vs `employees_private`)**: `email` and `no_hp` are isolated in `employees_private/{employeeId}` and readable only by `isAdmin()` or the owner (`uid == request.auth.uid` or `email == request.auth.token.email`).
4. **No Plaintext Passwords**: `admin_users` and `employees` never store plaintext passwords. Credential verification uses salted SHA-256 bindings in `login_bindings/{lookupKey}` with `allow list: if false`.
5. **Identity Integrity & Ownership**: User-authored records (`regular_attendances`, `event_attendances`, `field_reports`, `gps_tracks`) bind `ownerUid == request.auth.uid` on creation (unless created by an admin/manager) and forbid overwriting `ownerUid`, `employee_id`, or `createdAt` on update.
6. **Field Report State & Discussion Integrity**: Only the sender, direct `manager_id`, `recipient_ids`, or an admin can access or reply to a field report. Only authorized managers, recipients, or admins can transition `resolution_status`.
7. **Temporal & Volumetric Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`. Every string and list has explicit `.size()` bounds. Every document ID matches `^[a-zA-Z0-9_-]+$`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Writing `employees/EMP-999` with `request.auth == null`.
2. **Unverified Email Write**: Writing `regular_attendances/REG-1` with `email_verified: false`.
3. **Admin Privilege Escalation**: Non-admin creating `admins/{attackerUid}` after `system/status` already exists.
4. **Role Self-Elevation in `user_links`**: Employee creating `user_links/{uid}` with `role: "admin"` when `employees/{userId}.base_role == "employee"`.
5. **Blanket `login_bindings` Enumeration**: Running a collection `list` query against `login_bindings`.
6. **PII Read Leak**: Non-admin employee attempting `get` or `list` on another employee's `employees_private/{otherId}`.
7. **Shadow Field Injection**: Creating `locations/loc-1` with an extra unexpected key `isVerified: true`.
8. **ID Poisoning**: Creating `levels/../../bad$id` or a >128-character document ID.
9. **Spoofed Owner Check-In**: Employee A creating `regular_attendances/REG-2` with `ownerUid: "other-uid"`.
10. **Immortal Field Tampering**: Updating `regular_attendances/REG-1` and mutating `employee_id` or `createdAt`.
11. **Backdated Server Timestamp**: Creating `events/EVT-1` with a client-forged `createdAt` not equal to `request.time`.
12. **Unauthorized Resolution Status Override**: Non-recipient employee updating `resolution_status: "Selesai"` on another employee's `field_reports/REP-1`.
