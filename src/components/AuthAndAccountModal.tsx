import React, { useEffect, useState } from 'react';
import {
  X,
  UserCheck,
  Shield,
  LogOut,
  CreditCard,
  Check,
  Loader2,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QUOTE_PLANS } from '../data/catalog';
import {
  auth,
  googleProvider,
  isSuperAdminUser,
  signInWithPopup,
  signOut,
} from '../lib/firebase';
import {
  ensureUserAccountDocument,
  updateOwnProfileDetails,
} from '../services/firestoreService';
import type {
  QuotePlan,
  UserAccountProfile,
  UserPrivatePii,
  UserProfileType,
} from '../types/architecture';

interface AuthAndAccountModalProps {
  isOpen: boolean;
  user: User | null;
  profile: UserAccountProfile | null;
  pii: UserPrivatePii | null;
  onClose: () => void;
  onProfileSynced: (profile: UserAccountProfile, pii: UserPrivatePii) => void;
  onOpenCheckout: (planId: QuotePlan['id']) => void;
}

export const AuthAndAccountModal: React.FC<AuthAndAccountModalProps> = ({
  isOpen,
  user,
  profile,
  pii,
  onClose,
  onProfileSynced,
  onOpenCheckout,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [profileType, setProfileType] = useState<UserProfileType>('persona');
  const [phone, setPhone] = useState('');
  const [rut, setRut] = useState('');
  const [commune, setCommune] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(profile?.displayName || user?.displayName || '');
      setProfileType(profile?.profileType || 'persona');
      setPhone(pii?.phone || '');
      setRut(pii?.rut || '');
      setCommune(pii?.commune || '');
      setStatusMsg(null);
      setErrorMsg(null);
    }
  }, [isOpen, profile, pii, user]);

  if (!isOpen) return null;

  const isSuper = isSuperAdminUser(user);
  const activePlan =
    QUOTE_PLANS.find((p) => p.id === profile?.activePlanId) ?? null;

  const handleGoogleAuth = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const synced = await ensureUserAccountDocument(cred.user, {
        displayName: displayName.trim() || cred.user.displayName || undefined,
        profileType,
        phone,
        rut,
        commune,
      });
      onProfileSynced(synced.profile, synced.pii);
      setStatusMsg(
        isSuperAdminUser(cred.user)
          ? 'Sesión Superadministrador iniciada con acceso ilimitado y gratuito.'
          : 'Cuenta verificada e iniciada correctamente.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos completar el inicio de sesión con Google.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!displayName.trim()) {
      setErrorMsg('Ingresa tu nombre completo o razón social.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateOwnProfileDetails(user, {
        displayName: displayName.trim(),
        profileType,
        phone,
        rut,
        commune,
      });
      if (profile) {
        onProfileSynced(
          { ...profile, displayName: displayName.trim(), profileType },
          { uid: user.uid, email: user.email || '', phone, rut, commune }
        );
      }
      setStatusMsg('Datos de cuenta guardados correctamente.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al actualizar tus datos.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Cuenta de Usuario y Plan Activo"
    >
      <div className="bg-[#131C2E] border border-slate-700 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-auto text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 bg-[#0D1524]">
          <div>
            <h2 className="font-display font-bold text-lg text-white">
              {user ? 'Mi Cuenta y Plan Activo' : 'Crear Cuenta o Iniciar Sesión'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Oficina Virtual de Arquitectura · Acceso sincronizado por usuario y plan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-700 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {!user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0D1524] border border-slate-700 space-y-2 text-xs text-slate-300">
                <div className="font-semibold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-sky-400" />
                  Registro e inicio seguro de usuarios
                </div>
                <p>
                  Completa tus datos opcionales abajo y crea o inicia tu cuenta con Google para guardar proyectos según tu plan contratado y pagado en Flow.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-200 mb-1">
                    Nombre completo / Empresa
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej. María José Soto"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-200 mb-1">
                    Perfil de usuario
                  </label>
                  <select
                    value={profileType}
                    onChange={(e) => setProfileType(e.target.value as UserProfileType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                  >
                    <option value="persona">Persona / Propietario</option>
                    <option value="constructora">Constructora</option>
                    <option value="arquitecto">Arquitecto / Dibujante</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-200 mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+56 9 8765 4321"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-200 mb-1">
                    Comuna
                  </label>
                  <input
                    type="text"
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    placeholder="Ej. Puerto Varas"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleAuth}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-400 text-slate-950 text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Conectando cuenta...
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Crear cuenta / Ingresar con Google
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Plan & Role Status Banner */}
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  isSuper
                    ? 'bg-emerald-950/60 border-emerald-600'
                    : profile?.paymentStatus === 'pagado'
                    ? 'bg-sky-950/60 border-sky-600'
                    : 'bg-[#0D1524] border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isSuper ? (
                      <Shield className="w-4 h-4 text-emerald-300" />
                    ) : (
                      <UserCheck className="w-4 h-4 text-sky-400" />
                    )}
                    <span className="font-display font-semibold text-sm text-white">
                      {user.email}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-sky-300">
                    {isSuper
                      ? 'SUPERADMINISTRADOR · USO ILIMITADO Y GRATUITO'
                      : profile?.paymentStatus === 'pagado'
                      ? `Plan ${activePlan?.name || profile.activePlanId} · Activo`
                      : 'Sin plan pagado activo'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-700/70 text-xs">
                  <div>
                    <div className="text-slate-400">Estado de pago</div>
                    <div className="font-semibold text-white mt-0.5 capitalize">
                      {isSuper ? 'Ilimitado gratis' : profile?.paymentStatus || 'pendiente'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Proyectos creados</div>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {profile?.projectsCount ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Cupo del plan</div>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {isSuper || (profile?.maxProjects ?? 0) >= 999
                        ? 'Ilimitado'
                        : `${profile?.maxProjects ?? 0} proyecto(s)`}
                    </div>
                  </div>
                </div>

                {!isSuper && (profile?.paymentStatus !== 'pagado' || (profile?.projectsCount ?? 0) >= (profile?.maxProjects ?? 0)) && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCheckout('pack_inicia');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Activar o mejorar plan en Flow
                    </button>
                  </div>
                )}
              </div>

              {/* Editable Profile Form */}
              <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-200 mb-1">
                      Nombre completo / Empresa
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-200 mb-1">
                      Perfil
                    </label>
                    <select
                      value={profileType}
                      onChange={(e) => setProfileType(e.target.value as UserProfileType)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                    >
                      <option value="persona">Persona / Propietario</option>
                      <option value="constructora">Constructora</option>
                      <option value="arquitecto">Arquitecto / Dibujante</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-200 mb-1">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-200 mb-1">
                      RUT
                    </label>
                    <input
                      type="text"
                      value={rut}
                      onChange={(e) => setRut(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-200 mb-1">
                    Comuna
                  </label>
                  <input
                    type="text"
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-700">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Cerrar sesión
                  </button>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Guardar datos
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
