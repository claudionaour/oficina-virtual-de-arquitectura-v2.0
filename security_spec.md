# Security Specification — Oficina Virtual de Arquitectura

## 1. Data Invariants
1. **Identity & Superadmin Invariant**: Only an authenticated user with `email_verified == true` and `email == 'naourclaudio@gmail.com'` (or an existing `/admins/{uid}` record) holds superadmin privileges. Unverified email tokens cannot claim superadmin privileges.
2. **Self-Role Escalation Prevention**: Regular users creating `/users/{userId}` MUST initialize `role == 'user'`, `activePlanId == 'sin_plan'`, `paymentStatus == 'pendiente'`, `maxProjects == 0`, and `projectsCount == 0`.
3. **PII Isolation Invariant**: Personal identifiers (`email`, `phone`, `rut`) live in `/users/{userId}/private/info` and both `/users/{userId}` and `/users/{userId}/private/{docId}` reject reads from any non-owner, non-superadmin user.
4. **Atomic Payment & Plan Activation Invariant**: A regular user can only transition their `/users/{userId}` document to `paymentStatus == 'pagado'` with an atomic `WriteBatch` that simultaneously creates a valid `/payments/{paymentId}` document matching `planId` and `maxProjectsGranted` with `amountClp >= 29990`.
5. **Plan Quota Enforcement Invariant**: A regular user cannot create `/projects/{projectId}` unless their `/users/{userId}` document has `paymentStatus in ['pagado', 'ilimitado']` AND `projectsCount < maxProjects`, and the batch atomically increments `projectsCount` on `/users/{userId}`. Superadmin (`naourclaudio@gmail.com`) has unlimited free creation.
6. **Terminal State Locking**: Once a project reaches `'Aprobada para obra'` or `'Retracto / Cancelada'`, regular users cannot overwrite it; only superadmin can adjust terminal states.
7. **Server Timestamps & Immortality**: `createdAt`, `uid`, and `ownerId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Spoof**: Token `{ email: 'naourclaudio@gmail.com', email_verified: false }` reading `/users/otherUid` -> `PERMISSION_DENIED`.
2. **Self-Assigned Superadmin on Registration**: User `u1` creates `/users/u1` with `{ role: 'superadmin', paymentStatus: 'ilimitado', maxProjects: 999 }` -> `PERMISSION_DENIED`.
3. **Free Plan Upgrade without Payment Receipt**: User `u1` updates `/users/u1` directly to `{ activePlanId: 'empresa_plus', paymentStatus: 'pagado', maxProjects: 999 }` without atomic `/payments/{id}` -> `PERMISSION_DENIED`.
4. **Project Creation Without Paid Plan**: User `u1` with `paymentStatus: 'pendiente', maxProjects: 0` attempts to create `/projects/p1` -> `PERMISSION_DENIED`.
5. **Project Quota Bypass**: User `u1` with `pack_inicia` (`maxProjects: 1`, `projectsCount: 1`) attempts to create `/projects/p2` -> `PERMISSION_DENIED`.
6. **Shadow Ghost Field Injection**: User `u1` creates `/projects/p1` with extra field `{ isVerifiedAdmin: true }` -> `PERMISSION_DENIED`.
7. **PII Blanket Read Scrape**: Authenticated `u2` attempts `get` on `/users/u1/private/info` -> `PERMISSION_DENIED`.
8. **Query Trust Bypass**: Authenticated `u2` issues `list` on `/projects` without `where('ownerId', '==', 'u2')` -> `PERMISSION_DENIED`.
9. **Owner Hijack on Update**: User `u1` updates `/projects/p1` attempting to set `ownerId: 'u2'` -> `PERMISSION_DENIED`.
10. **Terminal State Overwrite**: User `u1` updates `/projects/p1` after `status == 'Aprobada para obra'` -> `PERMISSION_DENIED`.
11. **Zero-Amount Payment Forgery**: User `u1` creates `/payments/pay1` with `{ amountClp: 0, paymentMethod: 'cortesia_admin', maxProjectsGranted: 999 }` -> `PERMISSION_DENIED`.
12. **ID Poisoning / Resource Exhaustion**: User `u1` writes `/projects/${'A'.repeat(200)}` or `name` > 140 chars -> `PERMISSION_DENIED`.
