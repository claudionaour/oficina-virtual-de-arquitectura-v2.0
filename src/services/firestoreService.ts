import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  isSuperAdminUser,
  OperationType,
  PLAN_QUOTAS,
} from '../lib/firebase';
import type {
  ActivePlanId,
  FirestorePaymentRecord,
  FirestoreProjectRecord,
  HouseConfig,
  ProjectWorkflowStatus,
  QuotePlan,
  UserAccountProfile,
  UserPrivatePii,
  UserProfileType,
} from '../types/architecture';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

/**
 * Strips undefined keys recursively so Firestore never receives invalid `undefined` values.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function ensureUserAccountDocument(
  user: User,
  overrides?: {
    displayName?: string;
    profileType?: UserProfileType;
    phone?: string;
    rut?: string;
    commune?: string;
  }
): Promise<{ profile: UserAccountProfile; pii: UserPrivatePii }> {
  const userRef = doc(db, 'users', user.uid);
  const piiRef = doc(db, 'users', user.uid, 'private', 'info');
  const isSuper = isSuperAdminUser(user);

  try {
    const snap = await getDoc(userRef);
    const piiSnap = await getDoc(piiRef);

    if (!snap.exists()) {
      const profilePayload: UserAccountProfile = {
        uid: user.uid,
        displayName:
          overrides?.displayName?.trim() ||
          user.displayName?.trim() ||
          user.email?.split('@')[0] ||
          'Usuario',
        profileType: overrides?.profileType ?? (isSuper ? 'arquitecto' : 'persona'),
        role: isSuper ? 'superadmin' : 'user',
        activePlanId: isSuper ? 'empresa_plus' : 'sin_plan',
        paymentStatus: isSuper ? 'ilimitado' : 'pendiente',
        maxProjects: isSuper ? 9999 : 0,
        projectsCount: 0,
      };

      const piiPayload: UserPrivatePii = {
        uid: user.uid,
        email: user.email || 'sin-correo@local.cl',
        phone: overrides?.phone?.trim() || '',
        rut: overrides?.rut?.trim() || '',
        commune: overrides?.commune?.trim() || '',
      };

      const batch = writeBatch(db);
      batch.set(userRef, {
        ...profilePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(piiRef, {
        ...piiPayload,
        updatedAt: serverTimestamp(),
      });
      if (isSuper) {
        batch.set(doc(db, 'admins', user.uid), {
          uid: user.uid,
          email: user.email || '',
          grantedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return { profile: profilePayload, pii: piiPayload };
    }

    const existingProfile = snap.data() as UserAccountProfile;

    // Ensure superadmin always holds unlimited free access
    if (isSuper && (existingProfile.role !== 'superadmin' || existingProfile.paymentStatus !== 'ilimitado')) {
      await updateDoc(userRef, {
        role: 'superadmin',
        activePlanId: 'empresa_plus',
        paymentStatus: 'ilimitado',
        maxProjects: 9999,
        updatedAt: serverTimestamp(),
      });
      existingProfile.role = 'superadmin';
      existingProfile.activePlanId = 'empresa_plus';
      existingProfile.paymentStatus = 'ilimitado';
      existingProfile.maxProjects = 9999;
    }

    const existingPii: UserPrivatePii = piiSnap.exists()
      ? (piiSnap.data() as UserPrivatePii)
      : { uid: user.uid, email: user.email || '' };

    if (!piiSnap.exists()) {
      await setDoc(piiRef, {
        ...existingPii,
        updatedAt: serverTimestamp(),
      });
    }

    return { profile: existingProfile, pii: existingPii };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateOwnProfileDetails(
  user: User,
  data: {
    displayName: string;
    profileType: UserProfileType;
    phone: string;
    rut: string;
    commune: string;
  }
): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const piiRef = doc(db, 'users', user.uid, 'private', 'info');
  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: data.displayName.trim().slice(0, 120),
      profileType: data.profileType,
      updatedAt: serverTimestamp(),
    });
    batch.update(piiRef, {
      email: user.email || '',
      phone: data.phone.trim().slice(0, 40),
      rut: data.rut.trim().slice(0, 24),
      commune: data.commune.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }
}

/**
 * Atomically records a verified plan payment and upgrades the user's active plan & project quota.
 */
export async function activatePaidPlanWithReceipt(params: {
  user: User;
  plan: QuotePlan;
  paymentMethod: 'flow_webpay' | 'khipu_transferencia';
  transactionCode: string;
  paidAmountClp: number;
}): Promise<FirestorePaymentRecord> {
  const { user, plan, paymentMethod, transactionCode, paidAmountClp } = params;
  const paymentId = sanitizeId(`PAY_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const paymentRef = doc(db, 'payments', paymentId);
  const userRef = doc(db, 'users', user.uid);
  const quota = PLAN_QUOTAS[plan.id] ?? 1;

  const paymentDoc: FirestorePaymentRecord = {
    id: paymentId,
    ownerId: user.uid,
    planId: plan.id,
    planName: plan.name.slice(0, 80),
    paymentMethod,
    transactionCode: transactionCode.slice(0, 64),
    amountClp: Math.max(29990, Math.round(paidAmountClp)),
    maxProjectsGranted: quota,
    status: 'pagado',
  };

  try {
    const batch = writeBatch(db);
    batch.set(paymentRef, {
      ...paymentDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      activePlanId: plan.id,
      paymentStatus: 'pagado',
      maxProjects: quota,
      lastPaymentId: paymentId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return paymentDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export function canUserCreateProject(
  user: User | null,
  profile: UserAccountProfile | null
): { allowed: boolean; reason?: string } {
  if (!user || !profile) {
    return {
      allowed: false,
      reason: 'Inicia sesión con tu cuenta de usuario para crear o guardar proyectos.',
    };
  }
  if (isSuperAdminUser(user) || profile.role === 'superadmin') {
    return { allowed: true };
  }
  if (profile.paymentStatus === 'pendiente' || profile.activePlanId === 'sin_plan') {
    return {
      allowed: false,
      reason: 'Necesitas contratar y pagar un plan activo (desde Pack Inicia) para crear proyectos.',
    };
  }
  if (profile.projectsCount >= profile.maxProjects) {
    return {
      allowed: false,
      reason: `Alcanzaste el límite de ${profile.maxProjects} proyecto(s) de tu plan actual. Mejora tu plan para crear más.`,
    };
  }
  return { allowed: true };
}

export async function createPlanGatedProject(params: {
  user: User;
  profile: UserAccountProfile;
  config: HouseConfig;
  totalAreaM2: number;
  projectEstimateClp: number;
  commune: string;
  status?: ProjectWorkflowStatus;
}): Promise<FirestoreProjectRecord> {
  const { user, profile, config, totalAreaM2, projectEstimateClp, commune, status } = params;
  const projectId = sanitizeId(`PRJ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const projectRef = doc(db, 'projects', projectId);
  const userRef = doc(db, 'users', user.uid);
  const isSuper = isSuperAdminUser(user);

  const cleanConfig = stripUndefined({
    ...config,
    customName: (config.customName || 'Proyecto Sin Nombre').slice(0, 140),
  });

  const payload: FirestoreProjectRecord = {
    id: projectId,
    ownerId: user.uid,
    ownerName: (profile.displayName || user.displayName || 'Usuario').slice(0, 120),
    name: cleanConfig.customName,
    planId: isSuper ? 'superadmin_ilimitado' : profile.activePlanId,
    status: status ?? 'En diseño',
    system: cleanConfig.system,
    commune: (commune || 'Chile').slice(0, 100),
    totalAreaM2: Number(Math.max(1, totalAreaM2).toFixed(1)),
    projectEstimateClp: Math.max(0, Math.round(projectEstimateClp)),
    config: cleanConfig,
  };

  try {
    const batch = writeBatch(db);
    batch.set(projectRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      projectsCount: (profile.projectsCount ?? 0) + 1,
      lastProjectId: projectId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateExistingProject(params: {
  projectId: string;
  config: HouseConfig;
  totalAreaM2: number;
  projectEstimateClp: number;
  commune?: string;
}): Promise<void> {
  const { projectId, config, totalAreaM2, projectEstimateClp, commune } = params;
  const cleanConfig = stripUndefined({
    ...config,
    customName: (config.customName || 'Proyecto').slice(0, 140),
  });
  const ref = doc(db, 'projects', projectId);
  try {
    await updateDoc(ref, {
      name: cleanConfig.customName,
      system: cleanConfig.system,
      commune: (commune || 'Chile').slice(0, 100),
      totalAreaM2: Number(Math.max(1, totalAreaM2).toFixed(1)),
      projectEstimateClp: Math.max(0, Math.round(projectEstimateClp)),
      config: cleanConfig,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deletePlanGatedProject(params: {
  user: User;
  profile: UserAccountProfile;
  projectId: string;
}): Promise<void> {
  const { user, profile, projectId } = params;
  const projectRef = doc(db, 'projects', projectId);
  const userRef = doc(db, 'users', user.uid);
  try {
    const batch = writeBatch(db);
    batch.delete(projectRef);
    if (profile.uid === user.uid && profile.projectsCount > 0) {
      batch.update(userRef, {
        projectsCount: Math.max(0, profile.projectsCount - 1),
        lastProjectId: projectId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  onChange: (profile: UserAccountProfile | null) => void
): Unsubscribe {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      onChange(snap.exists() ? (snap.data() as UserAccountProfile) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  );
}

export function subscribeUserProjects(
  user: User,
  onChange: (projects: FirestoreProjectRecord[]) => void
): Unsubscribe {
  const isSuper = isSuperAdminUser(user);
  const col = collection(db, 'projects');
  const q = isSuper
    ? query(col, orderBy('updatedAt', 'desc'))
    : query(col, where('ownerId', '==', user.uid), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => {
        const data = d.data() as FirestoreProjectRecord;
        const ts = (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.();
        return { ...data, createdAtMs: ts ?? Date.now() };
      });
      onChange(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'projects');
    }
  );
}

// ── SUPERADMIN OPERATIONS (naourclaudio@gmail.com) ──

export async function adminFetchAllUsers(): Promise<
  Array<UserAccountProfile & { privateInfo?: UserPrivatePii | null }>
> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    const users = snap.docs.map((d) => d.data() as UserAccountProfile);
    const enriched = await Promise.all(
      users.map(async (u) => {
        try {
          const pSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'info'));
          return {
            ...u,
            privateInfo: pSnap.exists() ? (pSnap.data() as UserPrivatePii) : null,
          };
        } catch {
          return { ...u, privateInfo: null };
        }
      })
    );
    return enriched;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminAssignPlanToUser(params: {
  targetUid: string;
  planId: ActivePlanId;
  paymentStatus: 'pendiente' | 'pagado' | 'ilimitado';
  maxProjects: number;
}): Promise<void> {
  const { targetUid, planId, paymentStatus, maxProjects } = params;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      activePlanId: planId,
      paymentStatus,
      maxProjects: Math.max(0, Math.round(maxProjects)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminCreateUserProfile(params: {
  displayName: string;
  email: string;
  phone?: string;
  rut?: string;
  commune?: string;
  profileType: UserProfileType;
  planId: ActivePlanId;
  paymentStatus: 'pendiente' | 'pagado' | 'ilimitado';
}): Promise<UserAccountProfile> {
  const uid = sanitizeId(`USR_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const maxProjects = params.paymentStatus === 'ilimitado' ? 9999 : PLAN_QUOTAS[params.planId] ?? 0;

  const profile: UserAccountProfile = {
    uid,
    displayName: params.displayName.trim().slice(0, 120),
    profileType: params.profileType,
    role: 'user',
    activePlanId: params.planId,
    paymentStatus: params.paymentStatus,
    maxProjects,
    projectsCount: 0,
  };

  const pii: UserPrivatePii = {
    uid,
    email: params.email.trim().slice(0, 160),
    phone: (params.phone || '').trim().slice(0, 40),
    rut: (params.rut || '').trim().slice(0, 24),
    commune: (params.commune || '').trim().slice(0, 100),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'private', 'info'), {
      ...pii,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

export async function adminUpdateProjectStatus(
  projectId: string,
  status: ProjectWorkflowStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
  }
}
