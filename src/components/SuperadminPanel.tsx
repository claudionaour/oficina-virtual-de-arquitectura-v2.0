import React, { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  UserPlus,
  RefreshCw,
  Check,
  FolderOpen,
  ArrowUpRight,
} from 'lucide-react';
import { QUOTE_PLANS } from '../data/catalog';
import { PLAN_QUOTAS, SUPERADMIN_EMAIL } from '../lib/firebase';
import {
  adminAssignPlanToUser,
  adminCreateUserProfile,
  adminFetchAllUsers,
  adminUpdateProjectStatus,
} from '../services/firestoreService';
import { formatClp } from '../utils/architectureEngine';
import type {
  ActivePlanId,
  FirestoreProjectRecord,
  HouseConfig,
  ProjectWorkflowStatus,
  UserAccountProfile,
  UserPrivatePii,
  UserProfileType,
} from '../types/architecture';

interface SuperadminPanelProps {
  projects: FirestoreProjectRecord[];
  onLoadProject: (config: HouseConfig, projectId: string) => void;
}

type AdminUserRow = UserAccountProfile & { privateInfo?: UserPrivatePii | null };

export const SuperadminPanel: React.FC<SuperadminPanelProps> = ({
  projects,
  onLoadProject,
}) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create user form
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newProfileType, setNewProfileType] = useState<UserProfileType>('persona');
  const [newPlanId, setNewPlanId] = useState<ActivePlanId>('pack_inicia');
  const [newPaymentStatus, setNewPaymentStatus] = useState<'pendiente' | 'pagado' | 'ilimitado'>('pagado');
  const [creating, setCreating] = useState(false);

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const list = await adminFetchAllUsers();
      setUsers(list);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handlePlanUpdate = async (
    targetUid: string,
    planId: ActivePlanId,
    paymentStatus: 'pendiente' | 'pagado' | 'ilimitado'
  ) => {
    const quota =
      paymentStatus === 'ilimitado' ? 9999 : PLAN_QUOTAS[planId] ?? 0;
    await adminAssignPlanToUser({
      targetUid,
      planId,
      paymentStatus,
      maxProjects: quota,
    });
    setUsers((prev) =>
      prev.map((u) =>
        u.uid === targetUid
          ? { ...u, activePlanId: planId, paymentStatus, maxProjects: quota }
          : u
      )
    );
    setFeedback(`Plan actualizado correctamente para el usuario ${targetUid}.`);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    setCreating(true);
    try {
      await adminCreateUserProfile({
        displayName: newName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        profileType: newProfileType,
        planId: newPlanId,
        paymentStatus: newPaymentStatus,
      });
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setFeedback('Usuario creado con su plan asignado.');
      await loadUsers();
    } finally {
      setCreating(false);
    }
  };

  return (
    <section
      id="superadmin"
      className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 border-t border-slate-800 space-y-6 no-print"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-600 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-emerald-300 font-semibold">
              Panel Exclusivo Superadministrador · {SUPERADMIN_EMAIL}
            </div>
            <h2 className="font-display font-bold text-2xl text-white mt-0.5">
              Gestión Global de Usuarios, Planes y Proyectos
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Tienes acceso ilimitado y gratuito para diseñar, crear proyectos sin tope, aprobar cuentas y asignar planes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-600 bg-[#131C2E] text-xs font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
          Actualizar usuarios
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-700 text-xs text-emerald-200 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-300 hover:text-white font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Create Client User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <UserPlus className="w-4 h-4 text-sky-400" />
          Crear nuevo usuario y asignar plan / acceso
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre completo *"
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
          />
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Correo electrónico *"
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
          />
          <select
            value={newProfileType}
            onChange={(e) => setNewProfileType(e.target.value as UserProfileType)}
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
          >
            <option value="persona">Persona</option>
            <option value="constructora">Constructora</option>
            <option value="arquitecto">Arquitecto</option>
          </select>
          <select
            value={newPlanId}
            onChange={(e) => setNewPlanId(e.target.value as ActivePlanId)}
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
          >
            <option value="sin_plan">Sin plan</option>
            {QUOTE_PLANS.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.name}
              </option>
            ))}
          </select>
          <select
            value={newPaymentStatus}
            onChange={(e) =>
              setNewPaymentStatus(
                e.target.value as 'pendiente' | 'pagado' | 'ilimitado'
              )
            }
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-white"
          >
            <option value="pagado">Pagado</option>
            <option value="ilimitado">Ilimitado</option>
            <option value="pendiente">Pendiente</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-400 text-slate-950 font-semibold hover:bg-sky-300 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            Crear usuario
          </button>
        </div>
      </form>

      {/* Users Table */}
      <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Users className="w-4 h-4 text-sky-400" />
          Usuarios registrados ({users.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-700 text-left text-slate-400">
                <th className="py-2 pr-3">Usuario</th>
                <th className="py-2 pr-3">Correo</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Estado pago</th>
                <th className="py-2 text-right">Proyectos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-white">{u.displayName}</div>
                    <div className="text-[11px] text-slate-400 capitalize">
                      {u.profileType} · {u.role}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">
                    {u.privateInfo?.email || '—'}
                  </td>
                  <td className="py-2.5 pr-3">
                    <select
                      value={u.activePlanId}
                      disabled={u.role === 'superadmin'}
                      onChange={(e) =>
                        handlePlanUpdate(
                          u.uid,
                          e.target.value as ActivePlanId,
                          u.paymentStatus
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-white"
                    >
                      <option value="sin_plan">Sin plan</option>
                      {QUOTE_PLANS.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3">
                    <select
                      value={u.paymentStatus}
                      disabled={u.role === 'superadmin'}
                      onChange={(e) =>
                        handlePlanUpdate(
                          u.uid,
                          u.activePlanId,
                          e.target.value as 'pendiente' | 'pagado' | 'ilimitado'
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-white"
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="pagado">Pagado</option>
                      <option value="ilimitado">Ilimitado</option>
                    </select>
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-white">
                    {u.projectsCount} / {u.maxProjects >= 999 ? '∞' : u.maxProjects}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* All Projects Oversight */}
      <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <FolderOpen className="w-4 h-4 text-sky-400" />
          Todos los Proyectos en la Plataforma ({projects.length})
        </div>
        {projects.length === 0 ? (
          <p className="text-xs text-slate-400">
            Aún no hay proyectos guardados en Firestore.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-lg border border-slate-700 bg-[#0D1524] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{p.name}</div>
                  <div className="text-slate-300 mt-0.5">
                    {p.ownerName} · {p.totalAreaM2.toFixed(1)} m² · {formatClp(p.projectEstimateClp)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={p.status}
                    onChange={(e) =>
                      adminUpdateProjectStatus(
                        p.id,
                        e.target.value as ProjectWorkflowStatus
                      )
                    }
                    className="px-2 py-1 rounded border border-slate-600 bg-[#131C2E] text-white"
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
                  <button
                    type="button"
                    onClick={() => onLoadProject(p.config, p.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 text-slate-950 font-semibold hover:bg-white cursor-pointer"
                  >
                    Abrir
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
