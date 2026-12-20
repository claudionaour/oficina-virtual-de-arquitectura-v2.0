import {
  CLADDING_FINISHES,
  ENERGY_EFFICIENCY_OPTIONS,
  POYO_OPTIONS,
  RAINFALL_OPTIONS,
  ROOF_MATERIAL_OPTIONS,
  ROOF_WATER_OPTIONS,
  SOIL_TYPE_OPTIONS,
  SYSTEM_DETAILS,
  TERRAIN_SLOPE_OPTIONS,
  THERMAL_ZONES,
  UF_VALUE_CLP,
  WIND_EXPOSURE_OPTIONS,
} from '../data/catalog';
import type {
  ComplianceCheckItem,
  ComplianceReport,
  HouseConfig,
  MaterialLineItem,
  OpeningSpec,
  PlacedWindow,
  QuoteCalculation,
  RoomKind,
  RoomSpec,
  RoomWindowSpec,
} from '../types/architecture';

export function getMinRequiredRoofSlopePct(config: HouseConfig): number {
  const matOpt = ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'];
  const climateExtra =
    config.rainfall === 'alta' || config.thermalZone >= 7 ? 2 : 0;
  return Math.min(matOpt.maxSlopePct, matOpt.minSlopePct + climateExtra);
}

export function getDefaultRoomWindowSpec(kind: RoomKind): RoomWindowSpec {
  switch (kind) {
    case 'living_cocina':
    case 'living':
      return { count: 2, widthM: 1.8, heightM: 1.6 };
    case 'comedor':
    case 'biblioteca':
    case 'sala_estudio':
    case 'sala_trabajo':
      return { count: 1, widthM: 1.5, heightM: 1.4 };
    case 'dormitorio_principal':
      return { count: 1, widthM: 1.5, heightM: 1.4 };
    case 'dormitorio':
      return { count: 1, widthM: 1.3, heightM: 1.3 };
    case 'cocina':
      return { count: 1, widthM: 1.4, heightM: 1.1 };
    case 'bano':
      return { count: 1, widthM: 0.7, heightM: 0.6 };
    case 'logia':
    case 'sala_lavados':
      return { count: 1, widthM: 0.9, heightM: 1.0 };
    case 'hall_acceso':
      return { count: 1, widthM: 0.8, heightM: 1.4 };
    case 'vestidor':
    case 'bodega':
      return { count: 0, widthM: 0.7, heightM: 0.6 };
    case 'quincho':
      return { count: 1, widthM: 1.8, heightM: 1.4 };
    case 'estacionamiento_techado':
    case 'terraza':
    case 'circulacion':
    default:
      return { count: 0, widthM: 0.8, heightM: 0.8 };
  }
}

export function getRoomWindowSpec(room: RoomSpec, config: HouseConfig): RoomWindowSpec {
  const base = getDefaultRoomWindowSpec(room.kind);
  const custom = config.roomWindows?.[room.id];
  if (!custom) return base;
  return {
    count: Math.max(0, Math.min(4, Math.round(custom.count))),
    widthM: Number(Math.max(0.5, Math.min(2.8, custom.widthM)).toFixed(2)),
    heightM: Number(Math.max(0.4, Math.min(2.2, custom.heightM)).toFixed(2)),
  };
}

export function getAllPlacedWindows(rooms: RoomSpec[], config: HouseConfig): PlacedWindow[] {
  const placed: PlacedWindow[] = [];
  const W = config.widthM;
  const L = config.lengthM;
  const f2W = config.floors === 2 ? Number((W * 0.72).toFixed(2)) : W;
  const qL = Number(Math.min(L, 4.8).toFixed(2));
  let seq = 1;

  for (const room of rooms) {
    if (
      room.kind === 'terraza' ||
      room.kind === 'circulacion' ||
      room.kind === 'estacionamiento_techado'
    ) {
      continue;
    }
    const spec = getRoomWindowSpec(room, config);
    if (spec.count <= 0) continue;

    const floorW = room.floor === 2 ? f2W : W;
    type WallCandidate = {
      wall: 'norte' | 'sur' | 'este' | 'oeste';
      segStart: number;
      segEnd: number;
      fixedCoord: number;
    };
    const candidates: WallCandidate[] = [];

    if (room.isCustom) {
      // Custom annex modules expose North, West, and East exterior edges cleanly
      if (room.width >= 0.8) {
        candidates.push({
          wall: 'norte',
          segStart: room.x + 0.2,
          segEnd: room.x + room.width - 0.2,
          fixedCoord: room.y,
        });
      }
      if (room.length >= 0.8) {
        candidates.push({
          wall: 'este',
          segStart: room.y + 0.2,
          segEnd: room.y + room.length - 0.2,
          fixedCoord: room.x + room.width,
        });
        candidates.push({
          wall: 'oeste',
          segStart: room.y + 0.2,
          segEnd: room.y + room.length - 0.2,
          fixedCoord: room.x,
        });
      }
    } else if (room.kind === 'quincho') {
      candidates.push({
        wall: 'norte',
        segStart: room.x + 0.3,
        segEnd: room.x + room.width - 0.3,
        fixedCoord: 0,
      });
    } else {
      if (Math.abs(room.y) < 0.05) {
        candidates.push({
          wall: 'norte',
          segStart: room.x + 0.25,
          segEnd: room.x + room.width - 0.25,
          fixedCoord: 0,
        });
      }
      if (Math.abs(room.y + room.length - L) < 0.05) {
        const doorClearance = room.id === 'living_cocina' ? 1.35 : 0.25;
        if (room.x + room.width - 0.25 - (room.x + doorClearance) >= 0.55) {
          candidates.push({
            wall: 'sur',
            segStart: room.x + doorClearance,
            segEnd: room.x + room.width - 0.25,
            fixedCoord: L,
          });
        }
      }
      if (Math.abs(room.x) < 0.05) {
        candidates.push({
          wall: 'oeste',
          segStart: room.y + 0.25,
          segEnd: room.y + room.length - 0.25,
          fixedCoord: 0,
        });
      }
      if (
        Math.abs(room.x + room.width - floorW) < 0.05 &&
        !(room.floor === 1 && config.hasQuincho && room.y < qL - 0.05)
      ) {
        candidates.push({
          wall: 'este',
          segStart: room.y + 0.25,
          segEnd: room.y + room.length - 0.25,
          fixedCoord: floorW,
        });
      }
    }

    const validCandidates = candidates.filter((c) => c.segEnd - c.segStart >= 0.5);
    if (validCandidates.length === 0) {
      validCandidates.push({
        wall: 'norte',
        segStart: room.x + 0.2,
        segEnd: room.x + Math.max(0.8, room.width - 0.2),
        fixedCoord: room.y,
      });
    }

    const wallOrder =
      room.kind === 'living_cocina' || room.kind === 'living'
        ? ['sur', 'norte', 'oeste', 'este']
        : room.kind === 'dormitorio_principal' || room.kind === 'dormitorio'
        ? ['sur', 'este', 'norte', 'oeste']
        : ['norte', 'este', 'oeste', 'sur'];

    validCandidates.sort((a, b) => wallOrder.indexOf(a.wall) - wallOrder.indexOf(b.wall));

    const buckets: number[] = validCandidates.map(() => 0);
    for (let i = 0; i < spec.count; i++) {
      buckets[i % validCandidates.length] += 1;
    }

    const effectiveH = Number(
      Math.min(spec.heightM, Math.max(0.4, config.wallHeightM - 0.2)).toFixed(2)
    );
    const sillHeightM =
      effectiveH >= 1.85
        ? 0.08
        : room.kind === 'bano'
        ? Math.max(0.4, Number((config.wallHeightM - 0.25 - effectiveH).toFixed(2)))
        : Math.max(0.15, Math.min(0.95, Number((config.wallHeightM - 0.25 - effectiveH).toFixed(2))));

    validCandidates.forEach((cand, idx) => {
      const n = buckets[idx];
      if (n <= 0) return;
      const totalSpan = Math.max(0.5, cand.segEnd - cand.segStart);
      const slotSpan = totalSpan / n;
      for (let j = 0; j < n; j++) {
        const posAlong = cand.segStart + (j + 0.5) * slotSpan;
        const effectiveW = Number(
          Math.min(spec.widthM, Math.max(0.45, slotSpan - 0.14)).toFixed(2)
        );
        const cx =
          cand.wall === 'norte' || cand.wall === 'sur' ? posAlong : cand.fixedCoord;
        const cy =
          cand.wall === 'norte' || cand.wall === 'sur' ? cand.fixedCoord : posAlong;

        placed.push({
          id: `${room.id}_w${seq}`,
          code: `V-${String(seq).padStart(2, '0')}`,
          roomId: room.id,
          roomName: room.name,
          floor: room.floor,
          wall: cand.wall,
          cx: Number(cx.toFixed(2)),
          cy: Number(cy.toFixed(2)),
          widthM: effectiveW,
          heightM: effectiveH,
          sillHeightM,
        });
        seq += 1;
      }
    });
  }

  return placed;
}

export function formatClp(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function generateLayout(config: HouseConfig): {
  rooms: RoomSpec[];
  openings: OpeningSpec[];
} {
  const W = config.widthM;
  const L = config.lengthM;
  const rooms: RoomSpec[] = [];
  const openings: OpeningSpec[] = [];

  // Split footprint cleanly: Living/Kitchen zone on left/front, Private zone on right
  const hasSecondFloor = config.floors === 2;
  const livingWidth = Number((W * (config.bedrooms >= 3 && !hasSecondFloor ? 0.44 : 0.5)).toFixed(2));
  const privateWidth = Number((W - livingWidth).toFixed(2));

  // Floor 1 Living + Kitchen
  rooms.push({
    id: 'living_cocina',
    name: 'Estar · Comedor · Cocina',
    kind: 'living_cocina',
    floor: 1,
    x: 0,
    y: 0,
    width: livingWidth,
    length: config.hasLogia ? Number((L * 0.78).toFixed(2)) : L,
    areaM2: Number((livingWidth * (config.hasLogia ? L * 0.78 : L)).toFixed(1)),
    hasWindow: true,
    doorCount: 1,
  });

  if (config.hasLogia) {
    const logiaLen = Number((L * 0.22).toFixed(2));
    rooms.push({
      id: 'logia',
      name: 'Logia / Despensa',
      kind: 'logia',
      floor: 1,
      x: 0,
      y: Number((L * 0.78).toFixed(2)),
      width: livingWidth,
      length: logiaLen,
      areaM2: Number((livingWidth * logiaLen).toFixed(1)),
      hasWindow: true,
      doorCount: 1,
    });
  }

  // Ground floor bedrooms / bathrooms depending on floors
  if (!hasSecondFloor) {
    const bathRatio = config.bathrooms >= 2 ? 0.32 : 0.26;
    const bathLen = Number((L * bathRatio).toFixed(2));
    const remLen = Number((L - bathLen).toFixed(2));

    if (config.bedrooms === 1) {
      rooms.push({
        id: 'dorm_1',
        name: 'Dormitorio Principal',
        kind: 'dormitorio_principal',
        floor: 1,
        x: livingWidth,
        y: 0,
        width: privateWidth,
        length: remLen,
        areaM2: Number((privateWidth * remLen).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
      rooms.push({
        id: 'bano_1',
        name: 'Baño Completo',
        kind: 'bano',
        floor: 1,
        x: livingWidth,
        y: remLen,
        width: privateWidth,
        length: bathLen,
        areaM2: Number((privateWidth * bathLen).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
    } else if (config.bedrooms === 2) {
      const d1Len = Number((L * 0.42).toFixed(2));
      const d2Len = Number((L * 0.36).toFixed(2));
      const bLen = Number((L - d1Len - d2Len).toFixed(2));
      rooms.push({
        id: 'dorm_1',
        name: config.hasEnSuite ? 'Dorm. Principal (Suite)' : 'Dormitorio Principal',
        kind: 'dormitorio_principal',
        floor: 1,
        x: livingWidth,
        y: 0,
        width: privateWidth,
        length: d1Len,
        areaM2: Number((privateWidth * d1Len).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
      if (config.bathrooms >= 2) {
        const b1W = Number((privateWidth * 0.5).toFixed(2));
        rooms.push({
          id: 'bano_1',
          name: config.hasEnSuite ? 'Baño Suite' : 'Baño 1',
          kind: 'bano',
          floor: 1,
          x: livingWidth,
          y: d1Len,
          width: b1W,
          length: bLen,
          areaM2: Number((b1W * bLen).toFixed(1)),
          hasWindow: true,
          doorCount: 1,
        });
        rooms.push({
          id: 'bano_2',
          name: 'Baño 2',
          kind: 'bano',
          floor: 1,
          x: Number((livingWidth + b1W).toFixed(2)),
          y: d1Len,
          width: Number((privateWidth - b1W).toFixed(2)),
          length: bLen,
          areaM2: Number(((privateWidth - b1W) * bLen).toFixed(1)),
          hasWindow: true,
          doorCount: 1,
        });
      } else {
        rooms.push({
          id: 'bano_1',
          name: 'Baño Completo',
          kind: 'bano',
          floor: 1,
          x: livingWidth,
          y: d1Len,
          width: privateWidth,
          length: bLen,
          areaM2: Number((privateWidth * bLen).toFixed(1)),
          hasWindow: true,
          doorCount: 1,
        });
      }
      rooms.push({
        id: 'dorm_2',
        name: 'Dormitorio 2',
        kind: 'dormitorio',
        floor: 1,
        x: livingWidth,
        y: Number((d1Len + bLen).toFixed(2)),
        width: privateWidth,
        length: d2Len,
        areaM2: Number((privateWidth * d2Len).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
    } else {
      // 3 or 4 bedrooms on 1 floor
      const wingCols = 2;
      const colW = Number((privateWidth / wingCols).toFixed(2));
      const rowH = Number((L / 2).toFixed(2));

      rooms.push({
        id: 'dorm_1',
        name: config.hasEnSuite ? 'Dorm. Principal (Suite)' : 'Dormitorio Principal',
        kind: 'dormitorio_principal',
        floor: 1,
        x: livingWidth,
        y: 0,
        width: colW,
        length: rowH,
        areaM2: Number((colW * rowH).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
      rooms.push({
        id: 'dorm_2',
        name: 'Dormitorio 2',
        kind: 'dormitorio',
        floor: 1,
        x: Number((livingWidth + colW).toFixed(2)),
        y: 0,
        width: Number((privateWidth - colW).toFixed(2)),
        length: rowH,
        areaM2: Number(((privateWidth - colW) * rowH).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });

      const bLen = Number((rowH * 0.42).toFixed(2));
      const d3Len = Number((rowH - bLen).toFixed(2));

      rooms.push({
        id: 'bano_1',
        name: 'Baño 1',
        kind: 'bano',
        floor: 1,
        x: livingWidth,
        y: rowH,
        width: colW,
        length: bLen,
        areaM2: Number((colW * bLen).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });

      if (config.bathrooms >= 2) {
        rooms.push({
          id: 'bano_2',
          name: 'Baño 2',
          kind: 'bano',
          floor: 1,
          x: Number((livingWidth + colW).toFixed(2)),
          y: rowH,
          width: Number((privateWidth - colW).toFixed(2)),
          length: bLen,
          areaM2: Number(((privateWidth - colW) * bLen).toFixed(1)),
          hasWindow: true,
          doorCount: 1,
        });
      }

      rooms.push({
        id: 'dorm_3',
        name: 'Dormitorio 3',
        kind: 'dormitorio',
        floor: 1,
        x: livingWidth,
        y: Number((rowH + bLen).toFixed(2)),
        width: config.bedrooms === 4 ? colW : privateWidth,
        length: d3Len,
        areaM2: Number(((config.bedrooms === 4 ? colW : privateWidth) * d3Len).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });

      if (config.bedrooms === 4) {
        rooms.push({
          id: 'dorm_4',
          name: 'Dormitorio 4 / Escritorio',
          kind: 'dormitorio',
          floor: 1,
          x: Number((livingWidth + colW).toFixed(2)),
          y: Number((rowH + bLen).toFixed(2)),
          width: Number((privateWidth - colW).toFixed(2)),
          length: d3Len,
          areaM2: Number(((privateWidth - colW) * d3Len).toFixed(1)),
          hasWindow: true,
          doorCount: 1,
        });
      }
    }
  } else {
    // 2 Floors: Ground floor has bathroom + staircase/study or guest bedroom; 2nd floor has bedrooms
    const b1Len = Number((L * 0.42).toFixed(2));
    rooms.push({
      id: 'bano_1',
      name: 'Baño Visitas + Escalera',
      kind: 'bano',
      floor: 1,
      x: livingWidth,
      y: 0,
      width: privateWidth,
      length: b1Len,
      areaM2: Number((privateWidth * b1Len).toFixed(1)),
      hasWindow: true,
      doorCount: 1,
    });
    rooms.push({
      id: 'dorm_1_pb',
      name: 'Dormitorio / Estudio PB',
      kind: 'dormitorio',
      floor: 1,
      x: livingWidth,
      y: b1Len,
      width: privateWidth,
      length: Number((L - b1Len).toFixed(2)),
      areaM2: Number((privateWidth * (L - b1Len)).toFixed(1)),
      hasWindow: true,
      doorCount: 1,
    });

    // Second floor rooms (occupying 65% of W for volumetric articulation)
    const f2W = Number((W * 0.72).toFixed(2));
    const perBedW = Number((f2W / Math.max(2, config.bedrooms - 1)).toFixed(2));
    const bedCountF2 = Math.max(2, config.bedrooms - 1);
    for (let i = 0; i < bedCountF2; i++) {
      rooms.push({
        id: `dorm_f2_${i + 1}`,
        name: i === 0 ? 'Dorm. Principal (Piso 2)' : `Dormitorio ${i + 2} (Piso 2)`,
        kind: i === 0 ? 'dormitorio_principal' : 'dormitorio',
        floor: 2,
        x: Number((i * perBedW).toFixed(2)),
        y: 0,
        width: perBedW,
        length: Number((L * 0.68).toFixed(2)),
        areaM2: Number((perBedW * L * 0.68).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
      });
    }
    rooms.push({
      id: 'bano_f2',
      name: 'Baño Piso 2',
      kind: 'bano',
      floor: 2,
      x: 0,
      y: Number((L * 0.68).toFixed(2)),
      width: f2W,
      length: Number((L * 0.32).toFixed(2)),
      areaM2: Number((f2W * L * 0.32).toFixed(1)),
      hasWindow: true,
      doorCount: 1,
    });
  }

  // Optional covered terrace along South/Front facade
  if (config.hasTerrace && config.terraceM2 > 0) {
    const tDepth = Number(Math.max(1.8, Math.min(3.0, config.terraceM2 / W)).toFixed(2));
    rooms.push({
      id: 'terraza',
      name: 'Terraza Techada',
      kind: 'terraza',
      floor: 1,
      x: 0,
      y: L,
      width: W,
      length: tDepth,
      areaM2: Number((W * tDepth).toFixed(1)),
      hasWindow: false,
      doorCount: 0,
    });
  }

  // Optional Quincho / Taller wing on East side
  if (config.hasQuincho) {
    rooms.push({
      id: 'quincho',
      name: 'Quincho / Taller',
      kind: 'quincho',
      floor: 1,
      x: W,
      y: 0,
      width: 3.6,
      length: Number(Math.min(L, 4.8).toFixed(2)),
      areaM2: Number((3.6 * Math.min(L, 4.8)).toFixed(1)),
      hasWindow: true,
      doorCount: 1,
    });
  }

  // Custom User-Defined Spaces (Modular Annexes & Covered Extensions)
  const customSpaces = config.customSpaces ?? [];
  let westCarportY = 0;
  let eastWingY = config.hasQuincho ? Number(Math.min(L, 4.8).toFixed(2)) : 0;

  const placeNorthAnnexByFloor = (floorTarget: 1 | 2) => {
    const items = customSpaces.filter(
      (cs) =>
        (cs.floor === floorTarget || (floorTarget === 1 && config.floors === 1 && cs.floor === 2)) &&
        cs.kind !== 'estacionamiento_techado' &&
        cs.kind !== 'quincho' &&
        cs.kind !== 'terraza'
    );
    const maxRowWidth = Math.max(W, 10.8);
    let curX = 0;
    let curRowBottomY = 0;
    let rowMaxLen = 0;

    items.forEach((cs) => {
      const rw = Number(Math.max(1.2, Math.min(12, cs.widthM)).toFixed(2));
      const rl = Number(Math.max(1.2, Math.min(12, cs.lengthM)).toFixed(2));
      if (curX > 0 && curX + rw > maxRowWidth + 0.05) {
        curRowBottomY = Number((curRowBottomY - rowMaxLen).toFixed(2));
        curX = 0;
        rowMaxLen = 0;
      }
      const ry = Number((curRowBottomY - rl).toFixed(2));
      rooms.push({
        id: cs.id,
        name: cs.name.trim() || cs.kind,
        kind: cs.kind,
        floor: config.floors === 2 ? cs.floor : 1,
        x: Number(curX.toFixed(2)),
        y: ry,
        width: rw,
        length: rl,
        areaM2: Number((rw * rl).toFixed(1)),
        hasWindow: true,
        doorCount: 1,
        isCustom: true,
      });
      curX = Number((curX + rw).toFixed(2));
      rowMaxLen = Math.max(rowMaxLen, rl);
    });
  };

  placeNorthAnnexByFloor(1);
  if (config.floors === 2) {
    placeNorthAnnexByFloor(2);
  }

  customSpaces.forEach((cs) => {
    const rw = Number(Math.max(1.2, Math.min(12, cs.widthM)).toFixed(2));
    const rl = Number(Math.max(1.2, Math.min(12, cs.lengthM)).toFixed(2));
    if (cs.kind === 'estacionamiento_techado') {
      rooms.push({
        id: cs.id,
        name: cs.name.trim() || 'Estacionamiento Techado',
        kind: 'estacionamiento_techado',
        floor: 1,
        x: Number((-rw).toFixed(2)),
        y: Number(westCarportY.toFixed(2)),
        width: rw,
        length: rl,
        areaM2: Number((rw * rl).toFixed(1)),
        hasWindow: false,
        doorCount: 0,
        isCustom: true,
      });
      westCarportY = Number((westCarportY + rl).toFixed(2));
    } else if (cs.kind === 'quincho' || cs.kind === 'terraza') {
      rooms.push({
        id: cs.id,
        name: cs.name.trim() || (cs.kind === 'quincho' ? 'Quincho Adicional' : 'Terraza Adicional'),
        kind: cs.kind,
        floor: 1,
        x: Number(W.toFixed(2)),
        y: Number(eastWingY.toFixed(2)),
        width: rw,
        length: rl,
        areaM2: Number((rw * rl).toFixed(1)),
        hasWindow: cs.kind === 'quincho',
        doorCount: cs.kind === 'quincho' ? 1 : 0,
        isCustom: true,
      });
      eastWingY = Number((eastWingY + rl).toFixed(2));
    }
  });

  // Standard Openings for Plan A-01
  openings.push(
    {
      id: 'P1',
      code: 'P-01',
      kind: 'puerta',
      wall: 'sur',
      offsetAlongWallM: 1.2,
      widthM: 0.9,
      heightM: 2.1,
      sillHeightM: 0,
      label: 'Acceso Principal Madera/Acero',
      roomId: 'living_cocina',
    },
    {
      id: 'V1',
      code: 'V-01',
      kind: 'ventana',
      wall: 'sur',
      offsetAlongWallM: 2.4,
      widthM: 2.4,
      heightM: 2.1,
      sillHeightM: 0,
      label: 'Ventanal Termopanel Estar',
      roomId: 'living_cocina',
    },
    {
      id: 'V2',
      code: 'V-02',
      kind: 'ventana',
      wall: 'norte',
      offsetAlongWallM: 1.0,
      widthM: 1.8,
      heightM: 1.2,
      sillHeightM: 0.9,
      label: 'Ventana Cocina / Comedor',
      roomId: 'living_cocina',
    },
    {
      id: 'V3',
      code: 'V-03',
      kind: 'ventana',
      wall: 'este',
      offsetAlongWallM: 1.2,
      widthM: 1.5,
      heightM: 1.4,
      sillHeightM: 0.7,
      label: 'Ventana Dormitorio Principal',
      roomId: 'dorm_1',
    },
    {
      id: 'V4',
      code: 'V-04',
      kind: 'ventana',
      wall: 'este',
      offsetAlongWallM: Math.max(1.2, L - 2.2),
      widthM: 1.2,
      heightM: 1.2,
      sillHeightM: 0.9,
      label: 'Ventana Dormitorio 2 / Baño',
      roomId: 'bano_1',
    }
  );

  rooms.forEach((r) => {
    r.hasWindow = getRoomWindowSpec(r, config).count > 0;
  });

  return { rooms, openings };
}

export function evaluateCompliance(config: HouseConfig, rooms: RoomSpec[]): ComplianceReport {
  const isSemiCovered = (kind: RoomKind) =>
    kind === 'terraza' || kind === 'quincho' || kind === 'estacionamiento_techado';

  const interiorArea = rooms
    .filter((r) => !isSemiCovered(r.kind))
    .reduce((acc, r) => acc + r.areaM2, 0);
  const thermalSpec =
    THERMAL_ZONES.find((z) => z.zone === config.thermalZone) ?? THERMAL_ZONES[2];

  const habitableWithoutWindow = rooms.filter(
    (r) =>
      (r.kind === 'living_cocina' ||
        r.kind === 'living' ||
        r.kind === 'comedor' ||
        r.kind === 'dormitorio' ||
        r.kind === 'dormitorio_principal' ||
        r.kind === 'biblioteca' ||
        r.kind === 'sala_estudio' ||
        r.kind === 'sala_trabajo') &&
      getRoomWindowSpec(r, config).count <= 0
  );

  const items: ComplianceCheckItem[] = [
    {
      id: 'oguc_altura',
      norm: 'OGUC',
      article: 'Art. 4.1.1',
      title: 'Altura libre mínima habitable (≥ 2,30 m)',
      detail: `Tu diseño considera ${config.wallHeightM.toFixed(2)} m en el punto más bajo de obra terminada.`,
      passed: config.wallHeightM >= 2.3,
      fixHint: 'Subir altura libre interior a 2,45 m para cumplir OGUC.',
    },
    {
      id: 'oguc_luz',
      norm: 'OGUC',
      article: 'Art. 4.1.2',
      title: 'Iluminación, ventilación natural y 1,5 m libres',
      detail:
        habitableWithoutWindow.length === 0
          ? 'Todo dormitorio y estar-comedor cuenta con vano directo al exterior y retiro libre ≥ 1,5 m.'
          : `Falta al menos 1 ventana en: ${habitableWithoutWindow.map((r) => r.name).join(', ')}.`,
      passed: habitableWithoutWindow.length === 0,
      fixHint: 'Agregar al menos 1 ventana en cada dormitorio y estar-comedor.',
    },
    {
      id: 'rt_2025',
      norm: 'RT 2025',
      article: 'Zona ' + thermalSpec.zone,
      title: `Reglamentación Térmica 2025 (${thermalSpec.cities.split(',')[0]})`,
      detail: (() => {
        const energySpec =
          ENERGY_EFFICIENCY_OPTIONS[config.energyEfficiency ?? 'estandar'];
        const effWallU = Number((thermalSpec.maxWallU * energySpec.uFactor).toFixed(2));
        const effRoofU = Number((thermalSpec.maxRoofU * energySpec.uFactor).toFixed(2));
        return `Eficiencia ${energySpec.name}: U muro ${effWallU} (máx. ${thermalSpec.maxWallU}) W/m²K · U techo ${effRoofU} (máx. ${thermalSpec.maxRoofU}) · ${energySpec.glazingType}.`;
      })(),
      passed: !(config.thermalZone >= 5 && config.system === 'madera' && config.wallHeightM > 2.8),
      fixHint: 'En Zonas 5–9 se refuerza envolvente térmica a doble cámara o panel SIP.',
    },
    {
      id: 'dfl2',
      norm: 'DFL-2',
      article: 'Máx. 140 m²',
      title: 'Estándar vivienda económica DFL-2',
      detail: `Superficie interior útil de ${interiorArea.toFixed(1)} m² (${interiorArea <= 140 ? 'acoge beneficios tributarios DFL-2' : 'supera límite de 140 m²'}).`,
      passed: interiorArea <= 140,
      fixHint: 'Reducir ancho/largo para mantener la vivienda bajo 140 m² útiles.',
    },
    {
      id: 'pilotes_spacing',
      norm: 'Estructura',
      article: 'Pilotes 6×6"',
      title:
        config.foundation === 'pilotes'
          ? 'Distancia máxima entre pilotes (≤ 1,60 m)'
          : 'Fundación continua en radier H25',
      detail:
        config.foundation === 'pilotes'
          ? `Ejes proyectados cada ${config.piloteSpacingM.toFixed(2)} m sobre ${POYO_OPTIONS[
              config.poyoType ?? 'hormigon_prefabricado'
            ].name.toLowerCase()} (+0,70 m · terreno ${TERRAIN_SLOPE_OPTIONS[
              config.terrainSlope ?? 'plano'
            ].name.toLowerCase()}, suelo ${SOIL_TYPE_OPTIONS[
              config.soilType ?? 'arcilloso'
            ].name.toLowerCase()}).`
          : `Radier armado de hormigón con barrera de humedad y sobrecimiento (${TERRAIN_SLOPE_OPTIONS[
              config.terrainSlope ?? 'plano'
            ].name.toLowerCase()}, suelo ${SOIL_TYPE_OPTIONS[
              config.soilType ?? 'arcilloso'
            ].name.toLowerCase()}).`,
      passed: config.foundation === 'radier' || config.piloteSpacingM <= 1.6,
      fixHint: 'Ajustar distanciamiento de pilotes a 1,50 m máximo.',
    },
    {
      id: 'roof_slope',
      norm: 'Estructura',
      article: 'Módulo 1,20 / Pendiente',
      title: `Pendiente mínima normativa (≥ ${getMinRequiredRoofSlopePct(config)}%) y aleros`,
      detail: `Cubierta a ${ROOF_WATER_OPTIONS[config.roofType].name} en ${
        ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'].name
      } con ${config.roofSlopePct}% de pendiente (mín. ${getMinRequiredRoofSlopePct(
        config
      )}% según material y zona) y aleros protectores de 0,55 m.`,
      passed:
        config.roofSlopePct >= getMinRequiredRoofSlopePct(config) &&
        config.roofSlopePct <=
          ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'].maxSlopePct,
      fixHint: `Ajustar pendiente de techumbre al menos al ${getMinRequiredRoofSlopePct(
        config
      )}% para cumplir norma de cubierta.`,
    },
  ];

  const passedCount = items.filter((i) => i.passed).length;
  // Scale to 24 checkpoints like the Chilean architectural pre-check benchmark
  const score = Math.round((passedCount / items.length) * 24);

  return {
    score,
    total: 24,
    passedAll: passedCount === items.length,
    items,
  };
}

export function calculateMaterialsAndQuote(
  config: HouseConfig,
  rooms: RoomSpec[]
): QuoteCalculation {
  const systemSpec = SYSTEM_DETAILS[config.system];
  const finishSpec =
    CLADDING_FINISHES.find((c) => c.id === config.claddingId) ?? CLADDING_FINISHES[0];
  const thermalSpec =
    THERMAL_ZONES.find((z) => z.zone === config.thermalZone) ?? THERMAL_ZONES[2];

  const isSemiCovered = (kind: RoomKind) =>
    kind === 'terraza' || kind === 'quincho' || kind === 'estacionamiento_techado';

  const interiorRooms = rooms.filter((r) => !isSemiCovered(r.kind));
  const terraceRooms = rooms.filter((r) => isSemiCovered(r.kind));
  const customInteriorRooms = interiorRooms.filter((r) => r.isCustom);
  const carportRooms = rooms.filter((r) => r.kind === 'estacionamiento_techado');

  const interiorAreaM2 = Number(
    interiorRooms.reduce((acc, r) => acc + r.areaM2, 0).toFixed(1)
  );
  const customInteriorAreaM2 = Number(
    customInteriorRooms.reduce((acc, r) => acc + r.areaM2, 0).toFixed(1)
  );
  const terraceAreaM2 = Number(
    terraceRooms.reduce((acc, r) => acc + r.areaM2, 0).toFixed(1)
  );
  const carportAreaM2 = Number(
    carportRooms.reduce((acc, r) => acc + r.areaM2, 0).toFixed(1)
  );
  const totalBuiltAreaM2 = Number((interiorAreaM2 + terraceAreaM2 * 0.5).toFixed(1));

  const roofWaterSpec = ROOF_WATER_OPTIONS[config.roofType];
  const roofMatSpec = ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'];
  const slopeAreaFactor = 1 / Math.cos(Math.atan(config.roofSlopePct / 100));

  const basePerimeterM = 2 * (config.widthM + config.lengthM);
  const customAnnexPerimeterM = customInteriorRooms.reduce(
    (acc, r) => acc + (r.width + r.length * 2),
    0
  );
  const wallSurfaceM2 = Number(
    (basePerimeterM * config.wallHeightM * config.floors + customAnnexPerimeterM * config.wallHeightM).toFixed(1)
  );
  const roofAreaM2 = Number(
    (
      ((config.widthM + 1.1) * (config.lengthM + 1.1) + customInteriorAreaM2 * 1.12) *
      slopeAreaFactor *
      roofWaterSpec.wasteFactor
    ).toFixed(1)
  );

  // Pilotes or Radier quantity (including custom interior annexes)
  const colsX = Math.ceil(config.widthM / Math.max(0.8, config.piloteSpacingM)) + 1;
  const colsY = Math.ceil(config.lengthM / Math.max(0.8, config.piloteSpacingM)) + 1;
  const customPilotes = customInteriorRooms.reduce(
    (acc, r) => acc + Math.max(4, Math.ceil((r.areaM2 / 2.25))),
    0
  );
  const piloteCount = colsX * colsY + customPilotes;

  const panelCount = Math.ceil(
    (wallSurfaceM2 * 1.35) / (systemSpec.moduleM * config.wallHeightM)
  );

  const placedWindows = getAllPlacedWindows(rooms, config);
  const windowAreaM2 = Number(
    placedWindows.reduce((acc, w) => acc + w.widthM * w.heightM, 0).toFixed(1)
  );
  const totalWindowUnits = placedWindows.length;
  const doorCount = Math.max(
    3,
    config.bedrooms +
      config.bathrooms +
      1 +
      customInteriorRooms.length
  );

  const poyoSpec = POYO_OPTIONS[config.poyoType ?? 'hormigon_prefabricado'];
  const slopeSpec = TERRAIN_SLOPE_OPTIONS[config.terrainSlope ?? 'plano'];
  const soilSpec = SOIL_TYPE_OPTIONS[config.soilType ?? 'arcilloso'];
  const rainSpec = RAINFALL_OPTIONS[config.rainfall ?? 'media'];
  const windSpec = WIND_EXPOSURE_OPTIONS[config.windExposure ?? 'interior'];
  const energySpec = ENERGY_EFFICIENCY_OPTIONS[config.energyEfficiency ?? 'estandar'];

  const effectiveWallU = Number((thermalSpec.maxWallU * energySpec.uFactor).toFixed(2));
  const effectiveRoofU = Number((thermalSpec.maxRoofU * energySpec.uFactor).toFixed(2));

  const complexityFactor = Number((slopeSpec.multiplier * soilSpec.multiplier).toFixed(2));
  const complexityLabel =
    complexityFactor <= 1.12
      ? 'Estándar'
      : complexityFactor <= 1.32
      ? 'Media'
      : complexityFactor <= 1.5
      ? 'Alta'
      : 'Muy alta';

  const baseFoundationUnitPrice =
    config.foundation === 'pilotes' ? poyoSpec.unitPriceClp : 54000;
  const adjustedFoundationUnitPrice = Math.round(baseFoundationUnitPrice * complexityFactor);
  const foundationQty =
    config.foundation === 'pilotes'
      ? piloteCount
      : Math.ceil(config.widthM * config.lengthM + customInteriorAreaM2);

  const wallQty = config.system === 'sip' ? panelCount : Math.ceil(wallSurfaceM2 * 1.4);
  const baseWallUnitPrice =
    config.system === 'sip' ? 98500 : config.system === 'metalcon' ? 58000 : 48500;
  const adjustedWallUnitPrice = Math.round(baseWallUnitPrice * windSpec.multiplier);

  const roofInsulationUnitPrice = Math.round(
    52500 * thermalSpec.costMultiplier * energySpec.insulationCostMultiplier +
      roofMatSpec.pricePerM2Clp
  );
  const interiorInsulationUnitPrice = Math.round(
    145000 *
      thermalSpec.costMultiplier *
      (1 + (energySpec.insulationCostMultiplier - 1) * 0.45)
  );
  const claddingUnitPrice = Math.round(finishSpec.pricePerM2Clp * rainSpec.multiplier);
  const climateEnvelopeQty = Math.ceil(wallSurfaceM2 + roofAreaM2);
  const climateEnvelopeUnitPrice = Math.round(
    8500 * rainSpec.multiplier * windSpec.multiplier
  );

  const materials: MaterialLineItem[] = [
    {
      id: 'fundaciones',
      partida: '01 · Fundaciones',
      material:
        config.foundation === 'pilotes'
          ? `${poyoSpec.materialDetail} (+0,70 m, máx. ${config.piloteSpacingM.toFixed(
              2
            )} m) · Terreno ${slopeSpec.name.toLowerCase()} / suelo ${soilSpec.name.toLowerCase()} (${
              soilSpec.extraNote
            }) · Complejidad ${complexityLabel} (×${complexityFactor.toFixed(2)})`
          : `Radier hormigón H25 e=10 cm + malla acma + polietileno · Terreno ${slopeSpec.name.toLowerCase()} / suelo ${soilSpec.name.toLowerCase()} (${
              soilSpec.extraNote
            }) · Complejidad ${complexityLabel} (×${complexityFactor.toFixed(2)})`,
      unit: config.foundation === 'pilotes' ? 'unid.' : 'm²',
      quantity: foundationQty,
      unitPriceClp: adjustedFoundationUnitPrice,
      subtotalClp: foundationQty * adjustedFoundationUnitPrice,
    },
    {
      id: 'estructura_muros',
      partida: '02 · Estructura Muros',
      material: `${
        config.system === 'sip'
          ? 'Panel SIP estructural 114/164 mm modulación 1,22 m + soleras'
          : config.system === 'metalcon'
          ? 'Perfilería Metalcon C90/C150 + placas OSB 11,1 mm'
          : 'Tabiquería IPV 2×4" + placas OSB estructural 11,1 mm + diagonales'
      } + ${windSpec.anchorageMaterial} (Viento ${windSpec.name})`,
      unit: config.system === 'sip' ? 'paneles' : 'm² muro',
      quantity: wallQty,
      unitPriceClp: adjustedWallUnitPrice,
      subtotalClp: wallQty * adjustedWallUnitPrice,
    },
    {
      id: 'techumbre_aislacion',
      partida: '03 · Cubierta, Aislantes y RT 2025',
      material: `Techo ${roofWaterSpec.name} (${config.roofSlopePct}%) · ${
        config.roofStructure === 'vigas_vista' ? 'Vigas a la vista' : 'Cerchas industrializadas'
      } + ${roofMatSpec.spec} + ${energySpec.insulationMaterial} (${
        thermalSpec.recommendedInsulation
      } · U techo ${effectiveRoofU} / muro ${effectiveWallU} W/m²K)`,
      unit: 'm²',
      quantity: Math.ceil(roofAreaM2),
      unitPriceClp: roofInsulationUnitPrice,
      subtotalClp: Math.ceil(roofAreaM2) * roofInsulationUnitPrice,
    },
    {
      id: 'revestimiento',
      partida: '04 · Revestimiento Exterior',
      material: `${finishSpec.name} + ${rainSpec.waterproofingMaterial} (Pluviosidad ${rainSpec.name})`,
      unit: 'm²',
      quantity: Math.ceil(wallSurfaceM2),
      unitPriceClp: claddingUnitPrice,
      subtotalClp: Math.ceil(wallSurfaceM2) * claddingUnitPrice,
    },
    {
      id: 'ventanas_puertas',
      partida: '05 · Ventanas y Puertas',
      material: `${energySpec.glazingType} (${totalWindowUnits} vent., ${windowAreaM2.toFixed(1)} m²) + ${doorCount} puertas`,
      unit: 'global',
      quantity: 1,
      unitPriceClp: Math.round(windowAreaM2 * energySpec.windowPricePerM2Clp + doorCount * 165000),
      subtotalClp: Math.round(windowAreaM2 * energySpec.windowPricePerM2Clp + doorCount * 165000),
    },
    {
      id: 'terminaciones_interior',
      partida: '06 · Piso, Cielo e Instalaciones',
      material: `Volcanita RH/RF, piso vinílico SPC / madera, aislación piso (${energySpec.name}) y red eléctrica/sanitaria`,
      unit: 'm²',
      quantity: Math.ceil(interiorAreaM2),
      unitPriceClp: interiorInsulationUnitPrice,
      subtotalClp: Math.ceil(interiorAreaM2) * interiorInsulationUnitPrice,
    },
    {
      id: 'clima_impermeabilizacion_anclajes',
      partida: '07 · Impermeabilización y Anclajes',
      material: `Pluviosidad ${rainSpec.name}: ${rainSpec.waterproofingMaterial} · Exposición ${windSpec.name}: ${windSpec.anchorageMaterial}`,
      unit: 'm² env.',
      quantity: climateEnvelopeQty,
      unitPriceClp: climateEnvelopeUnitPrice,
      subtotalClp: climateEnvelopeQty * climateEnvelopeUnitPrice,
    },
  ];

  const nonCarportCoveredM2 = Math.max(0, terraceAreaM2 - carportAreaM2);
  if (nonCarportCoveredM2 > 0) {
    materials.push({
      id: 'terraza',
      partida: '08 · Terrazas / Quinchos Techados',
      material: 'Deck pino impregnado 2×5" + pilares y cubierta alero exterior',
      unit: 'm²',
      quantity: Math.ceil(nonCarportCoveredM2),
      unitPriceClp: 135000,
      subtotalClp: Math.ceil(nonCarportCoveredM2) * 135000,
    });
  }
  if (carportAreaM2 > 0) {
    materials.push({
      id: 'estacionamiento_techado',
      partida: '09 · Estacionamiento Techado',
      material: 'Pilares laminados + vigas maestras + cubierta y radier vehicular H25',
      unit: 'm²',
      quantity: Math.ceil(carportAreaM2),
      unitPriceClp: 145000,
      subtotalClp: Math.ceil(carportAreaM2) * 145000,
    });
  }

  const materialsSum = materials.reduce((acc, m) => acc + m.subtotalClp, 0);
  // Kit prefabricado base (~58% del total llave en mano) vs armado e ingeniería
  const kitPrefabClp = Math.round(materialsSum * 0.72);
  const assemblyClp = Math.round(materialsSum * 0.28 + interiorAreaM2 * 28000);
  const totalNetClp = kitPrefabClp + assemblyClp;
  const ivaClp = Math.round(totalNetClp * 0.19);
  const totalWithIvaClp = totalNetClp + ivaClp;
  const estimatedUf = Number((totalWithIvaClp / UF_VALUE_CLP).toFixed(1));

  const doorsSummary = [
    {
      code: 'P-01',
      dimension: '0,90 × 2,10 m',
      qty: 1,
      spec: 'Acceso principal reforzada con cerradura multipunto',
    },
    {
      code: 'P-02',
      dimension: '0,80 × 2,10 m',
      qty: config.bedrooms + (config.hasLogia ? 1 : 0),
      spec: 'Puerta interior terciado enchapado con marco pino finger',
    },
    {
      code: 'P-03',
      dimension: '0,70 × 2,10 m',
      qty: config.bathrooms,
      spec: 'Puerta baño con celosía inferior de ventilación',
    },
  ];

  const groupedWindows = new Map<
    string,
    { dimension: string; qty: number; roomsSet: Set<string> }
  >();
  placedWindows.forEach((w) => {
    const dim = `${w.widthM.toFixed(2).replace('.', ',')} × ${w.heightM
      .toFixed(2)
      .replace('.', ',')} m`;
    const existing = groupedWindows.get(dim);
    if (existing) {
      existing.qty += 1;
      existing.roomsSet.add(w.roomName);
    } else {
      groupedWindows.set(dim, {
        dimension: dim,
        qty: 1,
        roomsSet: new Set([w.roomName]),
      });
    }
  });

  const windowsSummary = Array.from(groupedWindows.values()).map((entry, idx) => ({
    code: `V-${String(idx + 1).padStart(2, '0')}`,
    dimension: entry.dimension,
    qty: entry.qty,
    spec: `${energySpec.glazingType} · ${Array.from(entry.roomsSet).join(', ')}`,
    roomNames: Array.from(entry.roomsSet).join(', '),
  }));

  return {
    interiorAreaM2,
    terraceAreaM2,
    totalBuiltAreaM2,
    kitPrefabClp,
    assemblyClp,
    totalNetClp,
    ivaClp,
    totalWithIvaClp,
    estimatedUf,
    foundationComplexity: {
      label: complexityLabel,
      factor: complexityFactor,
      slopeName: slopeSpec.name,
      soilName: soilSpec.name,
    },
    climateSpecs: {
      rainfallName: rainSpec.name,
      windName: windSpec.name,
      waterproofingSpec: rainSpec.waterproofingMaterial,
      anchorageSpec: windSpec.anchorageMaterial,
    },
    thermalPerformance: {
      levelName: energySpec.name,
      insulationSpec: energySpec.insulationMaterial,
      glazingSpec: energySpec.glazingType,
      effectiveWallU,
      effectiveRoofU,
      estimatedSavingPct: energySpec.savingPct,
    },
    materials,
    doorsSummary,
    windowsSummary,
  };
}
