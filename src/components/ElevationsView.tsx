import React from 'react';
import {
  CLADDING_FINISHES,
  ENERGY_EFFICIENCY_OPTIONS,
  POYO_OPTIONS,
  ROOF_MATERIAL_OPTIONS,
  ROOF_WATER_OPTIONS,
  SYSTEM_DETAILS,
} from '../data/catalog';
import {
  createDefaultSiteContext,
  createDefaultTitleBlock,
  SHEET_FORMATS,
} from '../utils/planimetryUtils';
import { ArchitecturalTitleBlock } from './ArchitecturalTitleBlock';
import type {
  HouseConfig,
  SiteContextData,
  TitleBlockData,
} from '../types/architecture';

interface ElevationsViewProps {
  config: HouseConfig;
  titleBlock?: TitleBlockData;
  siteContext?: SiteContextData;
}

const HumanScaleFigure: React.FC<{ x: number; groundY: number; scale: number }> = ({
  x,
  groundY,
  scale,
}) => {
  const h = 1.75 * scale;
  const headR = h * 0.085;
  const bodyTop = groundY - h + headR * 2 + 2;
  const hipY = groundY - h * 0.44;
  return (
    <g aria-label="Escala humana 1,75 m">
      <circle cx={x} cy={groundY - h + headR} r={headR} fill="var(--cad-muted)" />
      <line x1={x} y1={bodyTop} x2={x} y2={hipY} stroke="var(--cad-muted)" strokeWidth={2.2} />
      <line
        x1={x - h * 0.12}
        y1={bodyTop + h * 0.14}
        x2={x + h * 0.12}
        y2={bodyTop + h * 0.14}
        stroke="var(--cad-muted)"
        strokeWidth={1.8}
      />
      <line x1={x} y1={hipY} x2={x - h * 0.09} y2={groundY} stroke="var(--cad-muted)" strokeWidth={1.8} />
      <line x1={x} y1={hipY} x2={x + h * 0.09} y2={groundY} stroke="var(--cad-muted)" strokeWidth={1.8} />
      <text
        x={x}
        y={groundY - h - 5}
        textAnchor="middle"
        fontSize={7.5}
        fill="var(--cad-muted)"
        fontFamily="JetBrains Mono, monospace"
      >
        1,75 m
      </text>
    </g>
  );
};

export const ElevationsView: React.FC<ElevationsViewProps> = ({
  config,
  titleBlock,
  siteContext,
}) => {
  const finish =
    CLADDING_FINISHES.find((c) => c.id === config.claddingId) ?? CLADDING_FINISHES[0];
  const poyoOption = POYO_OPTIONS[config.poyoType ?? 'hormigon_prefabricado'];
  const roofWaterOption = ROOF_WATER_OPTIONS[config.roofType];
  const roofMatOption = ROOF_MATERIAL_OPTIONS[config.roofMaterial ?? 'zincalum_ondulado'];
  const energyOpt = ENERGY_EFFICIENCY_OPTIONS[config.energyEfficiency ?? 'estandar'];
  const systemSpec = SYSTEM_DETAILS[config.system];
  const effectiveRoofHex = roofMatOption.roofHex ?? finish.roofHex;

  const resolvedTitleBlock =
    titleBlock ?? createDefaultTitleBlock(config.customName);
  const resolvedSite = siteContext ?? createDefaultSiteContext();
  const formatSpec = SHEET_FORMATS[resolvedTitleBlock.sheetFormat];

  const baseElev = config.foundation === 'pilotes' ? 0.7 : 0.15;
  const totalWallH = config.wallHeightM * config.floors;
  const roofRise =
    config.roofType === 'un_agua'
      ? config.lengthM * (config.roofSlopePct / 100)
      : config.roofType === 'cuatro_aguas'
      ? (Math.min(config.widthM, config.lengthM) / 2) * (config.roofSlopePct / 100)
      : (config.lengthM / 2) * (config.roofSlopePct / 100);
  const maxHeight = baseElev + totalWallH + roofRise;

  const scale = 32;
  const groundY = 235;

  return (
    <div className="print-sheet bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700">
        <div>
          <h3 className="font-display font-semibold text-base text-white">
            Lámina A-02 · Elevaciones Frontales/Laterales, Corte A-A' y Escantillón
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            Altura libre interior {config.wallHeightM.toFixed(2)} m · Techo {roofWaterOption.name} (
            {roofMatOption.name}) · Pendiente {config.roofSlopePct}% · Cumbrera +
            {maxHeight.toFixed(2)} m
          </p>
        </div>
        <div className="text-right text-xs font-mono tabular-nums text-slate-200">
          <div>
            N.P.T. +{baseElev.toFixed(2)} m s/ N.T.N. ·{' '}
            {config.foundation === 'pilotes' ? poyoOption.name : 'Radier H20'}
          </div>
          <div className="text-slate-300">
            Rasante {resolvedSite.rasanteDeg}° · {formatSpec.dimensionsLabel}
          </div>
        </div>
      </div>

      {/* Function of Elevations inside Architectural Dossier */}
      <div className="print-panel rounded-lg border border-slate-700 bg-[#0D1524] px-4 py-3 text-xs text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <div className="font-semibold text-white mb-0.5">
            Función en el legajo de planos
          </div>
          <p className="leading-relaxed">
            Las elevaciones proyectan ortogonalmente todas las caras exteriores para validar en Dirección de Obras Municipales (DOM) alturas máximas, rasantes (OGUC Art. 2.6.3), alféizares y proporciones con escala humana.
          </p>
        </div>
        <div>
          <div className="font-semibold text-white mb-0.5">
            Elevación Frontal (Acceso)
          </div>
          <p className="leading-relaxed">
            Define la jerarquía de acceso, relación entre puerta principal, ventanales, aleros (0,55 m) y nivel de piso terminado (+{baseElev.toFixed(2)} m) frente a la calle {resolvedSite.streetName}.
          </p>
        </div>
        <div>
          <div className="font-semibold text-white mb-0.5">
            Elevaciones Laterales y Encuentros
          </div>
          <p className="leading-relaxed">
            Evidencian la geometría real de cubierta ({roofWaterOption.name}), pendiente normativa ({config.roofSlopePct}%), distanciamiento a deslindes ({resolvedSite.sideSetbackM.toFixed(1)} m) y encuentros de revestimiento.
          </p>
        </div>
      </div>

      {/* Main Grid: Elevación Frontal & Elevación Lateral */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Elevación Principal (Frontal) */}
        <div className="print-panel border border-slate-700 rounded-lg p-4 bg-[#0B1220]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-white">
              Elevación Frontal (Fachada Acceso Sur)
            </span>
            <span className="text-[10px] font-mono text-slate-300 tabular-nums">
              Ancho {config.widthM.toFixed(2)} m · Cumbrera +{maxHeight.toFixed(2)} m
            </span>
          </div>
          <svg viewBox="0 0 460 270" className="w-full h-auto">
            <line x1={20} y1={groundY} x2={440} y2={groundY} stroke="var(--cad-muted)" strokeWidth={2} />
            <text
              x={24}
              y={groundY + 14}
              fontSize={9}
              fill="var(--cad-muted)"
              fontFamily="JetBrains Mono, monospace"
            >
              {resolvedSite.naturalGroundLevel} · Escala Humana 1,75 m
            </text>

            {(() => {
              const bW = Math.min(290, config.widthM * scale);
              const startX = (460 - bW) / 2;
              const pilH = baseElev * scale;
              const wallH = totalWallH * scale;
              const risePx = roofRise * scale;
              const floorY = groundY - pilH;
              const wallTopY = floorY - wallH;
              const bL = Math.min(240, config.lengthM * scale);
              const frontHipInset =
                config.widthM >= config.lengthM
                  ? Math.min(bW * 0.42, bL / 2)
                  : bW / 2;

              return (
                <g>
                  {/* Human Scale beside house */}
                  <HumanScaleFigure
                    x={Math.max(36, startX - 24)}
                    groundY={groundY}
                    scale={scale}
                  />

                  {/* Pilotes / Radier */}
                  {config.foundation === 'pilotes' ? (
                    Array.from({ length: 6 }).map((_, idx) => {
                      const px = startX + 8 + (idx / 5) * (bW - 22);
                      const poyoType = config.poyoType ?? 'hormigon_prefabricado';
                      return (
                        <g key={idx}>
                          {poyoType === 'madera_tratada' ? (
                            <>
                              <rect x={px - 5} y={groundY - 4} width={16} height={4} fill="#5C4430" />
                              <rect x={px - 3} y={groundY - 8} width={12} height={4} fill="#785A3F" />
                              <rect x={px} y={floorY} width={6} height={pilH - 8} fill="#A68863" />
                            </>
                          ) : poyoType === 'base_metalica' ? (
                            <>
                              <rect x={px - 4} y={groundY - 3} width={14} height={3} fill="#94A3B8" />
                              <rect x={px + 1.5} y={groundY - 9} width={3} height={6} fill="#CBD5E1" />
                              <rect x={px - 1} y={groundY - 11} width={8} height={2.5} fill="#64748B" />
                              <rect x={px} y={floorY} width={6} height={pilH - 11} fill="#A68863" />
                            </>
                          ) : (
                            <>
                              <rect x={px - 4} y={groundY - 3} width={14} height={3} fill="#94A3B8" />
                              <rect
                                x={px - 2}
                                y={groundY - 8}
                                width={10}
                                height={5}
                                fill="#CBD5E1"
                                stroke="#64748B"
                                strokeWidth={0.5}
                              />
                              <rect x={px} y={floorY} width={6} height={pilH - 8} fill="#A68863" />
                            </>
                          )}
                        </g>
                      );
                    })
                  ) : (
                    <rect x={startX} y={floorY} width={bW} height={pilH} fill="#94A3B8" stroke="var(--cad-ink)" strokeWidth={0.8} />
                  )}

                  {/* Main Facade */}
                  <rect
                    x={startX}
                    y={wallTopY}
                    width={bW}
                    height={wallH}
                    fill={finish.wallHex}
                    stroke="var(--cad-ink)"
                    strokeWidth={1.3}
                  />

                  {/* 2nd Floor Slab Line if 2 floors */}
                  {config.floors === 2 && (
                    <line
                      x1={startX}
                      y1={floorY - config.wallHeightM * scale}
                      x2={startX + bW}
                      y2={floorY - config.wallHeightM * scale}
                      stroke="var(--cad-ink)"
                      strokeDasharray="4 3"
                      strokeWidth={1}
                    />
                  )}

                  {/* Entrance Door */}
                  <rect
                    x={startX + 20}
                    y={floorY - 2.1 * scale}
                    width={0.9 * scale}
                    height={2.1 * scale}
                    fill="#B48453"
                    stroke="var(--cad-ink)"
                    strokeWidth={1.4}
                  />

                  {/* Main Ventanal */}
                  <rect
                    x={startX + 64}
                    y={floorY - 2.1 * scale}
                    width={Math.min(bW * 0.34, 2.2 * scale)}
                    height={2.1 * scale}
                    fill="#BAE6FD"
                    stroke="var(--cad-ink)"
                    strokeWidth={1.4}
                  />

                  {/* Bedroom Window */}
                  <rect
                    x={startX + bW - 58}
                    y={floorY - 2.0 * scale}
                    width={1.2 * scale}
                    height={1.15 * scale}
                    fill="#BAE6FD"
                    stroke="var(--cad-ink)"
                    strokeWidth={1.4}
                  />

                  {/* Second Floor Windows if floors === 2 */}
                  {config.floors === 2 && (
                    <>
                      <rect
                        x={startX + 32}
                        y={floorY - config.wallHeightM * scale - 1.9 * scale}
                        width={1.3 * scale}
                        height={1.1 * scale}
                        fill="#BAE6FD"
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                      <rect
                        x={startX + bW - 64}
                        y={floorY - config.wallHeightM * scale - 1.9 * scale}
                        width={1.3 * scale}
                        height={1.1 * scale}
                        fill="#BAE6FD"
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                    </>
                  )}

                  {/* Roof */}
                  {config.roofType === 'cuatro_aguas' ? (
                    <polygon
                      points={`${startX - 14},${wallTopY + 2} ${startX + frontHipInset},${
                        wallTopY - risePx
                      } ${startX + bW - frontHipInset},${wallTopY - risePx} ${startX + bW + 14},${
                        wallTopY + 2
                      }`}
                      fill={effectiveRoofHex}
                      stroke="var(--cad-ink)"
                      strokeWidth={1.3}
                    />
                  ) : (
                    <>
                      <rect
                        x={startX - 14}
                        y={wallTopY - risePx - 6}
                        width={bW + 28}
                        height={8}
                        fill={effectiveRoofHex}
                        stroke="var(--cad-ink)"
                        strokeWidth={0.9}
                      />
                      <rect
                        x={config.roofType === 'un_agua' ? startX : startX - 10}
                        y={wallTopY - risePx}
                        width={config.roofType === 'un_agua' ? bW : bW + 20}
                        height={risePx}
                        fill={config.roofType === 'un_agua' ? finish.wallHex : effectiveRoofHex}
                        opacity={0.92}
                        stroke="var(--cad-ink)"
                        strokeWidth={1.1}
                      />
                    </>
                  )}

                  {/* Height Datum & Callouts */}
                  <line
                    x1={startX + bW + 22}
                    y1={groundY}
                    x2={startX + bW + 22}
                    y2={wallTopY - risePx}
                    stroke="var(--cad-ink)"
                  />
                  <line
                    x1={startX + bW + 16}
                    y1={wallTopY - risePx}
                    x2={startX + bW + 28}
                    y2={wallTopY - risePx}
                    stroke="var(--cad-ink)"
                  />
                  <line
                    x1={startX + bW + 16}
                    y1={floorY}
                    x2={startX + bW + 28}
                    y2={floorY}
                    stroke="var(--cad-accent)"
                  />
                  <text
                    x={startX + bW + 30}
                    y={wallTopY - risePx + 4}
                    fontSize={9}
                    fontWeight={600}
                    fill="var(--cad-ink)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    +{maxHeight.toFixed(2)} m
                  </text>
                  <text
                    x={startX + bW + 30}
                    y={floorY + 3}
                    fontSize={8.5}
                    fill="var(--cad-accent)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    N.P.T. +{baseElev.toFixed(2)}
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Elevación Lateral (Este) */}
        <div className="print-panel border border-slate-700 rounded-lg p-4 bg-[#0B1220]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-white">
              Elevación Lateral (Fachada Este · Rasante y Pendiente)
            </span>
            <span className="text-[10px] font-mono text-slate-300 tabular-nums">
              Largo {config.lengthM.toFixed(2)} m · Rasante {resolvedSite.rasanteDeg}°
            </span>
          </div>
          <svg viewBox="0 0 460 270" className="w-full h-auto">
            <line x1={20} y1={groundY} x2={440} y2={groundY} stroke="var(--cad-muted)" strokeWidth={2} />
            <text
              x={24}
              y={groundY + 14}
              fontSize={9}
              fill="var(--cad-muted)"
              fontFamily="JetBrains Mono, monospace"
            >
              {roofWaterOption.name} · Pendiente {config.roofSlopePct}% · Aleros 0,55 m
            </text>

            {(() => {
              const bL = Math.min(230, config.lengthM * scale);
              const bW = Math.min(290, config.widthM * scale);
              const startX = (460 - bL) / 2;
              const pilH = baseElev * scale;
              const wallH = totalWallH * scale;
              const risePx = roofRise * scale;
              const floorY = groundY - pilH;
              const wallTopY = floorY - wallH;
              const sideHipInset =
                config.lengthM > config.widthM ? Math.min(bL * 0.42, bW / 2) : bL / 2;

              const rasanteRiseX = 120;
              const rasanteRiseY =
                rasanteRiseX * Math.tan((resolvedSite.rasanteDeg * Math.PI) / 180);

              return (
                <g>
                  {/* Rasante OGUC line from side boundary */}
                  <line
                    x1={Math.max(24, startX - 48)}
                    y1={groundY}
                    x2={Math.max(24, startX - 48) + rasanteRiseX}
                    y2={Math.max(16, groundY - rasanteRiseY)}
                    stroke="#F87171"
                    strokeWidth={1.1}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={Math.max(28, startX - 44)}
                    y={Math.max(30, groundY - Math.min(180, rasanteRiseY * 0.72))}
                    fontSize={8}
                    fill="#F87171"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Rasante {resolvedSite.rasanteDeg}°
                  </text>

                  {/* Human Scale beside house */}
                  <HumanScaleFigure x={startX + bL + 36} groundY={groundY} scale={scale} />

                  {config.foundation === 'pilotes' ? (
                    Array.from({ length: 4 }).map((_, idx) => {
                      const px = startX + 8 + (idx / 3) * (bL - 22);
                      const poyoType = config.poyoType ?? 'hormigon_prefabricado';
                      return (
                        <g key={idx}>
                          {poyoType === 'madera_tratada' ? (
                            <>
                              <rect x={px - 5} y={groundY - 4} width={16} height={4} fill="#5C4430" />
                              <rect x={px - 3} y={groundY - 8} width={12} height={4} fill="#785A3F" />
                              <rect x={px} y={floorY} width={6} height={pilH - 8} fill="#A68863" />
                            </>
                          ) : poyoType === 'base_metalica' ? (
                            <>
                              <rect x={px - 4} y={groundY - 3} width={14} height={3} fill="#94A3B8" />
                              <rect x={px + 1.5} y={groundY - 9} width={3} height={6} fill="#CBD5E1" />
                              <rect x={px - 1} y={groundY - 11} width={8} height={2.5} fill="#64748B" />
                              <rect x={px} y={floorY} width={6} height={pilH - 11} fill="#A68863" />
                            </>
                          ) : (
                            <>
                              <rect x={px - 4} y={groundY - 3} width={14} height={3} fill="#94A3B8" />
                              <rect
                                x={px - 2}
                                y={groundY - 8}
                                width={10}
                                height={5}
                                fill="#CBD5E1"
                                stroke="#64748B"
                                strokeWidth={0.5}
                              />
                              <rect x={px} y={floorY} width={6} height={pilH - 8} fill="#A68863" />
                            </>
                          )}
                        </g>
                      );
                    })
                  ) : (
                    <rect x={startX} y={floorY} width={bL} height={pilH} fill="#94A3B8" stroke="var(--cad-ink)" strokeWidth={0.8} />
                  )}

                  {config.roofType === 'un_agua' ? (
                    <>
                      <polygon
                        points={`${startX},${floorY} ${startX + bL},${floorY} ${startX + bL},${
                          wallTopY - risePx
                        } ${startX},${wallTopY}`}
                        fill={finish.wallHex}
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                      <line
                        x1={startX - 16}
                        y1={wallTopY + 2}
                        x2={startX + bL + 16}
                        y2={wallTopY - risePx - 4}
                        stroke={effectiveRoofHex}
                        strokeWidth={7}
                      />
                    </>
                  ) : config.roofType === 'cuatro_aguas' ? (
                    <>
                      <rect
                        x={startX}
                        y={wallTopY}
                        width={bL}
                        height={wallH}
                        fill={finish.wallHex}
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                      <polygon
                        points={`${startX - 14},${wallTopY + 2} ${startX + sideHipInset},${
                          wallTopY - risePx
                        } ${startX + bL - sideHipInset},${wallTopY - risePx} ${startX + bL + 14},${
                          wallTopY + 2
                        }`}
                        fill={effectiveRoofHex}
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                    </>
                  ) : (
                    <>
                      <polygon
                        points={`${startX},${floorY} ${startX + bL},${floorY} ${startX + bL},${wallTopY} ${
                          startX + bL / 2
                        },${wallTopY - risePx} ${startX},${wallTopY}`}
                        fill={finish.wallHex}
                        stroke="var(--cad-ink)"
                        strokeWidth={1.3}
                      />
                      <polyline
                        points={`${startX - 16},${wallTopY + 4} ${startX + bL / 2},${
                          wallTopY - risePx
                        } ${startX + bL + 16},${wallTopY + 4}`}
                        fill="none"
                        stroke={effectiveRoofHex}
                        strokeWidth={7}
                      />
                    </>
                  )}

                  {/* Lateral Window */}
                  <rect
                    x={startX + bL * 0.36}
                    y={floorY - 2.0 * scale}
                    width={1.3 * scale}
                    height={1.2 * scale}
                    fill="#BAE6FD"
                    stroke="var(--cad-ink)"
                    strokeWidth={1.4}
                  />

                  {/* Height Callout */}
                  <line x1={startX - 20} y1={floorY} x2={startX - 20} y2={wallTopY} stroke="var(--cad-accent)" />
                  <text
                    x={startX - 26}
                    y={(floorY + wallTopY) / 2}
                    textAnchor="end"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="var(--cad-accent)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {config.wallHeightM.toFixed(2)} m
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>
      </div>

      {/* Complementary Views: Corte / Sección A-A' & Detalle Constructivo / Escantillón */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Corte Longitudinal A-A' */}
        <div className="print-panel border border-slate-700 rounded-lg p-4 bg-[#0B1220]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-white">
              Corte Longitudinal A-A&apos; (Alturas Interiores y Cubierta)
            </span>
            <span className="text-[10px] font-mono text-slate-300">
              {config.roofStructure === 'vigas_vista' ? 'Vigas a la vista' : 'Cerchas industrializadas'}
            </span>
          </div>
          <svg viewBox="0 0 460 220" className="w-full h-auto">
            <line x1={20} y1={190} x2={440} y2={190} stroke="var(--cad-muted)" strokeWidth={2} />
            {(() => {
              const s = 26;
              const bL = Math.min(260, config.lengthM * s);
              const startX = (460 - bL) / 2;
              const pilH = baseElev * s;
              const floorY = 190 - pilH;
              const wallH = totalWallH * s;
              const wallTopY = floorY - wallH;
              const risePx = Math.min(52, roofRise * s);
              const cutPlaneY = floorY - 1.2 * s;

              return (
                <g>
                  {/* Cut Foundation */}
                  <rect
                    x={startX}
                    y={floorY}
                    width={bL}
                    height={pilH}
                    fill={config.foundation === 'radier' ? '#64748B' : '#475569'}
                    stroke="var(--cad-ink)"
                    strokeWidth={1}
                  />
                  {/* Interior Air Space */}
                  <rect
                    x={startX}
                    y={wallTopY}
                    width={bL}
                    height={wallH}
                    fill="var(--cad-bg)"
                    stroke="var(--cad-ink)"
                    strokeWidth={2.5}
                  />
                  {/* Interior partition wall cut */}
                  <line
                    x1={startX + bL * 0.48}
                    y1={floorY}
                    x2={startX + bL * 0.48}
                    y2={wallTopY}
                    stroke="var(--cad-muted)"
                    strokeWidth={2}
                  />
                  {/* Floor 2 slab if applicable */}
                  {config.floors === 2 && (
                    <rect
                      x={startX}
                      y={floorY - config.wallHeightM * s - 4}
                      width={bL}
                      height={5}
                      fill="#94A3B8"
                      stroke="var(--cad-ink)"
                      strokeWidth={1}
                    />
                  )}
                  {/* Roof Truss / Cerchas */}
                  <polygon
                    points={`${startX - 12},${wallTopY} ${startX + bL / 2},${
                      wallTopY - risePx
                    } ${startX + bL + 12},${wallTopY}`}
                    fill="#FDE047"
                    fillOpacity={0.2}
                    stroke="var(--cad-ink)"
                    strokeWidth={1.6}
                  />
                  <line
                    x1={startX + bL / 2}
                    y1={wallTopY}
                    x2={startX + bL / 2}
                    y2={wallTopY - risePx}
                    stroke="var(--cad-muted)"
                    strokeWidth={1}
                  />
                  {/* Plan Cut Line +1.20 m */}
                  <line
                    x1={startX - 24}
                    y1={cutPlaneY}
                    x2={startX + bL + 24}
                    y2={cutPlaneY}
                    stroke="var(--cad-accent)"
                    strokeDasharray="6 3"
                    strokeWidth={1.2}
                  />
                  <text
                    x={startX + bL + 28}
                    y={cutPlaneY + 3}
                    fontSize={8}
                    fill="var(--cad-accent)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Corte Planta +1,20 m
                  </text>
                  {/* Human Scale inside living */}
                  <HumanScaleFigure x={startX + bL * 0.25} groundY={floorY} scale={s} />

                  {/* Interior clear height callout */}
                  <line x1={startX - 18} y1={floorY} x2={startX - 18} y2={floorY - config.wallHeightM * s} stroke="var(--cad-ink)" />
                  <text
                    x={startX - 24}
                    y={floorY - (config.wallHeightM * s) / 2}
                    textAnchor="end"
                    fontSize={8.5}
                    fontWeight={600}
                    fill="var(--cad-ink)"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {config.wallHeightM.toFixed(2)} m
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Detalle Constructivo / Escantillón Típico */}
        <div className="print-panel border border-slate-700 rounded-lg p-4 bg-[#0B1220]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-white">
              Escantillón Constructivo Típico (Encuentro Muro–Cubierta–Fundación)
            </span>
            <span className="text-[10px] font-mono text-sky-300 font-semibold">Esc. 1:20</span>
          </div>
          <div className="grid grid-cols-12 gap-3 items-center">
            <div className="col-span-5">
              <svg viewBox="0 0 180 200" className="w-full h-auto">
                {/* Ground */}
                <line x1={10} y1={180} x2={170} y2={180} stroke="var(--cad-muted)" strokeWidth={2} />
                {/* Foundation detail */}
                {config.foundation === 'pilotes' ? (
                  <>
                    <rect x={42} y={164} width={36} height={16} fill="#94A3B8" stroke="var(--cad-ink)" />
                    <rect x={52} y={138} width={16} height={26} fill="#A68863" stroke="var(--cad-ink)" />
                  </>
                ) : (
                  <rect x={30} y={155} width={110} height={25} fill="#94A3B8" stroke="var(--cad-ink)" />
                )}
                {/* Floor Beam */}
                <rect x={38} y={128} width={96} height={10} fill="#B48453" stroke="var(--cad-ink)" />
                {/* Wall Cut Sandwich */}
                <rect x={48} y={56} width={22} height={72} fill="#FDE047" fillOpacity={0.35} stroke="var(--cad-ink)" strokeWidth={1.2} />
                {/* Cladding outer layer */}
                <rect x={42} y={56} width={6} height={72} fill={finish.wallHex} stroke="var(--cad-ink)" strokeWidth={0.9} />
                {/* Interior gypsum board */}
                <rect x={70} y={56} width={4} height={72} fill="#E2E8F0" stroke="var(--cad-ink)" strokeWidth={0.8} />
                {/* Roof overhang & insulation */}
                <polygon points="22,62 140,34 144,44 26,72" fill={effectiveRoofHex} stroke="var(--cad-ink)" strokeWidth={1.2} />
                {/* Callout leaders */}
                <line x1={74} y1={84} x2={115} y2={84} stroke="var(--cad-accent)" strokeWidth={1} />
                <text x={118} y={87} fontSize={7.5} fill="var(--cad-ink)" fontFamily="JetBrains Mono, monospace">
                  EIFS / Aisl.
                </text>
                <line x1={92} y1={48} x2={118} y2={48} stroke="var(--cad-accent)" strokeWidth={1} />
                <text x={120} y={51} fontSize={7.5} fill="var(--cad-ink)" fontFamily="JetBrains Mono, monospace">
                  Cubierta
                </text>
                <line x1={74} y1={133} x2={115} y2={133} stroke="var(--cad-accent)" strokeWidth={1} />
                <text x={118} y={136} fontSize={7.5} fill="var(--cad-ink)" fontFamily="JetBrains Mono, monospace">
                  Envigado
                </text>
              </svg>
            </div>
            <div className="col-span-7 text-[11px] text-slate-300 space-y-2">
              <div>
                <div className="font-semibold text-white">1. Cubierta y Ventilación</div>
                <p className="leading-snug">
                  {roofMatOption.name} ({config.roofSlopePct}% pend.) + barrera hídrica transpirable + aislación de techo ({energyOpt.name}).
                </p>
              </div>
              <div>
                <div className="font-semibold text-white">2. Muro Estructural ({systemSpec.name})</div>
                <p className="leading-snug">
                  {energyOpt.insulationMaterial} · Revestimiento {finish.name} sobre membrana hidrófuga.
                </p>
              </div>
              <div>
                <div className="font-semibold text-white">3. Unión Basamento</div>
                <p className="leading-snug">
                  {config.foundation === 'pilotes'
                    ? `${poyoOption.name} cada ${config.piloteSpacingM.toFixed(1)} m con barrera antihumedad bajo piso.`
                    : 'Radier armado H20 esp. 10 cm sobre polietileno 0,2 mm y cama de ripio compactado.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Architectural Viñeta (Cuadro de Rotulación) */}
      <ArchitecturalTitleBlock
        titleBlock={resolvedTitleBlock}
        siteContext={resolvedSite}
        sheetCodeOverride="A-02"
        planTypeOverride="Elevaciones Frontal/Lateral, Corte Longitudinal A-A' y Escantillón Constructivo"
      />
    </div>
  );
};
