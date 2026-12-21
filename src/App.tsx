import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Compass,
  CheckSquare,
  Calculator,
  Layers,
  CreditCard,
  Image as ImageIcon,
  Printer,
  Plus,
  Trash2,
  Save,
  Shield,
  UserCheck,
  Loader2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CLADDING_FINISHES,
  ENERGY_EFFICIENCY_OPTIONS,
  HOUSE_MODEL_PRESETS,
  POYO_OPTIONS,
  QUOTE_PLANS,
  RAINFALL_OPTIONS,
  ROOF_MATERIAL_OPTIONS,
  ROOF_WATER_OPTIONS,
  SOIL_TYPE_OPTIONS,
  SPACE_TYPE_CATALOG,
  SYSTEM_DETAILS,
  TERRAIN_SLOPE_OPTIONS,
  THERMAL_ZONES,
  WIND_EXPOSURE_OPTIONS,
} from './data/catalog';
import {
  auth,
  isSuperAdminUser,
  onAuthStateChanged,
  testConnection,
} from './lib/firebase';
import {
  adminUpdateProjectStatus,
  canUserCreateProject,
  createPlanGatedProject,
  deletePlanGatedProject,
  ensureUserAccountDocument,
  subscribeUserProfile,
  subscribeUserProjects,
  updateExistingProject,
} from './services/firestoreService';
import {
  calculateMaterialsAndQuote,
  evaluateCompliance,
  formatClp,
  generateLayout,
  getMinRequiredRoofSlopePct,
  getRoomWindowSpec,
} from './utils/architectureEngine';
import {
  createDefaultSiteContext,
  createDefaultTitleBlock,
} from './utils/planimetryUtils';
import type {
  ConstructionSystem,
  CustomSpaceKind,
  CustomSpaceSpec,
  EnergyEfficiencyLevel,
  FirestoreProjectRecord,
  HouseConfig,
  NotificationDispatchResult,
  PoyoType,
  ProjectWorkflowStatus,
  QuotePlan,
  QuoteRequestRecord,
  QuoteStatus,
  RainfallLevel,
  RoofMaterialType,
  RoofType,
  RoomWindowSpec,
  SiteContextData,
  SoilType,
  TerrainSlope,
  TitleBlockData,
  UserAccountProfile,
  UserPrivatePii,
  WindExposure,
} from './types/architecture';
import { House3DViewer } from './components/House3DViewer';
import { FloorPlan2D } from './components/FloorPlan2D';
import { ElevationsView } from './components/ElevationsView';
import { ComplianceAndBomPanel } from './components/ComplianceAndBomPanel';
import { AiStudioPanel } from './components/AiStudioPanel';
import { AiPlanPromptBar } from './components/AiPlanPromptBar';
import { QuotePaymentModal } from './components/QuotePaymentModal';
import { QuotesDashboard } from './components/QuotesDashboard';
import { GuidesAndConsultas } from './components/GuidesAndConsultas';
import { PlanimetryDossierSection } from './components/PlanimetryDossierSection';
import { AuthAndAccountModal } from './components/AuthAndAccountModal';
import { SuperadminPanel } from './components/SuperadminPanel';

type StudioTab = '3d' | 'planta' | 'fachadas' | 'render_ia' | 'normas' | 'cubicacion';

function clampNumber(value: number, min: number, max: number, decimals = 2): number {
  if (!Number.isFinite(value)) return min;
  const clamped = Math.max(min, Math.min(max, value));
  return Number(clamped.toFixed(decimals));
}

function loadInitialConfig(): HouseConfig {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('plan');
    if (raw) {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
      const base =
        HOUSE_MODEL_PRESETS.find((p) => p.id === parsed.m)?.config ??
        HOUSE_MODEL_PRESETS[0].config;
      return {
        ...base,
        widthM: Number(parsed.w) || base.widthM,
        lengthM: Number(parsed.l) || base.lengthM,
        system: ['madera', 'sip', 'metalcon'].includes(parsed.s) ? parsed.s : base.system,
        floors: parsed.f === 2 ? 2 : 1,
        bedrooms: [1, 2, 3, 4].includes(parsed.b) ? parsed.b : base.bedrooms,
        bathrooms: [1, 2, 3].includes(parsed.ba) ? parsed.ba : base.bathrooms,
        claddingId: parsed.c || base.claddingId,
        thermalZone: Number(parsed.z) || base.thermalZone,
      };
    }
  } catch {
    // Fallback to default preset
  }
  return HOUSE_MODEL_PRESETS[0].config;
}

class ViewerBoundary extends React.Component<{
  children: React.ReactNode;
  onUnavailable: () => void;
}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  componentDidCatch() { this.props.onUnavailable(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function App() {
  const [viewerUnavailable, setViewerUnavailable] = useState(false);
  const [config, setConfig] = useState<HouseConfig>(() => loadInitialConfig());
  const [titleData, setTitleBlock] = useState<TitleBlockData>(() =>
    createDefaultTitleBlock(loadInitialConfig().customName)
  );
  const titleBlock={...titleData,projectName:config.customName};
  const [siteContext, setSiteContext] = useState<SiteContextData>(() =>
    createDefaultSiteContext()
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('3d');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<QuotePlan['id']>('pack_inicia');

  const [quotes, setQuotes] = useState<QuoteRequestRecord[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(true);

  // Firebase Auth & Plan-Gated Projects State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [userPii, setUserPii] = useState<UserPrivatePii | null>(null);
  const [firestoreProjects, setFirestoreProjects] = useState<FirestoreProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [projectNotice, setProjectNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Custom Space Creator form state
  const [newSpaceKind, setNewSpaceKind] = useState<CustomSpaceKind>('biblioteca');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceFloor, setNewSpaceFloor] = useState<1 | 2>(1);
  const [newSpaceWidthM, setNewSpaceWidthM] = useState<number>(3.2);
  const [newSpaceLengthM, setNewSpaceLengthM] = useState<number>(3.4);

  const selectedPlan = useMemo(
    () => QUOTE_PLANS.find((p) => p.id === checkoutPlanId) ?? QUOTE_PLANS[0],
    [checkoutPlanId]
  );
  const selectedPlanTotalClp =
    selectedPlan.priceNetClp + Math.round(selectedPlan.priceNetClp * 0.19);

  const { rooms } = useMemo(() => generateLayout(config), [config]);
  const compliance = useMemo(() => evaluateCompliance(config, rooms), [config, rooms]);
  const quote = useMemo(() => calculateMaterialsAndQuote(config, rooms), [config, rooms]);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    let unsubProjects: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      unsubProfile?.();
      unsubProjects?.();
      setCurrentUser(user);

      if (!user) {
        setUserProfile(null);
        setUserPii(null);
        setFirestoreProjects([]);
        setActiveProjectId(null);
        return;
      }

      try {
        const synced = await ensureUserAccountDocument(user);
        setUserProfile(synced.profile);
        setUserPii(synced.pii);
        unsubProfile = subscribeUserProfile(user.uid, (prof) => {
          if (prof) setUserProfile(prof);
        });
        unsubProjects = subscribeUserProjects(user, (list) => {
          setFirestoreProjects(list);
        });
      } catch (err) {
        setProjectNotice({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'No se pudo sincronizar la sesión del usuario.',
        });
      }
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubProjects?.();
    };
  }, []);

  const [quoteError, setQuoteError] = useState(false);
  const [retryQuotes, setRetryQuotes] = useState(0);
  useEffect(() => {
    let active = true;
    setQuoteError(false);
    setQuotes([]);
    if (!currentUser || !isSuperAdminUser(currentUser)) {
      setLoadingQuotes(false);
      return;
    }
    setLoadingQuotes(true);
    currentUser.getIdToken()
      .then(token => fetch('/api/quotes', {headers: {Authorization: 'Bearer ' + token}}))
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!Array.isArray(data.quotes)) throw new Error();
        if (active) setQuotes(data.quotes);
      })
      .catch(() => { if (active) setQuoteError(true); })
      .finally(() => { if (active) setLoadingQuotes(false); });
    return () => { active = false; };
  }, [currentUser, retryQuotes]);

  const updateConfig = <K extends keyof HouseConfig>(key: K, value: HouseConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      const minSlope = getMinRequiredRoofSlopePct(next);
      const maxSlope =
        ROOF_MATERIAL_OPTIONS[next.roofMaterial ?? 'zincalum_ondulado'].maxSlopePct;
      if (next.roofSlopePct < minSlope) {
        next.roofSlopePct = minSlope;
      } else if (next.roofSlopePct > maxSlope) {
        next.roofSlopePct = maxSlope;
      }
      return next;
    });
  };

  const updateRoomWindow = (roomId: string, next: RoomWindowSpec) => {
    setConfig((prev) => ({
      ...prev,
      roomWindows: {
        ...(prev.roomWindows ?? {}),
        [roomId]: {
          count: Math.max(0, Math.min(4, Math.round(next.count))),
          widthM: Number(Math.max(0.5, Math.min(2.8, next.widthM)).toFixed(2)),
          heightM: Number(Math.max(0.4, Math.min(2.2, next.heightM)).toFixed(2)),
        },
      },
    }));
  };

  const handleSelectPreset = (presetId: string) => {
    const found = HOUSE_MODEL_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setConfig({ ...found.config });
      setTitleBlock((prev) => ({ ...prev, projectName: found.config.customName }));
    }
  };

  const handleAutoFixCompliance = () => {
    setConfig((prev) => {
      const nextRoomWindows = { ...(prev.roomWindows ?? {}) };
      rooms.forEach((r) => {
        if (
          (r.kind === 'living_cocina' ||
            r.kind === 'dormitorio' ||
            r.kind === 'dormitorio_principal') &&
          getRoomWindowSpec(r, prev).count <= 0
        ) {
          const cur = getRoomWindowSpec(r, prev);
          nextRoomWindows[r.id] = { ...cur, count: 1 };
        }
      });
      const minSlope = getMinRequiredRoofSlopePct(prev);
      return {
        ...prev,
        wallHeightM: Math.max(2.45, prev.wallHeightM),
        piloteSpacingM: Math.min(1.5, prev.piloteSpacingM),
        roofSlopePct: Math.max(minSlope, prev.roofSlopePct),
        widthM: quote.interiorAreaM2 > 140 ? 9.6 : prev.widthM,
        lengthM: quote.interiorAreaM2 > 140 ? 7.2 : prev.lengthM,
        roomWindows: nextRoomWindows,
      };
    });
  };

  const openCheckoutWithPlan = (planId: QuotePlan['id']) => {
    setCheckoutPlanId(planId);
    setCheckoutOpen(true);
  };

  const handleQuoteCreated = (record: QuoteRequestRecord) => {
    setQuotes((prev) => [record, ...prev]);
  };

  const handleStatusChange = async (
    id: string,
    status: QuoteStatus
  ): Promise<NotificationDispatchResult | null> => {
    const res = await fetch(`/api/quotes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await currentUser?.getIdToken() },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      setQuotes((prev) => prev.map((q) => (q.id === id ? data.quote : q)));
      return data.notificationDispatch ?? null;
    }
    throw new Error('No se pudo guardar el estado.');
  };

  const handleLoadQuoteConfig = (savedCfg: HouseConfig) => {
    setConfig({ ...savedCfg });
    setActiveProjectId(null);
    setActiveTab('3d');
    document.getElementById('disenar')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLoadFirestoreProject = (savedCfg: HouseConfig, projectId: string) => {
    setConfig({ ...savedCfg });
    setActiveProjectId(projectId);
    setActiveTab('planta');
    document.getElementById('disenar')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectCustomSpaceKind = (kind: CustomSpaceKind) => {
    setNewSpaceKind(kind);
    const meta = SPACE_TYPE_CATALOG.find((s) => s.kind === kind);
    if (meta) {
      setNewSpaceWidthM(meta.defaultWidthM);
      setNewSpaceLengthM(meta.defaultLengthM);
    }
  };

  const handleAddCustomSpace = () => {
    const meta =
      SPACE_TYPE_CATALOG.find((s) => s.kind === newSpaceKind) ?? SPACE_TYPE_CATALOG[0];
    const cleanName = (newSpaceName.trim() || meta.label).slice(0, 60);
    const w = clampNumber(newSpaceWidthM, 1.5, 12.0, 2);
    const l = clampNumber(newSpaceLengthM, 1.5, 12.0, 2);
    const nextFloor: 1 | 2 = meta.isSemiCovered || config.floors === 1 ? 1 : newSpaceFloor;
    const item: CustomSpaceSpec = {
      id: `esp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      kind: newSpaceKind,
      name: cleanName,
      floor: nextFloor,
      widthM: w,
      lengthM: l,
    };
    setConfig((prev) => ({
      ...prev,
      customSpaces: [...(prev.customSpaces ?? []), item],
    }));
    setNewSpaceName('');
  };

  const handleUpdateCustomSpaceSize = (
    spaceId: string,
    widthM: number,
    lengthM: number
  ) => {
    setConfig((prev) => ({
      ...prev,
      customSpaces: (prev.customSpaces ?? []).map((sp) =>
        sp.id === spaceId
          ? {
              ...sp,
              widthM: clampNumber(widthM, 1.5, 12.0, 2),
              lengthM: clampNumber(lengthM, 1.5, 12.0, 2),
            }
          : sp
      ),
    }));
  };

  const handleRemoveCustomSpace = (spaceId: string) => {
    setConfig((prev) => ({
      ...prev,
      customSpaces: (prev.customSpaces ?? []).filter((sp) => sp.id !== spaceId),
    }));
  };

  const handleSaveCurrentProject = async () => {
    setProjectNotice(null);
    if (!currentUser || !userProfile) {
      setProjectNotice({
        type: 'err',
        text: 'Crea una cuenta o inicia sesión para guardar proyectos.',
      });
      setAuthModalOpen(true);
      return;
    }

    if (activeProjectId) {
      setSavingProject(true);
      try {
        await updateExistingProject({
          projectId: activeProjectId,
          config,
          totalAreaM2: quote.interiorAreaM2,
          projectEstimateClp: quote.totalWithIvaClp,
          commune: userPii?.commune || 'Chile',
        });
        setProjectNotice({
          type: 'ok',
          text: `Proyecto "${config.customName}" actualizado correctamente.`,
        });
      } catch (err) {
        setProjectNotice({
          type: 'err',
          text:
            err instanceof Error ? err.message : 'No se pudo actualizar el proyecto.',
        });
      } finally {
        setSavingProject(false);
      }
      return;
    }

    const gate = canUserCreateProject(currentUser, userProfile);
    if (!gate.allowed) {
      setProjectNotice({
        type: 'err',
        text:
          gate.reason ||
          'Necesitas un plan pagado activo para crear un proyecto.',
      });
      openCheckoutWithPlan('pack_inicia');
      return;
    }

    setSavingProject(true);
    try {
      const created = await createPlanGatedProject({
        user: currentUser,
        profile: userProfile,
        config,
        totalAreaM2: quote.interiorAreaM2,
        projectEstimateClp: quote.totalWithIvaClp,
        commune: userPii?.commune || 'Chile',
        status: 'En diseño',
      });
      setActiveProjectId(created.id);
      setProjectNotice({
        type: 'ok',
        text: `Proyecto "${created.name}" guardado en tu cuenta (${created.id}).`,
      });
    } catch (err) {
      setProjectNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar el proyecto.',
      });
    } finally {
      setSavingProject(false);
    }
  };

  const handleDeleteFirestoreProject = async (projectId: string) => {
    if (!currentUser || !userProfile) return;
    await deletePlanGatedProject({
      user: currentUser,
      profile: userProfile,
      projectId,
    });
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
    }
    setProjectNotice({
      type: 'ok',
      text: 'Proyecto eliminado y cupo actualizado.',
    });
  };

  const handleProjectStatusChange = async (
    projectId: string,
    status: ProjectWorkflowStatus
  ) => {
    await adminUpdateProjectStatus(projectId, status);
  };

  const handleDownloadPlansPdf = () => {
    if (activeTab !== 'planta' && activeTab !== 'fachadas') {
      setActiveTab('planta');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
        });
      });
      return;
    }
    window.print();
  };

  const isSuperAdmin = isSuperAdminUser(currentUser);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B1120] text-slate-100">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#0B1120]/95 backdrop-blur-sm border-b border-slate-800 no-print">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#inicio"
            className="flex flex-col justify-center whitespace-nowrap shrink-0"
          >
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-white leading-tight">
              Oficina Virtual de Arquitectura
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-slate-300 leading-tight">
              Sistema de Arquitectura Virtualizada creado por Claudio Naour SpA
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a
              href="#inicio"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Inicio
            </a>
            <a
              href="#disenar"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Diseñar
            </a>
            <a
              href="#planimetria"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Viñeta y Planos
            </a>
            <a
              href="#guias"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Guías
            </a>
            <a
              href="#planes"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Planes
            </a>
            <a
              href="#proyectos"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Mis Proyectos ({firestoreProjects.length})
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSuperAdmin
                  ? 'border-emerald-500 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/80'
                  : currentUser
                  ? 'border-slate-600 bg-[#131C2E] text-slate-100 hover:bg-slate-800'
                  : 'border-slate-600 bg-[#131C2E] text-slate-200 hover:bg-slate-800'
              }`}
            >
              {isSuperAdmin ? (
                <Shield className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
              )}
              {isSuperAdmin
                ? 'Superadmin'
                : currentUser
                ? userProfile?.displayName?.split(' ')[0] || 'Mi Cuenta'
                : 'Crear cuenta / Ingresar'}
            </button>
            <button
              type="button"
              onClick={() => openCheckoutWithPlan(checkoutPlanId)}
              className="px-4 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Solicitar cotización
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section id="inicio" className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-8 pb-10 no-print">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center py-2">
              <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold mb-2">
                Planificador de arquitectura prefabricada para Chile · Normativa OGUC / RT 2025
              </div>
              <h1 className="font-display font-bold text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                Oficina Virtual de Arquitectura
              </h1>
              <p className="font-display font-semibold text-base sm:text-lg text-sky-300 mt-2">
                Sistema de Arquitectura Virtualizada creado por Claudio Naour SpA
              </p>
              <p className="text-base text-slate-200 mt-3 leading-relaxed max-w-xl">
                Dibuja tu casa, personaliza medidas y terminaciones en madera impregnada, panel SIP o Metalcon. Visualiza tu modelo en 3D, genera planos con viñeta oficial y renders fotorrealistas con IA, verifica normas chilenas y gestiona tu cotización al instante.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <a
                  href="#disenar"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-sky-400 text-slate-950 text-sm font-semibold hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0"
                >
                  Empezar a diseñar
                </a>
                <a
                  href="#guias"
                  className="text-sm font-semibold text-slate-100 hover:text-sky-300 underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Comparar Madera, SIP y Metalcon
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-700 bg-slate-900 min-h-[300px]">
              <img
                src="/src/assets/images/hero_chile_prefab_house_1795799813146.jpg"
                alt="Casa prefabricada chilena sobre pilotes en madera y acero"
                referrerPolicy="no-referrer"
                className="w-full h-full lg:h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-4 text-white">
                <div>
                  <div className="text-xs text-slate-300">Lámina activa · {config.customName}</div>
                  <div className="font-display font-semibold text-lg mt-0.5">
                    {quote.interiorAreaM2.toFixed(1)} m² útiles · {SYSTEM_DETAILS[config.system].shortName}
                  </div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-300">Revisión normativa</div>
                  <div className="text-base font-bold text-white">
                    {compliance.score}/{compliance.total} · {compliance.passedAll ? 'Cumple' : 'Revisar'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Chilean Standards Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4">
              <div className="text-xs font-mono text-sky-400">OGUC Art. 4.1.1 / 4.1.2</div>
              <div className="font-display font-semibold text-sm text-white mt-1">
                Alturas, luz y ventilación
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Mínimo 2,45 m libres y ventana al exterior con 1,5 m de retiro en todo dormitorio.
              </p>
            </div>
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4">
              <div className="text-xs font-mono text-sky-400">Térmica RT 2025</div>
              <div className="font-display font-semibold text-sm text-white mt-1">
                Aislación en las 9 zonas
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Exigencia vigente desde 28-11-2025 en muros, cielo, piso y ventanas termopanel.
              </p>
            </div>
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4">
              <div className="text-xs font-mono text-sky-400">Estándar DFL-2</div>
              <div className="font-display font-semibold text-sm text-white mt-1">
                Beneficios tributarios
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Control automático de superficie interior bajo 140 m² para franquicia habitacional.
              </p>
            </div>
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4">
              <div className="text-xs font-mono text-sky-400">Módulo 1,20 / 1,22 m</div>
              <div className="font-display font-semibold text-sm text-white mt-1">
                Pilotes máx. 1,60 m
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Pilotes 6×6" sobre poyos a +0,70 m y estructura verificada sin pérdida de material.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Prefabricated Architecture Studio */}
        <section id="disenar" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 print-studio-section">
          {/* Model Catalog Selector Bar */}
          <div className="mb-4 no-print">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
              <div>
                <h2 className="font-display font-bold text-2xl text-white">
                  Estudio de Diseño, Personalización y Renderizado
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Elige un modelo base, describe o sube un croquis para ajustar el plano con IA, y genera renderizados e imágenes de tu proyecto.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {HOUSE_MODEL_PRESETS.map((preset) => {
                const active = config.modelId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-slate-950 border-slate-100'
                        : 'bg-[#131C2E] text-slate-100 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <div
                      className={`text-[11px] ${
                        active ? 'text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {preset.category} · {preset.areaM2.toFixed(1)} m²
                    </div>
                    <div className="font-display font-semibold text-xs mt-0.5 truncate">
                      {preset.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dedicated AI Floor Plan & Croquis Reader Bar */}
          <div className="mb-6 no-print">
            <AiPlanPromptBar
              config={config}
              onApplyConfig={(nextCfg) => {
                setConfig(nextCfg);
                if (activeTab === 'normas' || activeTab === 'cubicacion') {
                  setActiveTab('planta');
                }
              }}
            />
          </div>

          {/* Main 2-Column Configurator + Viewport */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print-studio-grid">
            {/* Left Customizer Panel */}
            <aside className="lg:col-span-4 bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-5 no-print">
              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1">
                  Nombre de tu proyecto
                </label>
                <input
                  type="text"
                  value={config.customName}
                  onChange={(e) => updateConfig('customName', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-sm font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              {/* Programa y Medidas */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  1. Programa y Medidas
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Pisos</label>
                    <div className="grid grid-cols-2 gap-1 bg-[#0D1524] border border-slate-700 p-1 rounded-lg">
                      {([1, 2] as const).map((fl) => (
                        <button
                          key={fl}
                          type="button"
                          onClick={() => updateConfig('floors', fl)}
                          className={`py-1 rounded text-xs font-semibold cursor-pointer ${
                            config.floors === fl
                              ? 'bg-slate-100 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {fl}P
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Dorm.</label>
                    <select
                      value={config.bedrooms}
                      onChange={(e) =>
                        updateConfig('bedrooms', Number(e.target.value) as 1 | 2 | 3 | 4)
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-600 text-xs font-mono bg-[#0D1524] text-slate-100"
                    >
                      <option value={1}>1 Dorm.</option>
                      <option value={2}>2 Dorm.</option>
                      <option value={3}>3 Dorm.</option>
                      <option value={4}>4 Dorm.</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Baños</label>
                    <select
                      value={config.bathrooms}
                      onChange={(e) =>
                        updateConfig('bathrooms', Number(e.target.value) as 1 | 2 | 3)
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-600 text-xs font-mono bg-[#0D1524] text-slate-100"
                    >
                      <option value={1}>1 Baño</option>
                      <option value={2}>2 Baños</option>
                      <option value={3}>3 Baños</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <label htmlFor="input-width-m" className="text-slate-300">
                        Ancho (frente, m)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="input-width-m"
                          type="number"
                          min={4.8}
                          max={20.0}
                          step={0.1}
                          value={config.widthM}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val)) {
                              updateConfig('widthM', clampNumber(val, 4.8, 20.0, 2));
                            }
                          }}
                          className="w-20 px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-right font-mono font-semibold text-xs text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-sky-400"
                        />
                        <span className="text-[11px] font-mono text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={4.8}
                      max={20.0}
                      step={0.2}
                      value={Math.min(20, Math.max(4.8, config.widthM))}
                      onChange={(e) => updateConfig('widthM', Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <label htmlFor="input-length-m" className="text-slate-300">
                        Largo (fondo, m)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="input-length-m"
                          type="number"
                          min={4.8}
                          max={20.0}
                          step={0.1}
                          value={config.lengthM}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val)) {
                              updateConfig('lengthM', clampNumber(val, 4.8, 20.0, 2));
                            }
                          }}
                          className="w-20 px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-right font-mono font-semibold text-xs text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-sky-400"
                        />
                        <span className="text-[11px] font-mono text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={4.8}
                      max={20.0}
                      step={0.2}
                      value={Math.min(20, Math.max(4.8, config.lengthM))}
                      onChange={(e) => updateConfig('lengthM', Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <label htmlFor="input-height-m" className="text-slate-300">
                        Altura libre interior (OGUC ≥ 2,30 m)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="input-height-m"
                          type="number"
                          min={2.2}
                          max={3.6}
                          step={0.05}
                          value={config.wallHeightM}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val)) {
                              updateConfig('wallHeightM', clampNumber(val, 2.2, 3.6, 2));
                            }
                          }}
                          className={`w-20 px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-right font-mono font-semibold text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-sky-400 ${
                            config.wallHeightM < 2.3 ? 'text-amber-300' : 'text-white'
                          }`}
                        />
                        <span className="text-[11px] font-mono text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={2.2}
                      max={3.6}
                      step={0.05}
                      value={Math.min(3.6, Math.max(2.2, config.wallHeightM))}
                      onChange={(e) => updateConfig('wallHeightM', Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Extra Spaces */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-200">
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-700 bg-[#0D1524] cursor-pointer hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={config.hasTerrace}
                      onChange={(e) => updateConfig('hasTerrace', e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Terraza techada</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-700 bg-[#0D1524] cursor-pointer hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={config.hasQuincho}
                      onChange={(e) => updateConfig('hasQuincho', e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Quincho / Taller</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-700 bg-[#0D1524] cursor-pointer hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={config.hasEnSuite}
                      onChange={(e) => updateConfig('hasEnSuite', e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Baño en suite</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-700 bg-[#0D1524] cursor-pointer hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={config.hasLogia}
                      onChange={(e) => updateConfig('hasLogia', e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Logia interior</span>
                  </label>
                </div>
              </div>

              {/* Espacios Personalizados */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                    2. Espacios a Medida (Recintos)
                  </h3>
                  <span className="text-[10px] font-mono text-sky-300 tabular-nums">
                    {(config.customSpaces ?? []).length} anexos
                  </span>
                </div>

                <div className="rounded-lg border border-slate-700 bg-[#0D1524] p-3 space-y-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">
                      Tipo de recinto o espacio
                    </label>
                    <select
                      value={newSpaceKind}
                      onChange={(e) =>
                        handleSelectCustomSpaceKind(e.target.value as CustomSpaceKind)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#131C2E] text-white text-xs"
                    >
                      {SPACE_TYPE_CATALOG.map((item) => (
                        <option key={item.kind} value={item.kind}>
                          {item.label} ({item.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[11px] text-slate-300 mb-1">
                        Nombre en plano
                      </label>
                      <input
                        type="text"
                        value={newSpaceName}
                        onChange={(e) => setNewSpaceName(e.target.value)}
                        placeholder={
                          SPACE_TYPE_CATALOG.find((s) => s.kind === newSpaceKind)?.label ||
                          'Ej. Biblioteca'
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#131C2E] text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">Nivel</label>
                      <select
                        value={config.floors === 2 ? newSpaceFloor : 1}
                        disabled={config.floors === 1}
                        onChange={(e) =>
                          setNewSpaceFloor(Number(e.target.value) as 1 | 2)
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-600 bg-[#131C2E] text-white text-xs disabled:opacity-50"
                      >
                        <option value={1}>Piso 1</option>
                        <option value={2}>Piso 2</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Ancho (m)
                      </label>
                      <input
                        type="number"
                        min={1.5}
                        max={12.0}
                        step={0.1}
                        value={newSpaceWidthM}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) setNewSpaceWidthM(v);
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-600 bg-[#131C2E] font-mono text-xs text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Largo (m)
                      </label>
                      <input
                        type="number"
                        min={1.5}
                        max={12.0}
                        step={0.1}
                        value={newSpaceLengthM}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) setNewSpaceLengthM(v);
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-600 bg-[#131C2E] font-mono text-xs text-white tabular-nums"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddCustomSpace}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar espacio ({(newSpaceWidthM * newSpaceLengthM).toFixed(1)} m²)
                  </button>
                </div>

                {(config.customSpaces ?? []).length > 0 && (
                  <div className="space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
                    {(config.customSpaces ?? []).map((sp) => (
                      <div
                        key={sp.id}
                        className="rounded-lg border border-slate-700 bg-[#0D1524] p-2.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {sp.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                              Piso {sp.floor} · {(sp.widthM * sp.lengthM).toFixed(1)} m²
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomSpace(sp.id)}
                            aria-label={`Eliminar ${sp.name}`}
                            className="p-1.5 rounded border border-slate-700 text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className="block text-[10px] text-slate-400 mb-0.5">
                              Ancho (m)
                            </span>
                            <input
                              type="number"
                              min={1.5}
                              max={12.0}
                              step={0.1}
                              value={sp.widthM}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                if (!Number.isNaN(v)) {
                                  handleUpdateCustomSpaceSize(sp.id, v, sp.lengthM);
                                }
                              }}
                              className="w-full px-2 py-1 rounded border border-slate-600 bg-[#131C2E] font-mono text-xs text-white tabular-nums"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] text-slate-400 mb-0.5">
                              Largo (m)
                            </span>
                            <input
                              type="number"
                              min={1.5}
                              max={12.0}
                              step={0.1}
                              value={sp.lengthM}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                if (!Number.isNaN(v)) {
                                  handleUpdateCustomSpaceSize(sp.id, sp.widthM, v);
                                }
                              }}
                              className="w-full px-2 py-1 rounded border border-slate-600 bg-[#131C2E] font-mono text-xs text-white tabular-nums"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sistema Constructivo y Fundación */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  3. Sistema Constructivo y Fundación
                </h3>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['madera', 'sip', 'metalcon'] as ConstructionSystem[]).map((sys) => (
                    <button
                      key={sys}
                      type="button"
                      onClick={() => updateConfig('system', sys)}
                      className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        config.system === sys
                          ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                          : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {SYSTEM_DETAILS[sys].shortName}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Fundación</label>
                  <select
                    value={config.foundation}
                    onChange={(e) =>
                      updateConfig('foundation', e.target.value as 'pilotes' | 'radier')
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 text-xs bg-[#0D1524] text-slate-100"
                  >
                    <option value="pilotes">Pilotes 6×6" (+0,70 m)</option>
                    <option value="radier">Radier hormigón H25</option>
                  </select>
                </div>

                {config.foundation === 'pilotes' && (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <label htmlFor="input-pilote-spacing" className="text-slate-300">
                        Separación pilotes (máx. 1,60 m)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="input-pilote-spacing"
                          type="number"
                          min={0.8}
                          max={2.0}
                          step={0.05}
                          value={config.piloteSpacingM}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (!Number.isNaN(v)) {
                              updateConfig('piloteSpacingM', clampNumber(v, 0.8, 2.0, 2));
                            }
                          }}
                          className="w-20 px-2 py-1 rounded border border-slate-600 bg-[#0D1524] text-right font-mono font-semibold text-xs text-white tabular-nums"
                        />
                        <span className="text-[11px] font-mono text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={2.0}
                      step={0.05}
                      value={config.piloteSpacingM}
                      onChange={(e) => updateConfig('piloteSpacingM', Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    Tipo de poyos {config.foundation === 'radier' ? '(cambia a pilotes al elegir)' : ''}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        'hormigon_prefabricado',
                        'madera_tratada',
                        'base_metalica',
                      ] as PoyoType[]
                    ).map((pKey) => {
                      const opt = POYO_OPTIONS[pKey];
                      const active =
                        config.foundation === 'pilotes' &&
                        (config.poyoType ?? 'hormigon_prefabricado') === pKey;
                      return (
                        <button
                          key={pKey}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              foundation: 'pilotes',
                              poyoType: pKey,
                            }))
                          }
                          className={`py-2 px-2 rounded-lg border text-[11px] leading-tight font-semibold text-center cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {opt.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Cantidad de Aguas y Tipo de Techo */}
              {(() => {
                const minRoofSlope = getMinRequiredRoofSlopePct(config);
                const activeRoofMat =
                  ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'];
                const activeRoofWater = ROOF_WATER_OPTIONS[config.roofType];
                return (
                  <div className="pt-4 border-t border-slate-700 space-y-3">
                    <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                      4. Techo: Aguas, Cubierta y Pendiente
                    </h3>

                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        Cantidad de aguas del techo
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['un_agua', 'dos_aguas', 'cuatro_aguas'] as RoofType[]).map(
                          (rType) => {
                            const wOpt = ROOF_WATER_OPTIONS[rType];
                            const active = config.roofType === rType;
                            return (
                              <button
                                key={rType}
                                type="button"
                                onClick={() => updateConfig('roofType', rType)}
                                className={`py-2 px-1.5 rounded-lg border text-center cursor-pointer transition-colors ${
                                  active
                                    ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                                    : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                                }`}
                              >
                                <div className="text-[11px] font-semibold leading-tight">
                                  {wOpt.name}
                                </div>
                                <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                                  {wOpt.watersCount}{' '}
                                  {wOpt.watersCount === 1 ? 'faldón' : 'faldones'}
                                </div>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        Tipo de techo (cubierta exterior)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            'zincalum_ondulado',
                            'panel_pv4',
                            'teja_asfaltica',
                            'teja_colonial',
                          ] as RoofMaterialType[]
                        ).map((mKey) => {
                          const mOpt = ROOF_MATERIAL_OPTIONS[mKey];
                          const active =
                            (config.roofMaterial ?? 'zincalum_ondulado') === mKey;
                          return (
                            <button
                              key={mKey}
                              type="button"
                              onClick={() => updateConfig('roofMaterial', mKey)}
                              className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                                active
                                  ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                                  : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border border-white/25 shrink-0"
                                  style={{
                                    backgroundColor: mOpt.roofHex ?? '#27272A',
                                  }}
                                />
                                <span className="text-[11px] font-semibold leading-tight truncate">
                                  {mOpt.name}
                                </span>
                              </div>
                              <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                                {mOpt.detail}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 items-end">
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Estructura cielo
                        </label>
                        <select
                          value={config.roofStructure}
                          onChange={(e) =>
                            updateConfig(
                              'roofStructure',
                              e.target.value as 'vigas_vista' | 'cerchas'
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 text-xs bg-[#0D1524] text-slate-100"
                        >
                          <option value="vigas_vista">Vigas a la vista</option>
                          <option value="cerchas">Cerchas</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-1 text-[11px] text-slate-300 mb-1">
                          <label htmlFor="input-roof-slope">Pendiente (%)</label>
                          <input
                            id="input-roof-slope"
                            type="number"
                            min={minRoofSlope}
                            max={activeRoofMat.maxSlopePct}
                            step={1}
                            value={Math.max(minRoofSlope, config.roofSlopePct)}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              if (!Number.isNaN(v)) {
                                updateConfig(
                                  'roofSlopePct',
                                  clampNumber(v, minRoofSlope, activeRoofMat.maxSlopePct, 0)
                                );
                              }
                            }}
                            className="w-16 px-1.5 py-0.5 rounded border border-slate-600 bg-[#0D1524] text-right font-mono font-semibold text-xs text-white tabular-nums"
                          />
                        </div>
                        <input
                          type="range"
                          min={minRoofSlope}
                          max={activeRoofMat.maxSlopePct}
                          step={1}
                          value={Math.max(minRoofSlope, config.roofSlopePct)}
                          onChange={(e) =>
                            updateConfig('roofSlopePct', Number(e.target.value))
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#0D1524] border border-slate-700 px-3 py-2 text-[10px] text-slate-300 space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">Pendiente mínima normativa</span>
                        <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                          ≥ {minRoofSlope}% · Cumple
                        </span>
                      </div>
                      <div className="leading-snug text-slate-400">
                        {activeRoofWater.detail} · {activeRoofMat.spec}.
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Terminaciones y Zona Térmica */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  5. Revestimiento y Zona Térmica
                </h3>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-300">Color y revestimiento exterior</div>
                  <div className="flex flex-wrap gap-2">
                    {CLADDING_FINISHES.map((fin) => {
                      const active = config.claddingId === fin.id;
                      return (
                        <button
                          key={fin.id}
                          type="button"
                          onClick={() => updateConfig('claddingId', fin.id)}
                          title={fin.name}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100 font-semibold'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                            style={{ backgroundColor: fin.wallHex }}
                          />
                          <span className="truncate max-w-[130px]">
                            {fin.name.split(' ')[0]} {fin.name.split(' ')[1]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    Zona Térmica Chile (RT 2025)
                  </label>
                  <select
                    value={config.thermalZone}
                    onChange={(e) => updateConfig('thermalZone', Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-600 text-xs bg-[#0D1524] text-slate-100"
                  >
                    {THERMAL_ZONES.map((z) => (
                      <option key={z.zone} value={z.zone}>
                        {z.label} ({z.cities})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Contexto del Terreno */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  6. Contexto del Terreno
                </h3>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    Inclinación del terreno
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        'plano',
                        'pendiente_suave',
                        'pendiente_pronunciada',
                      ] as TerrainSlope[]
                    ).map((sKey) => {
                      const opt = TERRAIN_SLOPE_OPTIONS[sKey];
                      const active = (config.terrainSlope ?? 'plano') === sKey;
                      return (
                        <button
                          key={sKey}
                          type="button"
                          onClick={() => updateConfig('terrainSlope', sKey)}
                          className={`py-2 px-1.5 rounded-lg border text-center cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <div className="text-[11px] font-semibold leading-tight">{opt.name}</div>
                          <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                            {opt.rangeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Tipo de suelo</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['arcilloso', 'arenoso', 'rocoso'] as SoilType[]).map((soilKey) => {
                      const opt = SOIL_TYPE_OPTIONS[soilKey];
                      const active = (config.soilType ?? 'arcilloso') === soilKey;
                      return (
                        <button
                          key={soilKey}
                          type="button"
                          onClick={() => updateConfig('soilType', soilKey)}
                          className={`py-2 px-2 rounded-lg border text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {opt.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg bg-[#0D1524] border border-slate-700 px-3 py-2 text-[11px] text-slate-300 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span>Complejidad de fundación</span>
                    <span className="font-mono font-semibold text-white">
                      {quote.foundationComplexity.label} (×
                      {quote.foundationComplexity.factor.toFixed(2)})
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 leading-snug">
                    {SOIL_TYPE_OPTIONS[config.soilType ?? 'arcilloso'].detail}
                  </div>
                </div>
              </div>

              {/* Condiciones Climáticas Regionales */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  7. Condiciones Climáticas Regionales
                </h3>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Pluviosidad</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['baja', 'media', 'alta'] as RainfallLevel[]).map((rKey) => {
                      const opt = RAINFALL_OPTIONS[rKey];
                      const active = (config.rainfall ?? 'media') === rKey;
                      return (
                        <button
                          key={rKey}
                          type="button"
                          onClick={() => updateConfig('rainfall', rKey)}
                          className={`py-2 px-1.5 rounded-lg border text-center cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <div className="text-[11px] font-semibold leading-tight">{opt.name}</div>
                          <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                            {opt.rangeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    Exposición a vientos predominantes
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['costa', 'interior', 'montana'] as WindExposure[]).map((wKey) => {
                      const opt = WIND_EXPOSURE_OPTIONS[wKey];
                      const active = (config.windExposure ?? 'interior') === wKey;
                      return (
                        <button
                          key={wKey}
                          type="button"
                          onClick={() => updateConfig('windExposure', wKey)}
                          className={`py-2 px-2 rounded-lg border text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {opt.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg bg-[#0D1524] border border-slate-700 px-3 py-2 text-[10px] text-slate-300 space-y-1">
                  <div>
                    <span className="font-semibold text-white">Impermeabilización: </span>
                    {RAINFALL_OPTIONS[config.rainfall ?? 'media'].detail}
                  </div>
                  <div>
                    <span className="font-semibold text-white">Anclaje viento: </span>
                    {WIND_EXPOSURE_OPTIONS[config.windExposure ?? 'interior'].detail}
                  </div>
                </div>
              </div>

              {/* Ventanas por Habitación */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                    8. Ventanas por Habitación
                  </h3>
                  {config.roomWindows && Object.keys(config.roomWindows).length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateConfig('roomWindows', undefined)}
                      className="text-[10px] font-medium text-sky-400 hover:underline cursor-pointer"
                    >
                      Restablecer
                    </button>
                  )}
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
                  {rooms
                    .filter((r) => r.kind !== 'terraza' && r.kind !== 'circulacion' && r.kind !== 'estacionamiento_techado')
                    .map((room) => {
                      const wSpec = getRoomWindowSpec(room, config);
                      const roomAreaGlazing = wSpec.count * wSpec.widthM * wSpec.heightM;
                      return (
                        <div
                          key={room.id}
                          className="rounded-lg border border-slate-700 bg-[#0D1524] p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {room.name}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                                {wSpec.count === 0
                                  ? 'Sin ventanas'
                                  : `${wSpec.count} u. · ${roomAreaGlazing.toFixed(1)} m² vidrio`}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Quitar ventana en ${room.name}`}
                                onClick={() =>
                                  updateRoomWindow(room.id, {
                                    ...wSpec,
                                    count: Math.max(0, wSpec.count - 1),
                                  })
                                }
                                className="w-6 h-6 rounded border border-slate-600 bg-[#131C2E] text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                              >
                                −
                              </button>
                              <span className="w-5 text-center font-mono text-xs font-semibold text-white tabular-nums">
                                {wSpec.count}
                              </span>
                              <button
                                type="button"
                                aria-label={`Agregar ventana en ${room.name}`}
                                onClick={() =>
                                  updateRoomWindow(room.id, {
                                    ...wSpec,
                                    count: Math.min(4, wSpec.count + 1),
                                  })
                                }
                                className="w-6 h-6 rounded border border-slate-600 bg-[#131C2E] text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          {wSpec.count > 0 && (
                            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-700/70">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <span>Ancho (m)</span>
                                  <input
                                    type="number"
                                    min={0.5}
                                    max={2.8}
                                    step={0.05}
                                    value={wSpec.widthM}
                                    onChange={(e) => {
                                      const v = parseFloat(e.target.value);
                                      if (!Number.isNaN(v)) {
                                        updateRoomWindow(room.id, {
                                          ...wSpec,
                                          widthM: v,
                                        });
                                      }
                                    }}
                                    className="w-14 px-1 py-0.5 rounded border border-slate-600 bg-[#131C2E] text-right font-mono text-[10px] text-slate-100 tabular-nums"
                                  />
                                </div>
                                <input
                                  type="range"
                                  min={0.5}
                                  max={2.8}
                                  step={0.05}
                                  value={wSpec.widthM}
                                  onChange={(e) =>
                                    updateRoomWindow(room.id, {
                                      ...wSpec,
                                      widthM: Number(e.target.value),
                                    })
                                  }
                                  className="w-full accent-sky-400 cursor-pointer"
                                />
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <span>Alto (m)</span>
                                  <input
                                    type="number"
                                    min={0.4}
                                    max={2.2}
                                    step={0.05}
                                    value={wSpec.heightM}
                                    onChange={(e) => {
                                      const v = parseFloat(e.target.value);
                                      if (!Number.isNaN(v)) {
                                        updateRoomWindow(room.id, {
                                          ...wSpec,
                                          heightM: v,
                                        });
                                      }
                                    }}
                                    className="w-14 px-1 py-0.5 rounded border border-slate-600 bg-[#131C2E] text-right font-mono text-[10px] text-slate-100 tabular-nums"
                                  />
                                </div>
                                <input
                                  type="range"
                                  min={0.4}
                                  max={2.2}
                                  step={0.05}
                                  value={wSpec.heightM}
                                  onChange={(e) =>
                                    updateRoomWindow(room.id, {
                                      ...wSpec,
                                      heightM: Number(e.target.value),
                                    })
                                  }
                                  className="w-full accent-sky-400 cursor-pointer"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Eficiencia Energética */}
              <div className="pt-4 border-t border-slate-700 space-y-3">
                <h3 className="font-display font-semibold text-xs uppercase tracking-wider text-slate-300">
                  9. Eficiencia Energética
                </h3>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      'estandar',
                      'eco_eficiente',
                      'passive_house',
                    ] as EnergyEfficiencyLevel[]
                  ).map((eKey) => {
                    const opt = ENERGY_EFFICIENCY_OPTIONS[eKey];
                    const active = (config.energyEfficiency ?? 'estandar') === eKey;
                    return (
                      <button
                        key={eKey}
                        type="button"
                        onClick={() => updateConfig('energyEfficiency', eKey)}
                        className={`py-2 px-1.5 rounded-lg border text-center cursor-pointer transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                            : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{opt.name}</div>
                        <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                          {opt.shortNote}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-lg bg-[#0D1524] border border-slate-700 px-3 py-2 text-[10px] text-slate-300 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">Transmitancia térmica (U)</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      Muro {quote.thermalPerformance.effectiveWallU} · Techo{' '}
                      {quote.thermalPerformance.effectiveRoofU} W/m²K
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-white">Aislantes: </span>
                    {quote.thermalPerformance.insulationSpec}
                  </div>
                  <div>
                    <span className="font-semibold text-white">Ventanales: </span>
                    {quote.thermalPerformance.glazingSpec}
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Interactive Viewport & Contiguous Quote Strip */}
            <div className="lg:col-span-8 space-y-4 print-viewport">
              {/* Viewport Mode Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#131C2E] border border-slate-700 rounded-xl p-1.5 no-print">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['3d', 'Casa en 3D', Box],
                      ['planta', 'Planta A-01', Compass],
                      ['fachadas', 'Elevaciones y Corte', Layers],
                      ['render_ia', 'Renders IA', ImageIcon],
                      [
                        'normas',
                        `Normas (${compliance.score}/${compliance.total})`,
                        CheckSquare,
                      ],
                      ['cubicacion', 'Cubicación', Calculator],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === key
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-2 text-xs font-mono tabular-nums text-slate-300 hidden xl:block">
                    {quote.interiorAreaM2.toFixed(1)} m² útiles
                  </div>
                  <button
                    type="button"
                    disabled={savingProject}
                    onClick={handleSaveCurrentProject}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-600 bg-sky-950/60 text-sky-100 text-xs font-semibold hover:bg-sky-900/70 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                    title="Guardar o actualizar diseño en tu cuenta de usuario según plan activo"
                  >
                    {savingProject ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                    ) : (
                      <Save className="w-3.5 h-3.5 text-sky-300" />
                    )}
                    {activeProjectId ? 'Actualizar Proyecto' : 'Guardar Proyecto'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPlansPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Generar documento PDF en formato A3 horizontal mediante impresión del navegador"
                  >
                    <Printer className="w-3.5 h-3.5 text-sky-400" />
                    Descargar Planos PDF
                  </button>
                </div>
              </div>

              {projectNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 no-print ${
                    projectNotice.type === 'ok'
                      ? 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
                      : 'bg-rose-950/70 border-rose-700 text-rose-200'
                  }`}
                >
                  <span>{projectNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setProjectNotice(null)}
                    className="underline font-semibold cursor-pointer shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
              )}

              {/* Active Viewport */}
              {activeTab === '3d' && (
                <ViewerBoundary onUnavailable={() => {
                  setViewerUnavailable(true);
                  setActiveTab('planta');
                }}>
                  <House3DViewer config={config} rooms={rooms} />
                </ViewerBoundary>
              )}
              {viewerUnavailable && activeTab === 'planta' && (
                <div role="status" className="bg-sky-950 p-3 text-sm text-white">
                  No se pudo iniciar la vista 3D. Puedes seguir diseñando y cotizando en la planta 2D.
                  <button className="ml-3 underline" onClick={() => {
                    setViewerUnavailable(false);
                    setActiveTab('3d');
                  }}>Reintentar 3D</button>
                </div>
              )}
              {activeTab === 'planta' && (
                <FloorPlan2D
                  config={config}
                  rooms={rooms}
                  quote={quote}
                  complianceScore={compliance.score}
                  titleBlock={titleBlock}
                  siteContext={siteContext}
                  onAdjustDimensions={(w, l) =>
                    setConfig((prev) => ({ ...prev, widthM: w, lengthM: l }))
                  }
                  onUpdateRoomWindow={updateRoomWindow}
                  onUpdateCustomSpaceSize={handleUpdateCustomSpaceSize}
                />
              )}
              {activeTab === 'fachadas' && (
                <ElevationsView
                  config={config}
                  titleBlock={titleBlock}
                  siteContext={siteContext}
                />
              )}
              {activeTab === 'render_ia' && <AiStudioPanel config={config} rooms={rooms} />}
              {activeTab === 'normas' && (
                <ComplianceAndBomPanel
                  mode="normas"
                  config={config}
                  compliance={compliance}
                  quote={quote}
                  onAutoFixCompliance={handleAutoFixCompliance}
                  onOpenCheckout={() => openCheckoutWithPlan('reserva_kit')}
                />
              )}
              {activeTab === 'cubicacion' && (
                <ComplianceAndBomPanel
                  mode="cubicación"
                  config={config}
                  compliance={compliance}
                  quote={quote}
                  onAutoFixCompliance={handleAutoFixCompliance}
                  onOpenCheckout={() => openCheckoutWithPlan('reserva_kit')}
                />
              )}

              {/* Contiguous Live Quote, Plan Selection & Flow Payment Trigger Bar */}
              <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4 sm:p-5 space-y-4 no-print">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <div className="text-xs text-slate-400">Kit Prefabricado (Neto)</div>
                      <div className="font-mono font-bold text-lg text-white tabular-nums">
                        {formatClp(quote.kitPrefabClp)}
                      </div>
                    </div>
                    <div className="h-8 w-px bg-slate-700 hidden sm:block" />
                    <div>
                      <div className="text-xs text-slate-400">Obra Completa Est. (IVA incl.)</div>
                      <div className="font-mono font-bold text-lg text-white tabular-nums">
                        {formatClp(quote.totalWithIvaClp)}
                        <span className="text-xs font-normal text-slate-300 ml-1.5">
                          (≈ {quote.estimatedUf} UF)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openCheckoutWithPlan('pack_inicia')}
                      className={`px-4 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        checkoutPlanId === 'pack_inicia'
                          ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                          : 'border-slate-600 bg-[#0D1524] text-slate-100 hover:bg-slate-800'
                      }`}
                    >
                      Pack Inicia ({formatClp(29990)} + IVA)
                    </button>
                    <button
                      type="button"
                      onClick={() => openCheckoutWithPlan(checkoutPlanId)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CreditCard className="w-4 h-4" />
                      Solicitar {selectedPlan.name} ({formatClp(selectedPlanTotalClp)})
                    </button>
                  </div>
                </div>

                {/* Inline Plan Selector synced with Flow Checkout Modal */}
                <div className="pt-3 border-t border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-300 mr-1">
                      Plan activo:
                    </span>
                    {QUOTE_PLANS.map((plan) => {
                      const active = checkoutPlanId === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setCheckoutPlanId(plan.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'border-slate-100 bg-slate-100 text-slate-950 font-semibold'
                              : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:border-slate-500'
                          }`}
                        >
                          {plan.name}{' '}
                          <span className={active ? 'text-slate-700 font-mono' : 'text-sky-300 font-mono'}>
                            {formatClp(plan.priceNetClp)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                    {selectedPlan.billingLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Planimetría Arquitectónica: Viñeta, Superficies, Elevaciones y Norma Técnica */}
        <PlanimetryDossierSection
          config={config}
          rooms={rooms}
          quote={quote}
          titleBlock={titleBlock}
          siteContext={siteContext}
          onUpdateTitleBlock={update=>{
            const next=update(titleBlock);
            setTitleBlock(next);
            if(next.projectName!==config.customName) updateConfig('customName',next.projectName);
          }}
          onUpdateSiteContext={setSiteContext}
          onOpenFloorPlanTab={() => {
            setActiveTab('planta');
            document.getElementById('disenar')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onOpenElevationsTab={() => {
            setActiveTab('fachadas');
            document.getElementById('disenar')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onPrintSheets={handleDownloadPlansPdf}
        />

        {/* Saved Projects & Quotes Management */}
        {quoteError && <div role="alert" className="p-4 text-white bg-rose-950">
          No se pudieron cargar las solicitudes. <button className="underline" onClick={() => setRetryQuotes(n => n+1)}>Reintentar</button>
        </div>}
        <QuotesDashboard key={currentUser?.uid ?? 'guest'}
          quotes={quotes}
          loading={loadingQuotes}
          currentUser={currentUser}
          userProfile={userProfile}
          projects={firestoreProjects}
          savingProject={savingProject}
          onSaveCurrentProject={handleSaveCurrentProject}
          onLoadProject={handleLoadFirestoreProject}
          onDeleteProject={handleDeleteFirestoreProject}
          onProjectStatusChange={handleProjectStatusChange}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onOpenCheckout={openCheckoutWithPlan}
          onLoadConfig={handleLoadQuoteConfig}
          onStatusChange={handleStatusChange}
        />

        {/* Superadmin Oversight Panel (exclusive to naourclaudio@gmail.com) */}
        {isSuperAdmin && (
          <SuperadminPanel
            projects={firestoreProjects}
            onLoadProject={handleLoadFirestoreProject}
          />
        )}

        {/* Guides, Plans, Help & Consultas */}
        <GuidesAndConsultas
          config={config}
          onSelectSystem={(sys) => {
            updateConfig('system', sys);
            setActiveTab('3d');
            document.getElementById('disenar')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSelectPlanForCheckout={openCheckoutWithPlan}
        />
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-800 bg-[#0B1120] py-8 px-4 sm:px-6 no-print">
        <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            <div className="font-display font-semibold text-white">
              Oficina Virtual de Arquitectura · Sistema de Arquitectura Virtualizada creado por Claudio Naour SpA
            </div>
            <div className="mt-1">
              Diseño referencial. El proyecto definitivo para permiso de edificación lo firma un arquitecto y lo calcula un ingeniero. · Claudio Naour SpA · RUT 77.821.271-4
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-300">
            <a href="#disenar" className="hover:text-white">
              Diseñador 3D
            </a>
            <a href="#guias" className="hover:text-white">
              Normas OGUC / RT 2025
            </a>
            <a href="#planes" className="hover:text-white">
              Planes
            </a>
            <a href="#consultas" className="hover:text-white">
              Consultas
            </a>
          </div>
        </div>
      </footer>

      {/* User Registration / Sign-In & Plan Quota Modal */}
      <AuthAndAccountModal
        isOpen={authModalOpen}
        user={currentUser}
        profile={userProfile}
        pii={userPii}
        onClose={() => setAuthModalOpen(false)}
        onProfileSynced={(prof, pii) => {
          setUserProfile(prof);
          setUserPii(pii);
        }}
        onOpenCheckout={openCheckoutWithPlan}
      />

      {/* Integrated Payment Gateway & Quote Checkout Modal */}
      <QuotePaymentModal
        isOpen={checkoutOpen}
        initialPlanId={checkoutPlanId}
        config={config}
        quote={quote}
        currentUser={currentUser}
        userProfile={userProfile}
        userPii={userPii}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onPaymentActivated={(createdProjectId) => {
          if (createdProjectId) setActiveProjectId(createdProjectId);
        }}
        onPlanChange={setCheckoutPlanId}
        onClose={() => setCheckoutOpen(false)}
        onQuoteCreated={handleQuoteCreated}
      />
    </div>
  );
}
