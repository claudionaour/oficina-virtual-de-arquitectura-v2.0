import type {
  HouseConfig,
  QuoteCalculation,
  RoomSpec,
  SheetFormatId,
  SiteContextData,
  TitleBlockData,
} from '../types/architecture';

export interface SheetFormatSpec {
  id: SheetFormatId;
  name: string;
  dimensionsLabel: string;
  marginsLabel: string;
  usageChile: string;
}

export const SHEET_FORMATS: Record<SheetFormatId, SheetFormatSpec> = {
  A3_297x420: {
    id: 'A3_297x420',
    name: 'Formato A3 (ISO 216)',
    dimensionsLabel: '29,7 × 42,0 cm',
    marginsLabel: 'Sup/Inf/Der 10 mm · Izq. archivado 20 mm',
    usageChile: 'Anteproyectos, revisiones de obra, anexos técnicos y exportación PDF directa',
  },
  pliego_60x90: {
    id: 'pliego_60x90',
    name: 'Pliego Normalizado 60 × 90',
    dimensionsLabel: '60,0 × 90,0 cm',
    marginsLabel: 'Perimetral 15 mm · Borde izquierdo 30 mm',
    usageChile: 'Formato habitual en Chile para carpetas municipales (DOM) de viviendas unifamiliares',
  },
  pliego_75x105: {
    id: 'pliego_75x105',
    name: 'Pliego Mayor 75 × 105',
    dimensionsLabel: '75,0 × 105,0 cm',
    marginsLabel: 'Perimetral 20 mm · Borde izquierdo 35 mm',
    usageChile: 'Legajos de obra completa, detalles constructivos 1:20 y emplazamientos extensos',
  },
};

export function createDefaultTitleBlock(projectName: string): TitleBlockData {
  const today = new Date().toISOString().slice(0, 10);
  return {
    projectName,
    locationAddress: 'Parcela 14, Camino Vecinal Sur',
    commune: 'Puerto Varas, Región de Los Lagos',
    rolSii: '1402-38',
    planType: 'Arquitectura · Planta General, Elevaciones y Escantillón',
    ownerName: 'Familia González Pérez',
    ownerRut: '15.482.910-4',
    architectName: 'Claudio Naour / Arquitecto Patrocinante',
    architectRegistration: 'Patente Prof. N° 18.420 · Reg. MINVU',
    drafterName: 'Equipo Técnico · Oficina Virtual de Arquitectura',
    scaleLabel: '1:50',
    date: today,
    sheetNumber: 'A-01',
    totalSheets: '04',
    sheetFormat: 'pliego_60x90',
    ownerSigned: false,
    architectSigned: false,
    revisions: [
      {
        id: 'rev-a',
        rev: 'A',
        date: today,
        description: 'Emisión inicial para revisión preliminar de recintos y emplazamiento',
        author: 'Arquitectura',
      },
      {
        id: 'rev-b',
        rev: 'B',
        date: today,
        description: 'Ajuste de vanos, pendientes de cubierta y cumplimiento RT 2025',
        author: 'Ingeniería / Dibujo',
      },
    ],
  };
}

export function createDefaultSiteContext(): SiteContextData {
  return {
    lotFrontM: 18,
    lotDepthM: 25,
    lotAreaM2: 450,
    frontSetbackM: 5,
    sideSetbackM: 3,
    rearSetbackM: 4,
    northAngleDeg: 0,
    streetName: 'Calle Los Robles',
    cornerStreetName: 'Pasaje Arrayán',
    rasanteDeg: 70,
    naturalGroundLevel: 'N.T.N. ±0.00 m',
    stormwaterSlopePct: 2,
  };
}

export interface SurfaceSummary {
  lotAreaM2: number;
  floor1InteriorM2: number;
  floor2InteriorM2: number;
  interiorUsefulM2: number;
  terraceQuinchoPhysicalM2: number;
  terraceQuinchoComputableM2: number;
  totalBuiltComputableM2: number;
  groundFootprintM2: number;
  frontSetbackAreaM2: number;
  freeAreaM2: number;
  occupancyPct: number;
  constructibilityCoeff: number;
  isDfl2Compliant: boolean;
}

export function computeSurfaceSummary(
  config: HouseConfig,
  rooms: RoomSpec[],
  quote: QuoteCalculation,
  site: SiteContextData
): SurfaceSummary {
  const isSemiCovered = (kind: RoomSpec['kind']) =>
    kind === 'terraza' || kind === 'quincho' || kind === 'estacionamiento_techado';

  const floor1InteriorM2 = rooms
    .filter((r) => r.floor === 1 && !isSemiCovered(r.kind))
    .reduce((acc, r) => acc + r.areaM2, 0);

  const floor2InteriorM2 = rooms
    .filter((r) => r.floor === 2 && !isSemiCovered(r.kind))
    .reduce((acc, r) => acc + r.areaM2, 0);

  const interiorUsefulM2 = Number((floor1InteriorM2 + floor2InteriorM2).toFixed(1));

  const terraceQuinchoPhysicalM2 = Number(
    rooms
      .filter((r) => isSemiCovered(r.kind))
      .reduce((acc, r) => acc + r.areaM2, 0)
      .toFixed(1)
  );

  // OGUC Art. 5.1.11: recintos cubiertos abiertos por un lado computan al 50%
  const terraceQuinchoComputableM2 = Number((terraceQuinchoPhysicalM2 * 0.5).toFixed(1));
  const totalBuiltComputableM2 = Number(
    (interiorUsefulM2 + terraceQuinchoComputableM2).toFixed(1)
  );

  const groundFootprintM2 = Number(
    (
      floor1InteriorM2 +
      rooms
        .filter((r) => r.floor === 1 && isSemiCovered(r.kind))
        .reduce((acc, r) => acc + r.areaM2, 0)
    ).toFixed(1)
  );
  const safeLotArea = Math.max(60, Number(site.lotAreaM2) || 450);
  const frontSetbackAreaM2 = Number(
    Math.min(safeLotArea, Math.max(0, site.lotFrontM) * Math.max(0, site.frontSetbackM)).toFixed(1)
  );
  const freeAreaM2 = Number(Math.max(0, safeLotArea - groundFootprintM2).toFixed(1));
  const occupancyPct = Number(((groundFootprintM2 / safeLotArea) * 100).toFixed(1));
  const constructibilityCoeff = Number((totalBuiltComputableM2 / safeLotArea).toFixed(2));

  // Keep consistent check against quote interior vs total computable
  const dfl2Reference = Math.max(totalBuiltComputableM2, quote.interiorAreaM2);

  return {
    lotAreaM2: safeLotArea,
    floor1InteriorM2: Number(floor1InteriorM2.toFixed(1)),
    floor2InteriorM2: Number(floor2InteriorM2.toFixed(1)),
    interiorUsefulM2,
    terraceQuinchoPhysicalM2,
    terraceQuinchoComputableM2,
    totalBuiltComputableM2,
    groundFootprintM2,
    frontSetbackAreaM2,
    freeAreaM2,
    occupancyPct,
    constructibilityCoeff,
    isDfl2Compliant: dfl2Reference <= 140,
  };
}

export interface TitleBlockChecklistItem {
  id: string;
  label: string;
  category: 'Técnico' | 'Legal' | 'Administrativo';
  completed: boolean;
}

export function getTitleBlockChecklist(tb: TitleBlockData): TitleBlockChecklistItem[] {
  return [
    {
      id: 'projectName',
      label: 'Nombre del proyecto',
      category: 'Administrativo',
      completed: tb.projectName.trim().length >= 3,
    },
    {
      id: 'location',
      label: 'Ubicación, comuna y Rol SII',
      category: 'Legal',
      completed: tb.locationAddress.trim().length >= 4 && tb.commune.trim().length >= 3,
    },
    {
      id: 'planType',
      label: 'Tipo de plano / contenido',
      category: 'Técnico',
      completed: tb.planType.trim().length >= 4,
    },
    {
      id: 'owner',
      label: 'Propietario y RUT',
      category: 'Legal',
      completed: tb.ownerName.trim().length >= 3 && tb.ownerRut.trim().length >= 6,
    },
    {
      id: 'architect',
      label: 'Arquitecto / dibujante responsable',
      category: 'Legal',
      completed: tb.architectName.trim().length >= 3 && tb.drafterName.trim().length >= 3,
    },
    {
      id: 'scale',
      label: 'Escala numérica y gráfica',
      category: 'Técnico',
      completed: Boolean(tb.scaleLabel),
    },
    {
      id: 'date',
      label: 'Fecha de emisión',
      category: 'Administrativo',
      completed: Boolean(tb.date),
    },
    {
      id: 'sheetNumber',
      label: 'Número de lámina y formato',
      category: 'Administrativo',
      completed: tb.sheetNumber.trim().length >= 2 && Boolean(tb.sheetFormat),
    },
    {
      id: 'signatures',
      label: 'Firmas (Propietario y Arquitecto)',
      category: 'Legal',
      completed: tb.ownerSigned && tb.architectSigned,
    },
    {
      id: 'revisions',
      label: 'Registro de revisiones',
      category: 'Técnico',
      completed: tb.revisions.length > 0,
    },
  ];
}
