import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  ArrowUpRight,
  MessageCircle,
  FileText,
  Mail,
  Bell,
  Check,
  Loader2,
  X,
  Plus,
  Trash2,
  Shield,
  CreditCard,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QUOTE_PLANS, SYSTEM_DETAILS } from '../data/catalog';
import { isSuperAdminUser } from '../lib/firebase';
import { canUserCreateProject } from '../services/firestoreService';
import { formatClp } from '../utils/architectureEngine';
import type {
  EmailNotificationPreferences,
  FirestoreProjectRecord,
  HouseConfig,
  NotificationDispatchResult,
  ProjectWorkflowStatus,
  QuotePlan,
  QuoteRequestRecord,
  QuoteStatus,
  UserAccountProfile,
} from '../types/architecture';

interface QuotesDashboardProps {
  quotes: QuoteRequestRecord[];
  loading: boolean;
  currentUser?: User | null;
  userProfile?: UserAccountProfile | null;
  projects?: FirestoreProjectRecord[];
  savingProject?: boolean;
  onSaveCurrentProject?: () => Promise<void>;
  onLoadProject?: (config: HouseConfig, projectId: string) => void;
  onDeleteProject?: (projectId: string) => Promise<void>;
  onProjectStatusChange?: (
    projectId: string,
    status: ProjectWorkflowStatus
  ) => Promise<void>;
  onOpenAuthModal?: () => void;
  onOpenCheckout?: (planId: QuotePlan['id']) => void;
  onLoadConfig: (config: HouseConfig) => void;
  onStatusChange: (
    id: string,
    status: QuoteStatus
  ) => Promise<NotificationDispatchResult | null>;
}

const STATUS_FILTERS: Array<'Todas' | QuoteStatus> = [
  'Todas',
  'En proceso',
  'Aprobada',
  'Pagada · En revisión técnica',
  'Cotización emitida',
  'Aprobada para obra',
  'Solicitud recibida',
];

export const QuotesDashboard: React.FC<QuotesDashboardProps> = ({
  quotes,
  loading,
  currentUser = null,
  userProfile = null,
  projects = [],
  savingProject = false,
  onSaveCurrentProject,
  onLoadProject,
  onDeleteProject,
  onProjectStatusChange,
  onOpenAuthModal,
  onOpenCheckout,
  onLoadConfig,
  onStatusChange,
}) => {
  const [filter, setFilter] = useState<'Todas' | QuoteStatus>('Todas');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<EmailNotificationPreferences>({
    enabled: false,
    email: '',
    notifyOnApproved: true,
    notifyOnInProgress: true,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null);
  const [prefsErrorMsg, setPrefsErrorMsg] = useState<string | null>(null);
  const [inquiries,setInquiries] = useState<Array<{id:string;name:string;contact:string;message:string;createdAt:string}>>([]);
  useEffect(()=>{
    if (!currentUser || !isSuperAdminUser(currentUser)) return;
    let active=true;
    currentUser.getIdToken().then(token=>fetch('/api/inquiries',{headers:{Authorization:'Bearer '+token}}))
      .then(async response=>{
        if(!response.ok) throw new Error();
        const data=await response.json();
        if(active) setInquiries(data.inquiries);
      }).catch(()=>{if(active) setPrefsErrorMsg('No se pudieron leer las consultas.');});
    return ()=>{active=false;};
  },[currentUser]);
  const [lastDispatch, setLastDispatch] =
    useState<NotificationDispatchResult | null>(null);

  useEffect(() => {
    let active = true;
    if (!currentUser || !isSuperAdminUser(currentUser)) return;
    currentUser.getIdToken()
      .then(token => fetch('/api/notifications/preferences', {headers:{Authorization:'Bearer ' + token}}))
      .then(res => { if (!res.ok) throw new Error(); return res.json(); })
      .then((data) => {
        if (active && data?.preferences) {
          setPrefs(data.preferences);
        }
      })
      .catch(() => { if (active) setPrefsErrorMsg('No se pudieron cargar las preferencias.'); })
      .finally(() => {
        if (active) setLoadingPrefs(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser]);

  const visibleQuotes =
    filter === 'Todas' ? quotes : quotes.filter((q) => q.status === filter);

  const handleStatusUpdate = async (id: string, status: QuoteStatus) => {
    setUpdatingId(id);
    try {
      const dispatch = await onStatusChange(id, status);
      if (dispatch) {
        setLastDispatch(dispatch);
      }
    } catch {
      setPrefsErrorMsg('No se pudo actualizar el estado. Vuelve a intentarlo.');
    } finally {
      setUpdatingId(null);
    }
  };

  const saveNotificationPreferences = async (
    nextPrefs: EmailNotificationPreferences
  ) => {
    setSavingPrefs(true);
    setPrefsErrorMsg(null);
    setPrefsSavedMsg(null);

    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await currentUser?.getIdToken() },
        body: JSON.stringify(nextPrefs),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || 'No se pudieron guardar las preferencias de notificación.'
        );
      }
      setPrefs(data.preferences);
      setPrefsSavedMsg(
        data.preferences.enabled
          ? `Notificaciones activadas para ${data.preferences.email}`
          : 'Notificaciones por correo desactivadas'
      );
    } catch (err) {
      setPrefsErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar preferencias.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePrefsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveNotificationPreferences(prefs);
  };

  const handleToggleEnabled = async () => {
    const nextEnabled = !prefs.enabled;
    const candidateEmail =
      prefs.email.trim() || quotes[0]?.applicantEmail || '';
    const nextPrefs: EmailNotificationPreferences = {
      ...prefs,
      enabled: nextEnabled,
      email: candidateEmail,
    };
    setPrefs(nextPrefs);
    if (!nextEnabled || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail)) {
      await saveNotificationPreferences(nextPrefs);
    } else {
      setPrefsErrorMsg(
        'Ingresa un correo válido y guarda para activar las notificaciones.'
      );
    }
  };

  return (
    <section id="proyectos" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 space-y-6 no-print">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Mis Proyectos y Solicitudes de Cotización
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Administra tus diseños guardados, revisa tus solicitudes de esta sesión y reabre cualquier plano en el visor 3D.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#131C2E] border border-slate-700 rounded-lg overflow-x-auto max-w-full">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === st
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Account Plan & Firestore Projects Panel */}
      {(() => {
        const isSuper = isSuperAdminUser(currentUser);
        const quotaGate = canUserCreateProject(currentUser, userProfile);
        const planMeta = QUOTE_PLANS.find((pl) => pl.id === userProfile?.activePlanId);
        return (
          <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#0D1524] border border-slate-600 flex items-center justify-center shrink-0">
                  {isSuper ? (
                    <Shield className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <FolderOpen className="w-4 h-4 text-sky-300" />
                  )}
                </div>
                <div>
                  <h3 className="font-display font-semibold text-sm text-white">
                    {currentUser
                      ? `Proyectos de ${userProfile?.displayName || currentUser.email}`
                      : 'Proyectos Guardados por Usuario y Plan'}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {isSuper
                      ? 'Cuenta Superadministrador (naourclaudio@gmail.com): acceso gratuito, proyectos ilimitados y control total.'
                      : currentUser && userProfile
                      ? userProfile.paymentStatus === 'pagado'
                        ? `Plan ${planMeta?.name || userProfile.activePlanId} activo · Cupos usados: ${userProfile.projectsCount} de ${userProfile.maxProjects >= 999 ? 'Ilimitados' : userProfile.maxProjects}.`
                        : 'Tu cuenta aún no registra un plan pagado activo. Contrata un plan desde Pack Inicia ($29.990 + IVA) para crear y guardar proyectos.'
                      : 'Crea una cuenta o inicia sesión para guardar proyectos y acceder a ellos según el cupo de tu plan pagado.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!currentUser && onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Crear cuenta / Ingresar
                  </button>
                )}

                {currentUser && quotaGate.allowed && onSaveCurrentProject && (
                  <button
                    type="button"
                    disabled={savingProject}
                    onClick={onSaveCurrentProject}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {savingProject ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Guardando proyecto...
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Guardar diseño actual como proyecto
                      </>
                    )}
                  </button>
                )}

                {currentUser && !quotaGate.allowed && onOpenCheckout && (
                  <button
                    type="button"
                    onClick={() => onOpenCheckout('pack_inicia')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Solicitar un plan
                  </button>
                )}
              </div>
            </div>

            {currentUser && !quotaGate.allowed && quotaGate.reason && (
              <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-700 text-xs text-amber-200">
                {quotaGate.reason}
              </div>
            )}

            {currentUser && projects.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-700/80">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl border border-slate-700 bg-[#0D1524] flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {p.id} · {p.commune}
                        </div>
                        <h4 className="font-display font-semibold text-sm text-white mt-0.5">
                          {p.name}
                        </h4>
                      </div>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-sky-950/70 text-sky-200 border border-sky-700 whitespace-nowrap shrink-0">
                        {p.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-[#131C2E] border border-slate-700 rounded-lg p-2.5">
                      <div>
                        <div className="text-slate-400">Superficie</div>
                        <div className="font-mono font-semibold text-white tabular-nums">
                          {p.totalAreaM2.toFixed(1)} m²
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Sistema</div>
                        <div className="font-medium text-white">
                          {SYSTEM_DETAILS[p.system].shortName}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Obra est.</div>
                        <div className="font-mono font-semibold text-white tabular-nums">
                          {formatClp(p.projectEstimateClp)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isSuper && onProjectStatusChange ? (
                        <select
                          value={p.status}
                          onChange={(e) =>
                            onProjectStatusChange(
                              p.id,
                              e.target.value as ProjectWorkflowStatus
                            )
                          }
                          className="text-xs border border-slate-600 rounded px-2 py-1 bg-[#131C2E] text-slate-100"
                        >
                          <option value="En diseño">En diseño</option>
                          <option value="Solicitud recibida">Solicitud recibida</option>
                          <option value="Pagada · En revisión técnica">Pagada · En revisión técnica</option>
                          <option value="En proceso">En proceso</option>
                          <option value="Cotización emitida">Cotización emitida</option>
                          <option value="Aprobada">Aprobada</option>
                          <option value="Aprobada para obra">Aprobada para obra</option>
                          <option value="Retracto / Cancelada">Retracto / Cancelada</option>
                        </select>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Plan: {p.planId}
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {onDeleteProject && (
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-600 text-xs text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Eliminar
                          </button>
                        )}
                        {onLoadProject && (
                          <button
                            type="button"
                            onClick={() => onLoadProject(p.config, p.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer"
                          >
                            Abrir en diseñador
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {isSuperAdminUser(currentUser) && (
      <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-950 border border-sky-700 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-sky-300" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-sm text-white">
                Notificaciones por Correo Electrónico
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Recibe un aviso automático en tu correo cuando el estado de cualquiera de tus cotizaciones cambie a <strong className="text-white">Aprobada</strong> o <strong className="text-white">En proceso</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            disabled={loadingPrefs || savingPrefs}
            onClick={handleToggleEnabled}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
              prefs.enabled
                ? 'bg-emerald-400 border-emerald-400 text-slate-950 hover:bg-emerald-300'
                : 'bg-[#0D1524] border-slate-600 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {prefs.enabled ? 'Notificaciones activas' : 'Activar notificaciones'}
          </button>
        </div>

        <form
          onSubmit={handlePrefsSubmit}
          className="pt-3 border-t border-slate-700/80 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end"
        >
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-200 mb-1">
              Correo electrónico de aviso
            </label>
            <input
              type="email"
              value={prefs.email}
              onChange={(e) => {
                setPrefs((prev) => ({ ...prev, email: e.target.value }));
                setPrefsSavedMsg(null);
                setPrefsErrorMsg(null);
              }}
              placeholder="tucorreo@ejemplo.cl"
              className="w-full px-3 py-2 rounded-lg border border-slate-600 text-xs text-white bg-[#0D1524] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div className="lg:col-span-5 flex flex-wrap items-center gap-4 pb-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.notifyOnApproved}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    notifyOnApproved: e.target.checked,
                  }))
                }
                className="rounded border-slate-600 accent-sky-400"
              />
              <span>
                Estado <strong className="text-emerald-300">Aprobada</strong>
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.notifyOnInProgress}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    notifyOnInProgress: e.target.checked,
                  }))
                }
                className="rounded border-slate-600 accent-sky-400"
              />
              <span>
                Estado <strong className="text-sky-300">En proceso</strong>
              </span>
            </label>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPrefs || loadingPrefs}
              className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {savingPrefs ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Guardar avisos
                </>
              )}
            </button>
          </div>
        </form>

        {prefsErrorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
            {prefsErrorMsg}
          </div>
        )}

        {prefsSavedMsg && !prefsErrorMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-xs text-emerald-200 flex items-center justify-between gap-2">
            <span>{prefsSavedMsg}</span>
            <button
              type="button"
              onClick={() => setPrefsSavedMsg(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
              aria-label="Cerrar mensaje"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {lastDispatch && (
          <div className="p-3 rounded-lg bg-sky-950/70 border border-sky-700 text-xs text-sky-100 flex items-center justify-between gap-3">
            <div>
              {lastDispatch.sent ? 'Correo aceptado para envío a' : 'Cambio registrado. No se envió correo a'} <strong>{lastDispatch.recipient}</strong>: la cotización <strong>{lastDispatch.quoteId}</strong> ({lastDispatch.projectName}) cambió a <strong>{lastDispatch.triggerStatus}</strong>.
            </div>
            <button
              type="button"
              onClick={() => setLastDispatch(null)}
              className="text-sky-300 hover:text-white shrink-0 cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>)}

      {isSuperAdminUser(currentUser) && (
        <details className="rounded-xl border border-slate-700 bg-slate-900 text-white p-5">
          <summary className="cursor-pointer">Consultas recibidas ({inquiries.length})</summary>
          {inquiries.map(row=><article key={row.id} className="mt-4 border-t border-slate-700 pt-3 break-words">
            <strong>{row.name}</strong> · {row.contact} · {new Date(row.createdAt).toLocaleDateString('es-CL')}
            <p className="whitespace-pre-wrap">{row.message}</p>
            {/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(row.contact) && (
              <a className="underline text-sky-300" href={'mailto:'+encodeURIComponent(row.contact)+'?subject='+encodeURIComponent('Respuesta a tu consulta '+row.id)}>Preparar respuesta por correo</a>
            )}
          </article>)}
        </details>
      )}
      {loading ? (
        <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-10 text-center text-sm text-slate-300">
          Cargando solicitudes y proyectos guardados...
        </div>
      ) : visibleQuotes.length === 0 ? (
        <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-10 text-center">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="font-display font-semibold text-white">
            No hay solicitudes en esta categoría
          </p>
          <p className="text-xs text-slate-300 mt-1">
            Personaliza un modelo en el diseñador y solicita tu cotización para verla aquí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleQuotes.map((q) => (
            <div
              key={q.id}
              className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-300 font-mono">
                      <span className="break-all">{q.id}</span> · {q.transactionCode} · {new Date(q.createdAt).toLocaleDateString('es-CL')}
                    </div>
                    <h3 className="font-display font-semibold text-base text-white mt-1">
                      {q.config.customName}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
                      q.status === 'Aprobada' || q.status === 'Aprobada para obra'
                        ? 'bg-emerald-950/70 text-emerald-200 border border-emerald-700'
                        : q.status === 'En proceso'
                        ? 'bg-amber-950/70 text-amber-200 border border-amber-700'
                        : q.status === 'Retracto / Cancelada'
                        ? 'bg-slate-800 text-slate-300 border border-slate-600'
                        : 'bg-sky-950/70 text-sky-200 border border-sky-700'
                    }`}
                  >
                    {q.status}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs bg-[#0D1524] border border-slate-700 rounded-lg p-3">
                  <div>
                    <div className="text-slate-400">Superficie</div>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {q.totalAreaM2.toFixed(1)} m²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Sistema</div>
                    <div className="font-medium text-white mt-0.5">
                      {SYSTEM_DETAILS[q.config.system]?.shortName ?? 'Sin definir'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Pagado ({q.planName})</div>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {formatClp(q.paidAmountClp)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 text-xs text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Solicitante: <strong className="text-white">{q.applicantName}</strong>
                  </span>
                  <span>Comuna: {q.commune}</span>
                  {isSuperAdminUser(currentUser) && <>
                    <a className="text-sky-300 underline" href={'mailto:'+encodeURIComponent(q.applicantEmail)+'?subject='+encodeURIComponent('Cotización '+q.id)+'&body='+encodeURIComponent('Hola '+q.applicantName+',\n\nEl estado de tu solicitud es '+q.status+'.\n\nOficina Virtual de Arquitectura')}>Preparar correo</a>
                    {q.paidAmountClp>0 && <span>Pago {q.transactionCode} · Verifica el plan de {q.applicantEmail} en Administración.</span>}
                  </>}
                  <span className="font-mono tabular-nums">
                    Obra est.: {formatClp(q.projectEstimateClp)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300">Estado:</label>
                  <select
                    value={q.status}
                    disabled={!isSuperAdminUser(currentUser) || updatingId === q.id}
                    onChange={(e) => handleStatusUpdate(q.id, e.target.value as QuoteStatus)}
                    className="text-xs border border-slate-600 rounded-md px-2 py-1 bg-[#0D1524] text-slate-100"
                  >
                    <option value="Solicitud recibida">Solicitud recibida</option>
                    <option disabled={!q.paidAmountClp} value="Pagada · En revisión técnica">Pagada · En revisión técnica</option>
                    <option value="En proceso">En proceso</option>
                    <option value="Cotización emitida">Cotización emitida</option>
                    <option value="Aprobada">Aprobada</option>
                    <option value="Aprobada para obra">Aprobada para obra</option>
                    <option value="Retracto / Cancelada">Retracto / Cancelada</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Consulta sobre solicitud ${q.id} (${q.config.customName})`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => onLoadConfig(q.config)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Abrir en diseñador
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
