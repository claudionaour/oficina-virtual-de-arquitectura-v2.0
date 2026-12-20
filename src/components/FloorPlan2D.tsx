import React, { useState } from 'react';
import { Printer, Share2, Check } from 'lucide-react';
import { SYSTEM_DETAILS, THERMAL_ZONES } from '../data/catalog';
import { getAllPlacedWindows, getRoomWindowSpec } from '../utils/architectureEngine';
import {
  computeSurfaceSummary,
  createDefaultSiteContext,
  createDefaultTitleBlock,
  SHEET_FORMATS,
} from '../utils/planimetryUtils';
import { ArchitecturalTitleBlock } from './ArchitecturalTitleBlock';
import type {
  HouseConfig,
  QuoteCalculation,
  RoomSpec,
  RoomWindowSpec,
  SiteContextData,
  TitleBlockData,
} from '../types/architecture';

interface FloorPlan2DProps {
  config: HouseConfig;
  rooms: RoomSpec[];
  quote: QuoteCalculation;
  complianceScore: number;
  titleBlock?: TitleBlockData;
  siteContext?: SiteContextData;
  onAdjustDimensions?: (widthM: number, lengthM: number) => void;
  onUpdateRoomWindow?: (roomId: string, next: RoomWindowSpec) => void;
  onUpdateCustomSpaceSize?: (spaceId: string, widthM: number, lengthM: number) => void;
}

export const FloorPlan2D: React.FC<FloorPlan2DProps> = ({
  config,
  rooms,
  quote,
  complianceScore,
  titleBlock,
  siteContext,
  onAdjustDimensions,
  onUpdateRoomWindow,
  onUpdateCustomSpaceSize,
}) => {
  const [selectedFloor, setSelectedFloor] = useState<1 | 2>(1);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const resolvedTitleBlock =
    titleBlock ?? createDefaultTitleBlock(config.customName);
  const resolvedSite = siteContext ?? createDefaultSiteContext();
  const surfaceSummary = computeSurfaceSummary(config, rooms, quote, resolvedSite);
  const formatSpec = SHEET_FORMATS[resolvedTitleBlock.sheetFormat];

  const visibleRooms = rooms.filter((r) => r.floor === selectedFloor);
  const floorWindows = getAllPlacedWindows(rooms, config).filter(
    (w) => w.floor === selectedFloor
  );

  const minX = Math.min(0, ...visibleRooms.map((r) => r.x));
  const minY = Math.min(0, ...visibleRooms.map((r) => r.y));
  const maxX = Math.max(config.widthM, ...visibleRooms.map((r) => r.x + r.width));
  const maxY = Math.max(config.lengthM, ...visibleRooms.map((r) => r.y + r.length));
  const spanX = Math.max(config.widthM, maxX - minX);
  const spanY = Math.max(config.lengthM, maxY - minY);

  // SVG viewport math (scale 40 px per meter)
  const scale = 40;
  const padLeft = 72;
  const padTop = 68;
  const padRight = 72;
  const padBottom = 68;
  const originX = padLeft - minX * scale;
  const originY = padTop - minY * scale;
  const svgW = Math.max(560, Math.round(spanX * scale + padLeft + padRight));
  const svgH = Math.max(400, Math.round(spanY * scale + padTop + padBottom));

  const systemColor =
    config.system === 'sip'
      ? '#38BDF8'
      : config.system === 'metalcon'
      ? '#94A3B8'
      : '#E2A86B';

  const handleCopyLink = () => {
    const encoded = btoa(
      unescape(
        encodeURIComponent(
          JSON.stringify({
            m: config.modelId,
            w: config.widthM,
            l: config.lengthM,
            s: config.system,
            f: config.floors,
            b: config.bedrooms,
            ba: config.bathrooms,
            c: config.claddingId,
            z: config.thermalZone,
          })
        )
      )
    );
    const shareUrl = `${window.location.origin}/?plan=${encoded}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2400);
  };

  const selectedRoom = visibleRooms.find((r) => r.id === selectedRoomId) ?? null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#131C2E] border border-slate-700 rounded-xl px-4 py-3 no-print">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-slate-300 uppercase tracking-wider">
            Lámina A-01 Planta
          </span>
          {config.floors === 2 && (
            <div className="flex items-center gap-1 bg-[#0D1524] border border-slate-700 p-1 rounded-lg ml-2">
              <button
                type="button"
                onClick={() => setSelectedFloor(1)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  selectedFloor === 1 ? 'bg-slate-100 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                Piso 1
              </button>
              <button
                type="button"
                onClick={() => setSelectedFloor(2)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  selectedFloor === 2 ? 'bg-slate-100 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                Piso 2
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Link copiado' : 'Copiar link del diseño'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Descargar Planos PDF (A3)
          </button>
        </div>
      </div>

      {/* Architectural Sheet A3 Canvas */}
      <div className="print-sheet bg-[#131C2E] border border-slate-700 rounded-xl p-4 lg:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-700">
          <div>
            <h3 className="font-display font-semibold text-base text-white">
              {resolvedTitleBlock.projectName || config.customName} — Planta de Arquitectura{' '}
              {selectedFloor === 2 ? '(Segundo Nivel)' : '(Primer Nivel)'}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Corte horizontal a +1,20 m sobre N.P.T. · Sistema {SYSTEM_DETAILS[config.system].name} (Módulo{' '}
              {SYSTEM_DETAILS[config.system].moduleM.toFixed(2)} m) · Cumplimiento OGUC/RT2025 {complianceScore}/24
            </p>
          </div>
          <div className="text-right font-mono text-xs tabular-nums text-slate-300">
            <div>
              Útil: {surfaceSummary.interiorUsefulM2.toFixed(1)} m² · Ocupación suelo:{' '}
              {surfaceSummary.occupancyPct.toFixed(1)}%
            </div>
            <div>
              Escala {resolvedTitleBlock.scaleLabel} · {formatSpec.dimensionsLabel} · Cotas en metros
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto max-h-[460px] mx-auto select-none"
            role="img"
            aria-label="Plano de planta acotado de la vivienda"
          >
            {/* Background & 1.20m Structural Axes with Architectural Bubbles */}
            <rect x={0} y={0} width={svgW} height={svgH} fill="var(--cad-bg)" />
            {/* Projected Roof Overhang (Alero 0,55 m) */}
            <rect
              x={originX - 0.55 * scale}
              y={originY - 0.55 * scale}
              width={(config.widthM + 1.1) * scale}
              height={(config.lengthM + 1.1) * scale}
              fill="none"
              stroke="var(--cad-muted)"
              strokeWidth={1}
              strokeDasharray="5 4"
            />

            {Array.from({ length: Math.ceil(spanX / 1.2) + 1 }).map((_, idx) => {
              const gx = padLeft + idx * 1.2 * scale;
              return (
                <g key={`gx-${idx}`}>
                  <line
                    x1={gx}
                    y1={padTop - 16}
                    x2={gx}
                    y2={padTop + spanY * scale + 18}
                    stroke="var(--cad-grid)"
                    strokeDasharray="6 3 1.5 3"
                    strokeWidth={0.9}
                  />
                  <circle
                    cx={gx}
                    cy={padTop - 24}
                    r={8}
                    fill="var(--cad-surface)"
                    stroke="var(--cad-muted)"
                    strokeWidth={1}
                  />
                  <text
                    x={gx}
                    y={padTop - 21}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={600}
                    fill="var(--cad-ink)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {String.fromCharCode(65 + idx)}
                  </text>
                </g>
              );
            })}
            {Array.from({ length: Math.ceil(spanY / 1.2) + 1 }).map((_, idx) => {
              const gy = padTop + idx * 1.2 * scale;
              return (
                <g key={`gy-${idx}`}>
                  <line
                    x1={padLeft - 16}
                    y1={gy}
                    x2={padLeft + spanX * scale + 18}
                    y2={gy}
                    stroke="var(--cad-grid)"
                    strokeDasharray="6 3 1.5 3"
                    strokeWidth={0.9}
                  />
                  <circle
                    cx={padLeft - 24}
                    cy={gy}
                    r={8}
                    fill="var(--cad-surface)"
                    stroke="var(--cad-muted)"
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 24}
                    y={gy + 3}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={600}
                    fill="var(--cad-ink)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Rooms */}
            {visibleRooms.map((room) => {
              const rx = originX + room.x * scale;
              const ry = originY + room.y * scale;
              const rw = room.width * scale;
              const rl = room.length * scale;
              const isSelected = selectedRoomId === room.id;
              const isSemiCovered =
                room.kind === 'terraza' ||
                room.kind === 'quincho' ||
                room.kind === 'estacionamiento_techado';

              const fillColor = isSemiCovered
                ? 'var(--cad-room-ext)'
                : room.kind === 'bano' || room.kind === 'logia' || room.kind === 'sala_lavados'
                ? 'var(--cad-room-wet)'
                : isSelected
                ? 'var(--cad-room-wet)'
                : 'var(--cad-surface)';

              return (
                <g
                  key={room.id}
                  onClick={() => setSelectedRoomId(isSelected ? null : room.id)}
                  className="cursor-pointer"
                >
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rl}
                    fill={fillColor}
                    stroke={
                      isSelected
                        ? 'var(--cad-accent)'
                        : room.kind === 'bano' || room.kind === 'logia' || room.kind === 'sala_lavados'
                        ? 'var(--cad-muted)'
                        : systemColor
                    }
                    strokeWidth={
                      room.kind === 'terraza' || room.kind === 'estacionamiento_techado'
                        ? 1.8
                        : room.kind === 'bano' || room.kind === 'logia' || room.kind === 'circulacion'
                        ? 2.4
                        : 4.0
                    }
                    strokeDasharray={
                      room.kind === 'terraza' || room.kind === 'estacionamiento_techado'
                        ? '6 4'
                        : undefined
                    }
                  />

                  {/* Schematic Architectural Furniture */}
                  {room.kind === 'living_cocina' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="none">
                      <rect x={rx + 8} y={ry + 8} width={Math.min(rw - 16, 110)} height={22} fill="var(--cad-bg)" />
                      <circle cx={rx + 24} cy={ry + 19} r={4} />
                      <circle cx={rx + 36} cy={ry + 19} r={4} />
                      <rect x={rx + 14} y={ry + rl - 46} width={Math.min(rw * 0.52, 74)} height={28} rx={3} fill="var(--cad-bg)" />
                    </g>
                  )}

                  {room.kind === 'cocina' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect x={rx + 6} y={ry + 6} width={Math.max(24, rw - 12)} height={20} />
                      <circle cx={rx + 18} cy={ry + 16} r={3.5} />
                      <circle cx={rx + 29} cy={ry + 16} r={3.5} />
                    </g>
                  )}

                  {room.kind === 'comedor' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect
                        x={rx + rw / 2 - Math.min(28, rw * 0.3)}
                        y={ry + rl / 2 - Math.min(18, rl * 0.25)}
                        width={Math.min(56, rw * 0.6)}
                        height={Math.min(36, rl * 0.5)}
                        rx={3}
                      />
                    </g>
                  )}

                  {room.kind === 'living' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect x={rx + 10} y={ry + 10} width={Math.min(rw - 20, 68)} height={22} rx={3} />
                      <rect x={rx + 18} y={ry + 38} width={Math.min(rw - 36, 40)} height={14} rx={2} />
                    </g>
                  )}

                  {(room.kind === 'dormitorio_principal' || room.kind === 'dormitorio') && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect
                        x={rx + rw / 2 - 22}
                        y={ry + 10}
                        width={44}
                        height={Math.min(54, rl * 0.45)}
                        rx={2}
                      />
                      <rect x={rx + rw / 2 - 18} y={ry + 13} width={16} height={9} rx={1} />
                      <rect x={rx + rw / 2 + 2} y={ry + 13} width={16} height={9} rx={1} />
                    </g>
                  )}

                  {room.kind === 'bano' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect x={rx + 8} y={ry + 8} width={28} height={18} rx={2} />
                      <ellipse cx={rx + rw - 18} cy={ry + 18} rx={7} ry={9} />
                    </g>
                  )}

                  {(room.kind === 'logia' || room.kind === 'sala_lavados') && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect x={rx + 8} y={ry + 8} width={20} height={20} rx={2} />
                      <circle cx={rx + 18} cy={ry + 18} r={6} />
                      <rect x={rx + 32} y={ry + 8} width={20} height={20} rx={2} />
                    </g>
                  )}

                  {(room.kind === 'biblioteca' ||
                    room.kind === 'sala_estudio' ||
                    room.kind === 'sala_trabajo') && (
                    <g stroke="var(--cad-muted)" strokeWidth={1} fill="var(--cad-bg)">
                      <rect x={rx + 8} y={ry + 6} width={Math.max(24, rw - 16)} height={10} />
                      <rect x={rx + rw / 2 - 20} y={ry + rl - 30} width={40} height={18} rx={2} />
                    </g>
                  )}

                  {room.kind === 'estacionamiento_techado' && (
                    <g stroke="var(--cad-muted)" strokeWidth={1.1} fill="none">
                      <rect
                        x={rx + Math.max(10, rw * 0.16)}
                        y={ry + Math.max(12, rl * 0.14)}
                        width={Math.max(24, rw * 0.68)}
                        height={Math.max(40, rl * 0.72)}
                        rx={8}
                        strokeDasharray="4 3"
                      />
                      <circle cx={rx + 6} cy={ry + 6} r={3} fill="var(--cad-ink)" />
                      <circle cx={rx + rw - 6} cy={ry + 6} r={3} fill="var(--cad-ink)" />
                      <circle cx={rx + 6} cy={ry + rl - 6} r={3} fill="var(--cad-ink)" />
                      <circle cx={rx + rw - 6} cy={ry + rl - 6} r={3} fill="var(--cad-ink)" />
                    </g>
                  )}

                  {/* Room Label & Area */}
                  <text
                    x={rx + rw / 2}
                    y={ry + rl / 2 - 4}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="var(--cad-ink)"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {room.name}
                  </text>
                  <text
                    x={rx + rw / 2}
                    y={ry + rl / 2 + 10}
                    textAnchor="middle"
                    fontSize={9}
                    fill="var(--cad-muted)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {room.areaM2.toFixed(1)} m² ({room.width.toFixed(1)}×{room.length.toFixed(1)})
                  </text>
                </g>
              );
            })}

            {/* Vertical Circulation (Staircase for 2-Floor Houses) */}
            {config.floors === 2 && (
              <g
                transform={`translate(${originX + Math.max(8, config.widthM * scale * 0.32)}, ${
                  originY + 10
                })`}
              >
                <rect
                  x={0}
                  y={0}
                  width={68}
                  height={28}
                  fill="var(--cad-bg)"
                  stroke="var(--cad-ink)"
                  strokeWidth={1.2}
                />
                {Array.from({ length: 10 }).map((_, stepIdx) => (
                  <line
                    key={stepIdx}
                    x1={(stepIdx + 1) * 6.2}
                    y1={0}
                    x2={(stepIdx + 1) * 6.2}
                    y2={28}
                    stroke="var(--cad-muted)"
                    strokeWidth={0.8}
                  />
                ))}
                <line x1={8} y1={14} x2={58} y2={14} stroke="var(--cad-accent)" strokeWidth={1.3} />
                <polygon points="58,14 52,11 52,17" fill="var(--cad-accent)" />
                <text
                  x={34}
                  y={38}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight={600}
                  fill="var(--cad-accent)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {selectedFloor === 1 ? 'SUBE PISO 2 (14p)' : 'BAJA PISO 1'}
                </text>
              </g>
            )}

            {/* Exterior Structural Perimeter Envelope Highlight (Muro Portante) */}
            <rect
              x={originX}
              y={originY}
              width={config.widthM * scale}
              height={config.lengthM * scale}
              fill="none"
              stroke={systemColor}
              strokeWidth={5.2}
              pointerEvents="none"
            />

            {/* Door Swing & Dynamic Per-Room Window Glazing Symbols */}
            {selectedFloor === 1 && (
              <g transform={`translate(${originX + 22}, ${originY + config.lengthM * scale})`}>
                <line x1={0} y1={0} x2={34} y2={0} stroke="var(--cad-bg)" strokeWidth={6} />
                <line x1={0} y1={0} x2={0} y2={-32} stroke="var(--cad-accent)" strokeWidth={2} />
                <path
                  d="M 0 -32 A 32 32 0 0 1 32 0"
                  fill="none"
                  stroke="var(--cad-accent)"
                  strokeWidth={1}
                  strokeDasharray="3 2"
                />
              </g>
            )}

            {floorWindows.map((win) => {
              const wx = originX + win.cx * scale;
              const wy = originY + win.cy * scale;
              const lenPx = win.widthM * scale;
              const isHoriz = win.wall === 'norte' || win.wall === 'sur';
              const isSelectedWin = selectedRoomId === win.roomId;
              const strokeCol = isSelectedWin ? '#FDE047' : 'var(--cad-accent)';
              const labelOffset =
                win.wall === 'norte'
                  ? { dx: 0, dy: -8, anchor: 'middle' as const }
                  : win.wall === 'sur'
                  ? { dx: 0, dy: 14, anchor: 'middle' as const }
                  : win.wall === 'oeste'
                  ? { dx: -8, dy: 3, anchor: 'end' as const }
                  : { dx: 8, dy: 3, anchor: 'start' as const };

              return (
                <g key={win.id}>
                  {isHoriz ? (
                    <>
                      <line
                        x1={wx - lenPx / 2}
                        y1={wy}
                        x2={wx + lenPx / 2}
                        y2={wy}
                        stroke="var(--cad-bg)"
                        strokeWidth={6}
                      />
                      <line
                        x1={wx - lenPx / 2}
                        y1={wy - 1.5}
                        x2={wx + lenPx / 2}
                        y2={wy - 1.5}
                        stroke={strokeCol}
                        strokeWidth={2}
                      />
                      <line
                        x1={wx - lenPx / 2}
                        y1={wy + 1.5}
                        x2={wx + lenPx / 2}
                        y2={wy + 1.5}
                        stroke={strokeCol}
                        strokeWidth={2}
                      />
                    </>
                  ) : (
                    <>
                      <line
                        x1={wx}
                        y1={wy - lenPx / 2}
                        x2={wx}
                        y2={wy + lenPx / 2}
                        stroke="var(--cad-bg)"
                        strokeWidth={6}
                      />
                      <line
                        x1={wx - 1.5}
                        y1={wy - lenPx / 2}
                        x2={wx - 1.5}
                        y2={wy + lenPx / 2}
                        stroke={strokeCol}
                        strokeWidth={2}
                      />
                      <line
                        x1={wx + 1.5}
                        y1={wy - lenPx / 2}
                        x2={wx + 1.5}
                        y2={wy + lenPx / 2}
                        stroke={strokeCol}
                        strokeWidth={2}
                      />
                    </>
                  )}
                  <text
                    x={wx + labelOffset.dx}
                    y={wy + labelOffset.dy}
                    textAnchor={labelOffset.anchor}
                    fontSize={7.5}
                    fontWeight={600}
                    fill="var(--cad-accent)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {win.code}
                  </text>
                </g>
              );
            })}

            {/* Exterior Dimension Lines */}
            <g>
              <line
                x1={originX}
                y1={padTop - 36}
                x2={originX + config.widthM * scale}
                y2={padTop - 36}
                stroke="var(--cad-ink)"
                strokeWidth={1.2}
              />
              <line x1={originX} y1={padTop - 42} x2={originX} y2={padTop - 30} stroke="var(--cad-ink)" />
              <line
                x1={originX + config.widthM * scale}
                y1={padTop - 42}
                x2={originX + config.widthM * scale}
                y2={padTop - 30}
                stroke="var(--cad-ink)"
              />
              <rect
                x={originX + (config.widthM * scale) / 2 - 26}
                y={padTop - 45}
                width={52}
                height={16}
                fill="var(--cad-bg)"
              />
              <text
                x={originX + (config.widthM * scale) / 2}
                y={padTop - 33}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--cad-ink)"
                fontFamily="JetBrains Mono, monospace"
              >
                {config.widthM.toFixed(2)} m
              </text>
            </g>

            {/* Left Length Dimension */}
            <g>
              <line
                x1={padLeft - 42}
                y1={originY}
                x2={padLeft - 42}
                y2={originY + config.lengthM * scale}
                stroke="var(--cad-ink)"
                strokeWidth={1.2}
              />
              <line x1={padLeft - 48} y1={originY} x2={padLeft - 36} y2={originY} stroke="var(--cad-ink)" />
              <line
                x1={padLeft - 48}
                y1={originY + config.lengthM * scale}
                x2={padLeft - 36}
                y2={originY + config.lengthM * scale}
                stroke="var(--cad-ink)"
              />
              <text
                x={padLeft - 50}
                y={originY + (config.lengthM * scale) / 2}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--cad-ink)"
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90, ${padLeft - 50}, ${originY + (config.lengthM * scale) / 2})`}
              >
                {config.lengthM.toFixed(2)} m
              </text>
            </g>

            {/* North Compass (Synced with Site Orientation) */}
            <g transform={`translate(${svgW - 36}, 36)`}>
              <circle cx={0} cy={0} r={15} fill="var(--cad-surface)" stroke="var(--cad-muted)" strokeWidth={1} />
              <g transform={`rotate(${resolvedSite.northAngleDeg}, 0, 0)`}>
                <polygon points="0,-11 4,4 0,1 -4,4" fill="var(--cad-ink)" />
                <text
                  x={0}
                  y={12}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight={700}
                  fill="var(--cad-ink)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  N
                </text>
              </g>
              <text
                x={0}
                y={25}
                textAnchor="middle"
                fontSize={8}
                fill="var(--cad-muted)"
                fontFamily="JetBrains Mono, monospace"
              >
                {resolvedSite.northAngleDeg}°
              </text>
            </g>
          </svg>
        </div>

        {/* Simbología, Calidad de Línea y Terminaciones */}
        <div className="mt-3 pt-3 border-t border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-1.5 inline-block shrink-0"
              style={{ backgroundColor: systemColor }}
            />
            <span>Muro estructural / portante</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-6 h-0.5 bg-slate-400 inline-block shrink-0" />
            <span>Tabique divisor interior</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-6 border-t border-dashed border-slate-400 inline-block shrink-0" />
            <span>Proyección alero (0,55 m) / Ejes</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-full border border-slate-400 text-[9px] font-mono font-semibold text-white flex items-center justify-center shrink-0">
              A
            </span>
            <span>Eje de replanteo ({SYSTEM_DETAILS[config.system].moduleM.toFixed(2)} m)</span>
          </div>
        </div>

        {/* Interactive Room Inspector Bar */}
        {selectedRoom && (onAdjustDimensions || onUpdateRoomWindow || onUpdateCustomSpaceSize) && (
          <div className="mt-3 p-3.5 rounded-lg bg-sky-950/60 border border-sky-700 space-y-2.5 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-white">
                  Recinto seleccionado: {selectedRoom.name}
                </span>
                <span className="text-xs font-mono text-sky-300 ml-2 tabular-nums">
                  {selectedRoom.width.toFixed(2)} m × {selectedRoom.length.toFixed(2)} m ({selectedRoom.areaM2.toFixed(1)} m²)
                </span>
              </div>
              {selectedRoom.isCustom && onUpdateCustomSpaceSize ? (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5 text-slate-200">
                    <span>Ancho (m):</span>
                    <input
                      type="number"
                      min={1.2}
                      max={12}
                      step={0.1}
                      value={selectedRoom.width}
                      onChange={(e) =>
                        onUpdateCustomSpaceSize(
                          selectedRoom.id,
                          Number(e.target.value) || selectedRoom.width,
                          selectedRoom.length
                        )
                      }
                      className="w-16 px-2 py-1 rounded bg-[#0D1524] border border-sky-500 text-white font-mono text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200">
                    <span>Largo (m):</span>
                    <input
                      type="number"
                      min={1.2}
                      max={12}
                      step={0.1}
                      value={selectedRoom.length}
                      onChange={(e) =>
                        onUpdateCustomSpaceSize(
                          selectedRoom.id,
                          selectedRoom.width,
                          Number(e.target.value) || selectedRoom.length
                        )
                      }
                      className="w-16 px-2 py-1 rounded bg-[#0D1524] border border-sky-500 text-white font-mono text-xs"
                    />
                  </label>
                </div>
              ) : (
                onAdjustDimensions && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onAdjustDimensions(
                          Math.min(14.4, Number((config.widthM + 1.2).toFixed(2))),
                          config.lengthM
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0D1524] border border-sky-500 text-xs font-medium text-sky-100 hover:bg-sky-900 cursor-pointer"
                    >
                      +1 módulo ancho (1,20 m)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAdjustDimensions(
                          config.widthM,
                          Math.min(10.8, Number((config.lengthM + 1.2).toFixed(2)))
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0D1524] border border-sky-500 text-xs font-medium text-sky-100 hover:bg-sky-900 cursor-pointer"
                    >
                      +1 módulo largo (1,20 m)
                    </button>
                  </div>
                )
              )}
            </div>

            {onUpdateRoomWindow && selectedRoom.kind !== 'terraza' && (
              <div className="pt-2 border-t border-sky-800 flex flex-wrap items-center gap-4 text-xs">
                {(() => {
                  const wSpec = getRoomWindowSpec(selectedRoom, config);
                  return (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-200">Ventanas:</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRoomWindow(selectedRoom.id, {
                              ...wSpec,
                              count: Math.max(0, wSpec.count - 1),
                            })
                          }
                          className="w-6 h-6 rounded bg-[#0D1524] border border-sky-500 font-semibold text-white hover:bg-sky-900 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="font-mono font-semibold text-white w-4 text-center tabular-nums">
                          {wSpec.count}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRoomWindow(selectedRoom.id, {
                              ...wSpec,
                              count: Math.min(4, wSpec.count + 1),
                            })
                          }
                          className="w-6 h-6 rounded bg-[#0D1524] border border-sky-500 font-semibold text-white hover:bg-sky-900 cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      {wSpec.count > 0 && (
                        <>
                          <label className="flex items-center gap-1.5 text-slate-200">
                            <span>Ancho (m):</span>
                            <input
                              type="number"
                              min={0.5}
                              max={2.8}
                              step={0.1}
                              value={wSpec.widthM}
                              onChange={(e) =>
                                onUpdateRoomWindow(selectedRoom.id, {
                                  ...wSpec,
                                  widthM: Number(e.target.value) || 0.8,
                                })
                              }
                              className="w-16 px-2 py-1 rounded bg-[#0D1524] border border-sky-500 text-white font-mono text-xs"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-200">
                            <span>Alto (m):</span>
                            <input
                              type="number"
                              min={0.4}
                              max={2.2}
                              step={0.1}
                              value={wSpec.heightM}
                              onChange={(e) =>
                                onUpdateRoomWindow(selectedRoom.id, {
                                  ...wSpec,
                                  heightM: Number(e.target.value) || 1.0,
                                })
                              }
                              className="w-16 px-2 py-1 rounded bg-[#0D1524] border border-sky-500 text-white font-mono text-xs"
                            />
                          </label>
                        </>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Technical Schedules (Superficies, Puertas, Ventanas) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5 pt-4 border-t border-slate-700">
          <div>
            <h4 className="text-xs font-semibold text-white mb-2">
              Cuadro de Superficies y Ocupación
            </h4>
            <div className="space-y-1 text-xs font-mono tabular-nums">
              {rooms.map((r) => (
                <div key={r.id} className="flex justify-between text-slate-300">
                  <span className="truncate pr-2 font-sans">{r.name}</span>
                  <span className="text-white">{r.areaM2.toFixed(1)} m²</span>
                </div>
              ))}
              <div className="pt-1.5 mt-1.5 border-t border-slate-700 space-y-1">
                <div className="flex justify-between font-semibold text-white">
                  <span className="font-sans">Útil Interior</span>
                  <span>{surfaceSummary.interiorUsefulM2.toFixed(1)} m²</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="font-sans">Total Construida (OGUC)</span>
                  <span>{surfaceSummary.totalBuiltComputableM2.toFixed(1)} m²</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="font-sans">Terreno / Ocupación</span>
                  <span>
                    {surfaceSummary.lotAreaM2.toFixed(0)} m² ({surfaceSummary.occupancyPct.toFixed(1)}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-white mb-2">
              Cuadro de Puertas y Pavimentos
            </h4>
            <div className="space-y-1.5 text-xs">
              {quote.doorsSummary.map((d) => (
                <div key={d.code} className="flex justify-between gap-2 text-slate-300">
                  <span>
                    <strong className="font-mono text-white">{d.code}</strong> ({d.qty} u.)
                  </span>
                  <span className="font-mono tabular-nums text-slate-200">{d.dimension}</span>
                </div>
              ))}
              <div className="pt-2 mt-2 border-t border-slate-700 text-xs text-slate-300 space-y-0.5">
                <div>
                  <strong className="text-white">Zonas secas:</strong> Piso flotante 8 mm / madera
                </div>
                <div>
                  <strong className="text-white">Zonas húmedas:</strong> Porcelanato antideslizante + placa RH
                </div>
                <div>
                  <strong className="text-white">Cielos:</strong> Yeso-cartón 10 mm / {config.roofStructure === 'vigas_vista' ? 'vigas vista' : 'cerchas'}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-white mb-2">
              Cuadro de Ventanas ({quote.thermalPerformance.glazingSpec})
            </h4>
            <div className="space-y-1.5 text-xs">
              {quote.windowsSummary.length === 0 ? (
                <div className="text-slate-400">Sin ventanas asignadas.</div>
              ) : (
                quote.windowsSummary.map((w) => (
                  <div key={w.code} className="text-slate-300">
                    <div className="flex justify-between gap-2">
                      <span>
                        <strong className="font-mono text-white">{w.code}</strong> ({w.qty} u.)
                      </span>
                      <span className="font-mono tabular-nums text-slate-200">{w.dimension}</span>
                    </div>
                    {w.roomNames && (
                      <div className="text-[11px] text-slate-400 truncate">{w.roomNames}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Synchronized Architectural Viñeta (Cuadro de Rotulación) */}
        <ArchitecturalTitleBlock
          titleBlock={resolvedTitleBlock}
          siteContext={resolvedSite}
          sheetCodeOverride="A-01"
          planTypeOverride={`Planta de Arquitectura Nivel ${selectedFloor} · Cuadro de Superficies y Vanos`}
        />
      </div>
    </div>
  );
};
