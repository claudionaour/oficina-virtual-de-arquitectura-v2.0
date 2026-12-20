import React from 'react';
import type { SiteContextData, TitleBlockData } from '../types/architecture';
import { SHEET_FORMATS } from '../utils/planimetryUtils';

interface ArchitecturalTitleBlockProps {
  titleBlock: TitleBlockData;
  siteContext?: SiteContextData;
  sheetCodeOverride?: string;
  planTypeOverride?: string;
  compact?: boolean;
}

export const ArchitecturalTitleBlock: React.FC<ArchitecturalTitleBlockProps> = ({
  titleBlock,
  siteContext,
  sheetCodeOverride,
  planTypeOverride,
  compact = false,
}) => {
  const formatSpec = SHEET_FORMATS[titleBlock.sheetFormat];
  const northDeg = siteContext?.northAngleDeg ?? 0;
  const displaySheet = sheetCodeOverride ?? titleBlock.sheetNumber;
  const displayPlanType = planTypeOverride ?? titleBlock.planType;

  return (
    <div className="print-panel mt-5 border-2 border-slate-500 bg-[#0D1524] text-slate-100 text-xs leading-snug">
      {/* Top Row: Project Identification & Sheet Code */}
      <div className="grid grid-cols-12 border-b border-slate-600">
        <div className="col-span-12 md:col-span-5 p-2.5 border-b md:border-b-0 md:border-r border-slate-600">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Proyecto / Obra
          </div>
          <div className="font-display font-bold text-sm text-white mt-0.5 truncate">
            {titleBlock.projectName || 'Sin nombre asignado'}
          </div>
          <div className="text-[11px] text-slate-300 mt-1">
            <span className="font-semibold text-white">Ubicación:</span>{' '}
            {titleBlock.locationAddress || '—'}, {titleBlock.commune || '—'}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-300">
            Rol SII: {titleBlock.rolSii || 'Por asignar'}
          </div>
        </div>

        <div className="col-span-12 md:col-span-4 p-2.5 border-b md:border-b-0 md:border-r border-slate-600">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Contenido / Tipo de Plano
          </div>
          <div className="font-semibold text-white mt-0.5">{displayPlanType}</div>
          <div className="text-[11px] text-slate-300 mt-1.5">
            Formato normalizado:{' '}
            <span className="font-mono font-medium text-sky-300">
              {formatSpec.dimensionsLabel}
            </span>
          </div>
          <div className="text-[10px] text-slate-400">{formatSpec.marginsLabel}</div>
        </div>

        <div className="col-span-12 md:col-span-3 p-2.5 flex items-center justify-between gap-3 bg-[#131C2E] print-panel">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Lámina N°
            </div>
            <div className="font-mono font-bold text-xl tracking-tight text-white tabular-nums">
              {displaySheet}
              <span className="text-xs font-normal text-slate-300">
                {' '}
                / {titleBlock.totalSheets || '04'}
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-0.5">
              Esc. {titleBlock.scaleLabel} · {titleBlock.date || '—'}
            </div>
          </div>

          <div className="flex flex-col items-center shrink-0">
            <svg viewBox="0 0 40 40" className="w-9 h-9" aria-label="Orientación Norte">
              <circle cx={20} cy={20} r={16} fill="none" stroke="var(--cad-muted)" strokeWidth={1} />
              <g transform={`rotate(${northDeg}, 20, 20)`}>
                <polygon points="20,6 24,22 20,18 16,22" fill="var(--cad-ink)" />
                <text
                  x={20}
                  y={33}
                  textAnchor="middle"
                  fontSize={8}
                  fontWeight={700}
                  fill="var(--cad-ink)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  N
                </text>
              </g>
            </svg>
            <span className="text-[10px] font-mono tabular-nums text-slate-300">
              {northDeg}°
            </span>
          </div>
        </div>
      </div>

      {/* Middle Row: Legal Parties, Signatures & Graphic Scale */}
      <div className="grid grid-cols-12 border-b border-slate-600">
        <div className="col-span-12 sm:col-span-4 p-2.5 border-b sm:border-b-0 sm:border-r border-slate-600 flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Propietario / Mandante
            </div>
            <div className="font-semibold text-white mt-0.5">
              {titleBlock.ownerName || 'Por completar'}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-300">
              RUT: {titleBlock.ownerRut || '—'}
            </div>
          </div>
          <div className="mt-3 pt-1.5 border-t border-dashed border-slate-600 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Firma Propietario</span>
            <span
              className={`font-mono font-semibold ${
                titleBlock.ownerSigned ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {titleBlock.ownerSigned ? 'V°B° Registrado' : 'Pendiente firma'}
            </span>
          </div>
        </div>

        <div className="col-span-12 sm:col-span-4 p-2.5 border-b sm:border-b-0 sm:border-r border-slate-600 flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Arquitecto / Dibujante Responsable
            </div>
            <div className="font-semibold text-white mt-0.5">
              {titleBlock.architectName || 'Por asignar'}
            </div>
            <div className="text-[11px] text-slate-300">
              {titleBlock.architectRegistration || '—'} · Dibujo: {titleBlock.drafterName || '—'}
            </div>
          </div>
          <div className="mt-3 pt-1.5 border-t border-dashed border-slate-600 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Firma Profesional</span>
            <span
              className={`font-mono font-semibold ${
                titleBlock.architectSigned ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {titleBlock.architectSigned ? 'V°B° Patrocinado' : 'Pendiente firma'}
            </span>
          </div>
        </div>

        <div className="col-span-12 sm:col-span-4 p-2.5 flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Escala Gráfica y Cotas (Metros)
            </div>
            <svg viewBox="0 0 180 26" className="w-full max-w-[190px] h-6 mt-1">
              <rect x={4} y={8} width={30} height={5} fill="var(--cad-ink)" />
              <rect x={34} y={8} width={30} height={5} fill="var(--cad-bg)" stroke="var(--cad-ink)" strokeWidth={1} />
              <rect x={64} y={8} width={30} height={5} fill="var(--cad-ink)" />
              <rect x={94} y={8} width={60} height={5} fill="var(--cad-bg)" stroke="var(--cad-ink)" strokeWidth={1} />
              <text x={4} y={23} fontSize={7.5} fontFamily="JetBrains Mono, monospace" fill="var(--cad-muted)">0</text>
              <text x={32} y={23} fontSize={7.5} fontFamily="JetBrains Mono, monospace" fill="var(--cad-muted)">1</text>
              <text x={62} y={23} fontSize={7.5} fontFamily="JetBrains Mono, monospace" fill="var(--cad-muted)">2</text>
              <text x={92} y={23} fontSize={7.5} fontFamily="JetBrains Mono, monospace" fill="var(--cad-muted)">3</text>
              <text x={150} y={23} fontSize={7.5} fontFamily="JetBrains Mono, monospace" fill="var(--cad-muted)">5 m</text>
            </svg>
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-1">
            Sistema métrico SI · Niveles en metros s/ N.T.N.
          </div>
        </div>
      </div>

      {/* Bottom Row: Revisions Log */}
      {!compact && (
        <div className="p-2.5 bg-[#131C2E] print-panel">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Registro de Revisiones y Modificaciones
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-700 text-slate-300 text-left">
                  <th className="py-1 pr-2 font-mono w-10">Rev.</th>
                  <th className="py-1 pr-3 font-mono w-24">Fecha</th>
                  <th className="py-1 pr-3">Descripción de la modificación</th>
                  <th className="py-1 font-mono text-right">Responsable</th>
                </tr>
              </thead>
              <tbody>
                {titleBlock.revisions.map((r) => (
                  <tr key={r.id} className="border-b border-slate-800 last:border-b-0">
                    <td className="py-1 pr-2 font-mono font-semibold text-white">{r.rev}</td>
                    <td className="py-1 pr-3 font-mono tabular-nums text-slate-300">{r.date}</td>
                    <td className="py-1 pr-3 text-slate-200">{r.description}</td>
                    <td className="py-1 font-mono text-right text-slate-300">{r.author}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
