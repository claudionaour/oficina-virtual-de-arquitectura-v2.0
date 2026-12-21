export type ConstructionSystem = 'madera' | 'sip' | 'metalcon';
export type RoofType = 'un_agua' | 'dos_aguas' | 'cuatro_aguas';
export type RoofMaterialType =
  | 'zincalum_ondulado'
  | 'panel_pv4'
  | 'teja_asfaltica'
  | 'teja_colonial';
export type RoofStructure = 'vigas_vista' | 'cerchas';
export type FoundationType = 'pilotes' | 'radier';
export type PoyoType = 'hormigon_prefabricado' | 'madera_tratada' | 'base_metalica';
export type TerrainSlope = 'plano' | 'pendiente_suave' | 'pendiente_pronunciada';
export type SoilType = 'arcilloso' | 'arenoso' | 'rocoso';
export type RainfallLevel = 'baja' | 'media' | 'alta';
export type WindExposure = 'costa' | 'interior' | 'montana';
export type EnergyEfficiencyLevel = 'estandar' | 'eco_eficiente' | 'passive_house';
export type UserProfileType = 'persona' | 'constructora' | 'arquitecto';
export type PaymentMethod = 'flow_webpay' | 'khipu_transferencia' | 'solicitud_gratuita';

export type QuoteStatus =
  | 'Pagada · En revisión técnica'
  | 'Solicitud recibida'
  | 'En proceso'
  | 'Cotización emitida'
  | 'Aprobada'
  | 'Aprobada para obra'
  | 'Retracto / Cancelada';

export interface CladdingFinish {
  id: string;
  name: string;
  subtitle: string;
  wallHex: string;
  trimHex: string;
  roofHex: string;
  roughness: number;
  metalness: number;
  pricePerM2Clp: number;
}

export interface ThermalZoneSpec {
  zone: number;
  label: string;
  cities: string;
  maxWallU: number;
  maxRoofU: number;
  maxFloorU: number;
  recommendedInsulation: string;
  windowSpec: string;
  costMultiplier: number;
}

export interface RoomWindowSpec {
  count: number;
  widthM: number;
  heightM: number;
}

export type CustomSpaceKind =
  | 'dormitorio_principal'
  | 'dormitorio'
  | 'cocina'
  | 'comedor'
  | 'living'
  | 'bano'
  | 'logia'
  | 'sala_lavados'
  | 'biblioteca'
  | 'sala_estudio'
  | 'sala_trabajo'
  | 'estacionamiento_techado'
  | 'vestidor'
  | 'bodega'
  | 'hall_acceso'
  | 'quincho'
  | 'terraza';

export interface CustomSpaceSpec {
  id: string;
  kind: CustomSpaceKind;
  name: string;
  floor: 1 | 2;
  widthM: number;
  lengthM: number;
}

export interface HouseConfig {
  modelId: string;
  customName: string;
  floors: 1 | 2;
  bedrooms: 1 | 2 | 3 | 4;
  bathrooms: 1 | 2 | 3;
  widthM: number;
  lengthM: number;
  wallHeightM: number;
  roofSlopePct: number;
  piloteSpacingM: number;
  system: ConstructionSystem;
  roofType: RoofType;
  roofMaterial?: RoofMaterialType;
  roofStructure: RoofStructure;
  foundation: FoundationType;
  poyoType?: PoyoType;
  terrainSlope?: TerrainSlope;
  soilType?: SoilType;
  rainfall?: RainfallLevel;
  windExposure?: WindExposure;
  energyEfficiency?: EnergyEfficiencyLevel;
  claddingId: string;
  windowFrameColor: 'antracita' | 'negro' | 'blanco' | 'madera';
  thermalZone: number;
  hasTerrace: boolean;
  terraceM2: number;
  hasQuincho: boolean;
  hasEnSuite: boolean;
  hasLogia: boolean;
  roomWindows?: Record<string, RoomWindowSpec>;
  customSpaces?: CustomSpaceSpec[];
}

export interface HouseModelPreset {
  id: string;
  name: string;
  category: 'Casa 2D' | 'Casa 3D' | 'Cabaña';
  tagline: string;
  areaM2: number;
  highlights: string[];
  config: HouseConfig;
}

export type RoomKind =
  | 'living_cocina'
  | 'dormitorio_principal'
  | 'dormitorio'
  | 'cocina'
  | 'comedor'
  | 'living'
  | 'bano'
  | 'circulacion'
  | 'terraza'
  | 'quincho'
  | 'logia'
  | 'sala_lavados'
  | 'biblioteca'
  | 'sala_estudio'
  | 'sala_trabajo'
  | 'estacionamiento_techado'
  | 'vestidor'
  | 'bodega'
  | 'hall_acceso';

export interface OpeningSpec {
  id: string;
  code: string;
  kind: 'puerta' | 'ventana';
  wall: 'norte' | 'sur' | 'este' | 'oeste';
  offsetAlongWallM: number;
  widthM: number;
  heightM: number;
  sillHeightM: number;
  label: string;
  roomId: string;
}

export interface PlacedWindow {
  id: string;
  code: string;
  roomId: string;
  roomName: string;
  floor: 1 | 2;
  wall: 'norte' | 'sur' | 'este' | 'oeste';
  cx: number;
  cy: number;
  widthM: number;
  heightM: number;
  sillHeightM: number;
}

export interface RoomSpec {
  id: string;
  name: string;
  kind: RoomKind;
  floor: 1 | 2;
  x: number; // meters from left (west)
  y: number; // meters from top (north)
  width: number; // meters
  length: number; // meters
  areaM2: number;
  hasWindow: boolean;
  doorCount: number;
  isCustom?: boolean;
}

export interface ComplianceCheckItem {
  id: string;
  norm: 'OGUC' | 'RT 2025' | 'DFL-2' | 'Estructura';
  article: string;
  title: string;
  detail: string;
  passed: boolean;
  fixHint?: string;
}

export interface ComplianceReport {
  score: number;
  total: number;
  passedAll: boolean;
  items: ComplianceCheckItem[];
}

export interface MaterialLineItem {
  id: string;
  partida: string;
  material: string;
  unit: string;
  quantity: number;
  unitPriceClp: number;
  subtotalClp: number;
}

export interface QuoteCalculation {
  interiorAreaM2: number;
  terraceAreaM2: number;
  totalBuiltAreaM2: number;
  kitPrefabClp: number;
  assemblyClp: number;
  totalNetClp: number;
  ivaClp: number;
  totalWithIvaClp: number;
  estimatedUf: number;
  foundationComplexity: {
    label: string;
    factor: number;
    slopeName: string;
    soilName: string;
  };
  climateSpecs: {
    rainfallName: string;
    windName: string;
    waterproofingSpec: string;
    anchorageSpec: string;
  };
  thermalPerformance: {
    levelName: string;
    insulationSpec: string;
    glazingSpec: string;
    effectiveWallU: number;
    effectiveRoofU: number;
    estimatedSavingPct: number;
  };
  materials: MaterialLineItem[];
  doorsSummary: Array<{ code: string; dimension: string; qty: number; spec: string }>;
  windowsSummary: Array<{
    code: string;
    dimension: string;
    qty: number;
    spec: string;
    roomNames?: string;
  }>;
}

export interface QuotePlan {
  id: 'pack_inicia' | 'un_plano' | 'pro' | 'empresa' | 'empresa_plus' | 'reserva_kit';
  name: string;
  badge?: string;
  priceNetClp: number;
  billingLabel: string;
  description: string;
  includes: string[];
  allowsDownloadA3: boolean;
  allowsMaterialsExport: boolean;
}

export interface QuoteRequestRecord {
  ownerId?: string | null;
  id: string;
  createdAt: string;
  planId: QuotePlan['id'];
  planName: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantRut?: string;
  commune: string;
  profileType: UserProfileType;
  notes: string;
  paymentMethod: PaymentMethod;
  transactionCode: string;
  paidAmountClp: number;
  amountDueClp?: number;
  projectEstimateClp: number;
  status: QuoteStatus;
  config: HouseConfig;
  totalAreaM2: number;
}

export interface EmailNotificationPreferences {
  enabled: boolean;
  email: string;
  notifyOnApproved: boolean;
  notifyOnInProgress: boolean;
  updatedAt?: string;
}

export interface NotificationDispatchResult {
  sent: boolean;
  recipient: string;
  quoteId: string;
  projectName: string;
  triggerStatus: string;
  deliveryMode: 'smtp_resend' | 'registrada';
  sentAt: string;
}

export type SheetFormatId = 'A3_297x420' | 'pliego_60x90' | 'pliego_75x105';

export interface RevisionEntry {
  id: string;
  rev: string;
  date: string;
  description: string;
  author: string;
}

export interface TitleBlockData {
  projectName: string;
  locationAddress: string;
  commune: string;
  rolSii: string;
  planType: string;
  ownerName: string;
  ownerRut: string;
  architectName: string;
  architectRegistration: string;
  drafterName: string;
  scaleLabel: '1:50' | '1:75' | '1:100';
  date: string;
  sheetNumber: string;
  totalSheets: string;
  sheetFormat: SheetFormatId;
  ownerSigned: boolean;
  architectSigned: boolean;
  revisions: RevisionEntry[];
}

export interface SiteContextData {
  lotFrontM: number;
  lotDepthM: number;
  lotAreaM2: number;
  frontSetbackM: number;
  sideSetbackM: number;
  rearSetbackM: number;
  northAngleDeg: number;
  streetName: string;
  cornerStreetName: string;
  rasanteDeg: 60 | 70 | 80;
  naturalGroundLevel: string;
  stormwaterSlopePct: number;
}

export type ActivePlanId = 'sin_plan' | QuotePlan['id'];
export type AccountPaymentStatus = 'pendiente' | 'pagado' | 'ilimitado';

export interface UserAccountProfile {
  uid: string;
  displayName: string;
  profileType: UserProfileType;
  role: 'user' | 'superadmin';
  activePlanId: ActivePlanId;
  paymentStatus: AccountPaymentStatus;
  maxProjects: number;
  projectsCount: number;
  lastPaymentId?: string;
  lastProjectId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivatePii {
  uid: string;
  email: string;
  phone?: string;
  rut?: string;
  commune?: string;
  updatedAt?: unknown;
}

export interface FirestorePaymentRecord {
  id: string;
  ownerId: string;
  planId: QuotePlan['id'];
  planName: string;
  paymentMethod: 'flow_webpay' | 'khipu_transferencia' | 'cortesia_admin';
  transactionCode: string;
  amountClp: number;
  maxProjectsGranted: number;
  status: 'pagado' | 'reembolsado';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProjectWorkflowStatus = 'En diseño' | QuoteStatus;

export interface FirestoreProjectRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  planId: string;
  status: ProjectWorkflowStatus;
  system: ConstructionSystem;
  commune: string;
  totalAreaM2: number;
  projectEstimateClp: number;
  config: HouseConfig;
  createdAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}


