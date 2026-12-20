import React from 'react';
import { CheckCircle2, AlertTriangle, Wrench, ArrowRight } from 'lucide-react';
import { SYSTEM_DETAILS, THERMAL_ZONES } from '../data/catalog';
import { formatClp } from '../utils/architectureEngine';
import type {
  ComplianceReport,
  HouseConfig,
  QuoteCalculation,
} from '../types/architecture';

interface ComplianceAndBomPanelProps {
  mode: 'normas' | 'cubicación';
  config: HouseConfig;
  compliance: ComplianceReport;
  quote: QuoteCalculation;
  onAutoFixCompliance: () => void;
  onOpenCheckout: () => void;
}

export const ComplianceAndBomPanel: React.FC<ComplianceAndBomPanelProps> = ({
  mode,
  config,
  compliance,
  quote,
  onAutoFixCompliance,
  onOpenCheckout,
}) => {
  const thermalSpec =
    THERMAL_ZONES.find((z) => z.zone === config.thermalZone) ?? THERMAL_ZONES[2];

  if (mode === 'normas') {
    return (
      <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700">
          <div>
            <h3 className="font-display font-semibold text-base text-white">
              Revisión Normativa Chilena (OGUC · RT 2025 · DFL-2)
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Verificación automática en tiempo real según zona térmica {thermalSpec.zone} ({thermalSpec.cities})
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right font-mono tabular-nums">
              <div
                className={`text-lg font-bold ${
                  compliance.passedAll ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {compliance.score}/{compliance.total}
              </div>
              <div className="text-xs text-slate-300 font-sans">
                {compliance.passedAll ? 'Cumple normativa' : 'Requiere ajuste'}
              </div>
            </div>
            {!compliance.passedAll && (
              <button
                type="button"
                onClick={onAutoFixCompliance}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wrench className="w-3.5 h-3.5" />
                Corregir automático
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {compliance.items.map((item) => (
            <div
              key={item.id}
              className={`p-4 rounded-xl border ${
                item.passed
                  ? 'border-slate-700 bg-[#0D1524]'
                  : 'border-amber-600/80 bg-amber-950/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs text-slate-300">
                  <span className="font-semibold text-white">{item.norm}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono">{item.article}</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    item.passed ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {item.passed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Cumple
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4" />
                      Revisar
                    </>
                  )}
                </span>
              </div>
              <h4 className="font-display font-semibold text-sm text-white mt-1.5">
                {item.title}
              </h4>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{item.detail}</p>
              {!item.passed && item.fixHint && (
                <p className="text-xs font-medium text-amber-200 mt-2">
                  Sugerencia: {item.fixHint}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700">
        <div>
          <h3 className="font-display font-semibold text-base text-white">
            Cubicación de Materiales y Cotización Estimada
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            {SYSTEM_DETAILS[config.system].name} · Zona Térmica {thermalSpec.zone} ·{' '}
            {quote.interiorAreaM2.toFixed(1)} m² interiores
            {quote.terraceAreaM2 > 0 ? ` + ${quote.terraceAreaM2.toFixed(1)} m² terraza` : ''} ·
            Terreno {quote.foundationComplexity.slopeName.toLowerCase()} / Suelo{' '}
            {quote.foundationComplexity.soilName.toLowerCase()} · Complejidad fundación:{' '}
            <span className="font-semibold text-white">
              {quote.foundationComplexity.label} (×{quote.foundationComplexity.factor.toFixed(2)})
            </span>{' '}
            · Pluviosidad {quote.climateSpecs.rainfallName.toLowerCase()} / Viento{' '}
            {quote.climateSpecs.windName.toLowerCase()} · Eficiencia{' '}
            <span className="font-semibold text-white">
              {quote.thermalPerformance.levelName}
            </span>{' '}
            (U muro {quote.thermalPerformance.effectiveWallU} / techo{' '}
            {quote.thermalPerformance.effectiveRoofU} W/m²K ·{' '}
            {quote.thermalPerformance.glazingSpec})
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCheckout}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Solicitar cotización formal
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Price Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg bg-[#0D1524] border border-slate-700">
          <div className="text-xs text-slate-300">Kit Prefabricado (Neto)</div>
          <div className="font-mono font-semibold text-base text-white tabular-nums mt-1">
            {formatClp(quote.kitPrefabClp)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[#0D1524] border border-slate-700">
          <div className="text-xs text-slate-300">Armado y Terminación</div>
          <div className="font-mono font-semibold text-base text-white tabular-nums mt-1">
            {formatClp(quote.assemblyClp)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[#0D1524] border border-slate-700">
          <div className="text-xs text-slate-300">IVA (19%)</div>
          <div className="font-mono font-semibold text-base text-white tabular-nums mt-1">
            {formatClp(quote.ivaClp)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-100 text-slate-950">
          <div className="text-xs text-slate-700 font-medium">Total Obra Estimada (IVA incl.)</div>
          <div className="font-mono font-bold text-base tabular-nums mt-1">
            {formatClp(quote.totalWithIvaClp)}
          </div>
          <div className="text-xs font-mono text-slate-700 tabular-nums">
            ≈ {quote.estimatedUf.toLocaleString('es-CL')} UF
          </div>
        </div>
      </div>

      {/* Itemized BOM Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-700 text-xs font-mono uppercase text-slate-300">
              <th className="py-2.5 pr-3">Partida</th>
              <th className="py-2.5 px-3">Especificación Técnica</th>
              <th className="py-2.5 px-3 text-right">Cantidad</th>
              <th className="py-2.5 px-3 text-right">P. Unitario</th>
              <th className="py-2.5 pl-3 text-right">Subtotal Neto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-xs">
            {quote.materials.map((item) => (
              <tr key={item.id} className="hover:bg-[#19243A]">
                <td className="py-2.5 pr-3 font-medium text-white whitespace-nowrap">
                  {item.partida}
                </td>
                <td className="py-2.5 px-3 text-slate-300">{item.material}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                  {item.quantity} {item.unit}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                  {formatClp(item.unitPriceClp)}
                </td>
                <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums text-sky-300 whitespace-nowrap">
                  {formatClp(item.subtotalClp)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
