import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Compass,
  FileSpreadsheet,
  Layers,
  Maximize2,
  Plus,
  Printer,
  Ruler,
  Stamp,
  Trash2,
} from 'lucide-react';
import { ArchitecturalTitleBlock } from './ArchitecturalTitleBlock';
import { ElevationsView } from './ElevationsView';
import {
  computeSurfaceSummary,
  getTitleBlockChecklist,
  SHEET_FORMATS,
} from '../utils/planimetryUtils';
import type {
  HouseConfig,
  QuoteCalculation,
  RoomSpec,
  SheetFormatId,
  SiteContextData,
  TitleBlockData,
} from '../types/architecture';

interface PlanimetryDossierSectionProps {
  config: HouseConfig;
  rooms: RoomSpec[];
  quote: QuoteCalculation;
  titleBlock: TitleBlockData;
  siteContext: SiteContextData;
  onUpdateTitleBlock: (updater: (prev: TitleBlockData) => TitleBlockData) => void;
  onUpdateSiteContext: (updater: (prev: SiteContextData) => SiteContextData) => void;
  onOpenFloorPlanTab: () => void;
  onOpenElevationsTab: () => void;
  onPrintSheets: () => void;
}

type DossierModuleTab = 'vineta' | 'superficies' | 'elevaciones' | 'especificacion';

export const PlanimetryDossierSection: React.FC<PlanimetryDossierSectionProps> = ({
  config,
  rooms,
  quote,
  titleBlock,
  siteContext,
  onUpdateTitleBlock,
  onUpdateSiteContext,
  onOpenFloorPlanTab,
  onOpenElevationsTab,
  onPrintSheets,
}) => {
  const [activeModule, setActiveModule] = useState<DossierModuleTab>('vineta');
  const [vinetaStep, setVinetaStep] = useState<1 | 2 | 3 | 4>(1);
  const [newRevDesc, setNewRevDesc] = useState('');
  const [newRevAuthor, setNewRevAuthor] = useState('Arquitectura');

  const checklist = getTitleBlockChecklist(titleBlock);
  const completedCount = checklist.filter((item) => item.completed).length;
  const surfaceSummary = computeSurfaceSummary(config, rooms, quote, siteContext);
  const activeFormat = SHEET_FORMATS[titleBlock.sheetFormat];

  const handleAddRevision = () => {
    const trimmed = newRevDesc.trim();
    if (!trimmed) return;
    const nextLetter = String.fromCharCode(65 + (titleBlock.revisions.length % 26));
    const today = new Date().toISOString().slice(0, 10);
    onUpdateTitleBlock((prev) => ({
      ...prev,
      revisions: [
        ...prev.revisions,
        {
          id: `rev-${Date.now()}`,
          rev: nextLetter,
          date: today,
          description: trimmed,
          author: newRevAuthor.trim() || 'Arquitectura',
        },
      ],
    }));
    setNewRevDesc('');
  };

  const handleRemoveRevision = (id: string) => {
    onUpdateTitleBlock((prev) => ({
      ...prev,
      revisions: prev.revisions.filter((r) => r.id !== id),
    }));
  };

  return (
    <section
      id="planimetria"
      className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 border-t border-slate-800 no-print"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold">
            Documentación Técnica y Normativa Chilena (OGUC / DOM)
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white mt-1">
            Planimetría Arquitectónica: Viñeta, Superficies y Elevaciones
          </h2>
          <p className="text-sm text-slate-300 mt-1.5 max-w-3xl">
            Completa progresivamente el cuadro de rotulación oficial, calcula las superficies y porcentajes de ocupación del terreno, inspecciona las elevaciones frontales/laterales y verifica los cuatro pilares técnicos del legajo de planos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenFloorPlanTab}
            className="px-3 py-2 rounded-lg border border-slate-600 bg-[#131C2E] text-xs font-semibold text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Ver en Lámina A-01 Planta
          </button>
          <button
            type="button"
            onClick={onPrintSheets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir Legajo PDF
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#131C2E] border border-slate-700 rounded-xl p-1.5 mb-6">
        {(
          [
            ['vineta', `1. Viñeta / Rotulación (${completedCount}/${checklist.length})`, Stamp],
            ['superficies', '2. Cuadro de Superficies y Emplazamiento', FileSpreadsheet],
            ['elevaciones', '3. Elevaciones, Corte y Escantillón', Layers],
            ['especificacion', '4. Estándar Técnico y Formatos', Ruler],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveModule(key)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeModule === key
                ? 'bg-slate-100 text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* MODULE 1: VIÑETA (CUADRO DE ROTULACIÓN) */}
      {activeModule === 'vineta' && (
        <div className="space-y-6">
          {/* Technical / Legal / Administrative Explanation */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400 font-semibold">
                Elementos Administrativos
              </div>
              <h3 className="font-display font-semibold text-sm text-white">
                Identificación de Obra y Trazabilidad
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Permiten archivar e indexar el legajo en obra y en la Dirección de Obras Municipales (DOM): <strong className="text-white">Nombre del proyecto</strong>, <strong className="text-white">fecha de emisión</strong>, <strong className="text-white">número de lámina</strong> correlativo (ej. A-01 de 04) y control de versiones.
              </p>
            </div>

            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                Elementos Legales
              </div>
              <h3 className="font-display font-semibold text-sm text-white">
                Responsabilidad Civil y Propiedad
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Establecen validez jurídica según la LGUC y OGUC: <strong className="text-white">ubicación exacta</strong> (dirección, comuna, Rol SII), datos del <strong className="text-white">propietario</strong> (nombre y RUT), identificación del <strong className="text-white">arquitecto patrocinante / dibujante</strong> y espacio para <strong className="text-white">firmas</strong> originales.
              </p>
            </div>

            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold">
                Elementos Técnicos
              </div>
              <h3 className="font-display font-semibold text-sm text-white">
                Lectura Métrica y Revisiones
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Garantizan lectura fiel en terreno: <strong className="text-white">tipo de plano</strong> (planta, cortes, elevaciones, detalles), <strong className="text-white">escala numérica y barra gráfica</strong> anti-deformación de copias, <strong className="text-white">orientación Norte</strong>, formato normalizado y <strong className="text-white">cuadro de revisiones</strong>.
              </p>
            </div>
          </div>

          {/* Modular Progressive Builder + Live Sheet Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Progressive Modular Editor */}
            <div className="lg:col-span-5 bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-semibold text-sm text-white">
                    Constructor Modular de Viñeta
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Completa paso a paso; los datos se sincronizan en las láminas A-01 y A-02.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-sky-300 tabular-nums whitespace-nowrap shrink-0">
                  {completedCount}/{checklist.length} listos
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-300"
                  style={{ width: `${(completedCount / checklist.length) * 100}%` }}
                />
              </div>

              {/* Progressive Step Selector */}
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    [1, '1. Obra'],
                    [2, '2. Legal'],
                    [3, '3. Escala'],
                    [4, '4. Rev.'],
                  ] as const
                ).map(([stepNum, stepLabel]) => (
                  <button
                    key={stepNum}
                    type="button"
                    onClick={() => setVinetaStep(stepNum)}
                    className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      vinetaStep === stepNum
                        ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {stepLabel}
                  </button>
                ))}
              </div>

              {/* Step 1: Project & Location */}
              {vinetaStep === 1 && (
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Nombre del proyecto
                    </label>
                    <input
                      type="text"
                      value={titleBlock.projectName}
                      onChange={(e) =>
                        onUpdateTitleBlock((prev) => ({
                          ...prev,
                          projectName: e.target.value,
                        }))
                      }
                      placeholder="Ej. Vivienda Unifamiliar Los Robles"
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Ubicación / Dirección del predio
                    </label>
                    <input
                      type="text"
                      value={titleBlock.locationAddress}
                      onChange={(e) =>
                        onUpdateTitleBlock((prev) => ({
                          ...prev,
                          locationAddress: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Comuna y Región
                      </label>
                      <input
                        type="text"
                        value={titleBlock.commune}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            commune: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Rol de Avalúo SII
                      </label>
                      <input
                        type="text"
                        value={titleBlock.rolSii}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            rolSii: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Tipo de plano / contenido principal
                    </label>
                    <input
                      type="text"
                      value={titleBlock.planType}
                      onChange={(e) =>
                        onUpdateTitleBlock((prev) => ({
                          ...prev,
                          planType: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </div>
                </div>
              )}

              {/* Step 2: Legal Parties & Signatures */}
              {vinetaStep === 2 && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Nombre Propietario
                      </label>
                      <input
                        type="text"
                        value={titleBlock.ownerName}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            ownerName: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        RUT Propietario
                      </label>
                      <input
                        type="text"
                        value={titleBlock.ownerRut}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            ownerRut: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Arquitecto responsable
                    </label>
                    <input
                      type="text"
                      value={titleBlock.architectName}
                      onChange={(e) =>
                        onUpdateTitleBlock((prev) => ({
                          ...prev,
                          architectName: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Patente / Registro
                      </label>
                      <input
                        type="text"
                        value={titleBlock.architectRegistration}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            architectRegistration: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Dibujante técnico
                      </label>
                      <input
                        type="text"
                        value={titleBlock.drafterName}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            drafterName: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-700 space-y-2">
                    <div className="text-xs font-medium text-slate-200">
                      Estado de firmas del legajo
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={titleBlock.ownerSigned}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            ownerSigned: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-600 accent-sky-400"
                      />
                      <span>Registrar visto bueno y firma del Propietario</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={titleBlock.architectSigned}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            architectSigned: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-600 accent-sky-400"
                      />
                      <span>Registrar patrocinio y firma del Arquitecto responsable</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Step 3: Scale, Sheet Number, Date & Format */}
              {vinetaStep === 3 && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Escala
                      </label>
                      <select
                        value={titleBlock.scaleLabel}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            scaleLabel: e.target.value as TitleBlockData['scaleLabel'],
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-600 text-xs bg-[#0D1524] text-slate-100 font-mono"
                      >
                        <option value="1:50">1:50</option>
                        <option value="1:75">1:75</option>
                        <option value="1:100">1:100</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        N° Lámina
                      </label>
                      <input
                        type="text"
                        value={titleBlock.sheetNumber}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            sheetNumber: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Total Láminas
                      </label>
                      <input
                        type="text"
                        value={titleBlock.totalSheets}
                        onChange={(e) =>
                          onUpdateTitleBlock((prev) => ({
                            ...prev,
                            totalSheets: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Fecha de emisión del plano
                    </label>
                    <input
                      type="date"
                      value={titleBlock.date}
                      onChange={(e) =>
                        onUpdateTitleBlock((prev) => ({
                          ...prev,
                          date: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-200 mb-1">
                      Formato normalizado de lámina (Chile)
                    </label>
                    <div className="space-y-1.5">
                      {(Object.keys(SHEET_FORMATS) as SheetFormatId[]).map((fmtId) => {
                        const fmt = SHEET_FORMATS[fmtId];
                        const active = titleBlock.sheetFormat === fmtId;
                        return (
                          <button
                            key={fmtId}
                            type="button"
                            onClick={() =>
                              onUpdateTitleBlock((prev) => ({
                                ...prev,
                                sheetFormat: fmtId,
                              }))
                            }
                            className={`w-full text-left p-2.5 rounded-lg border cursor-pointer transition-colors ${
                              active
                                ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                                : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>{fmt.name}</span>
                              <span className="font-mono">{fmt.dimensionsLabel}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {fmt.marginsLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Revisions Log */}
              {vinetaStep === 4 && (
                <div className="space-y-3 pt-2">
                  <div className="text-xs text-slate-300">
                    Registra cada emisión o corrección para mantener trazabilidad documental ante DOM y contratistas.
                  </div>
                  <div className="space-y-2">
                    {titleBlock.revisions.map((rev) => (
                      <div
                        key={rev.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-700 bg-[#0D1524] text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-white">
                            Rev. {rev.rev} · {rev.date} · {rev.author}
                          </div>
                          <div className="text-slate-300 mt-0.5">{rev.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveRevision(rev.id)}
                          aria-label={`Eliminar revisión ${rev.rev}`}
                          className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-700 space-y-2">
                    <input
                      type="text"
                      value={newRevDesc}
                      onChange={(e) => setNewRevDesc(e.target.value)}
                      placeholder="Descripción de cambio (ej. Ajuste de vano en cocina)..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newRevAuthor}
                        onChange={(e) => setNewRevAuthor(e.target.value)}
                        placeholder="Responsable"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddRevision}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar revisión
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Checklist Tracker */}
              <div className="pt-3 border-t border-slate-700">
                <div className="text-[11px] font-semibold text-slate-200 mb-2">
                  Verificación progresiva de campos exigidos
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-1.5 text-[11px] text-slate-300"
                    >
                      {item.completed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      )}
                      <span className={item.completed ? 'text-slate-100' : 'text-slate-400'}>
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Live Viñeta Preview */}
            <div className="lg:col-span-7 bg-[#131C2E] border border-slate-700 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700">
                <div>
                  <h3 className="font-display font-semibold text-sm text-white">
                    Vista Previa en Vivo de la Viñeta Oficial
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Este cuadro de rotulación se inserta automáticamente al pie de tus láminas A-01 y A-02.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-300 tabular-nums">
                  {activeFormat.name} ({activeFormat.dimensionsLabel})
                </span>
              </div>

              <ArchitecturalTitleBlock
                titleBlock={titleBlock}
                siteContext={siteContext}
              />

              <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>
                  Márgenes configurados: <strong className="text-white">{activeFormat.marginsLabel}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setVinetaStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : 1))}
                  className="font-semibold text-sky-400 hover:underline cursor-pointer"
                >
                  Siguiente bloque ({vinetaStep}/4) →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 2: CUADRO DE SUPERFICIES Y EMPLAZAMIENTO */}
      {activeModule === 'superficies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Structured Surface Table + Lot Parameters */}
          <div className="lg:col-span-7 space-y-5">
            {/* Lot & Setback Inputs */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm text-white">
                  Parámetros del Terreno, Deslindes y Orientación
                </h3>
                <span className="text-xs font-mono tabular-nums text-sky-300 font-semibold">
                  Norte {siteContext.northAngleDeg}° · Rasante {siteContext.rasanteDeg}°
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">Frente terreno (m)</label>
                  <input
                    type="number"
                    min={8}
                    max={80}
                    step={0.5}
                    value={siteContext.lotFrontM}
                    onChange={(e) => {
                      const front = Math.max(8, Number(e.target.value) || 12);
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        lotFrontM: front,
                        lotAreaM2: Number((front * prev.lotDepthM).toFixed(1)),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Fondo terreno (m)</label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    step={0.5}
                    value={siteContext.lotDepthM}
                    onChange={(e) => {
                      const depth = Math.max(10, Number(e.target.value) || 20);
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        lotDepthM: depth,
                        lotAreaM2: Number((prev.lotFrontM * depth).toFixed(1)),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Sup. terreno (m²)</label>
                  <input
                    type="number"
                    min={80}
                    max={10000}
                    step={10}
                    value={siteContext.lotAreaM2}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        lotAreaM2: Math.max(80, Number(e.target.value) || 250),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Antejardín (m)</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={siteContext.frontSetbackM}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        frontSetbackM: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">Distanc. lateral (m)</label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    value={siteContext.sideSetbackM}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        sideSetbackM: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Calle de acceso</label>
                  <input
                    type="text"
                    value={siteContext.streetName}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        streetName: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Rasante OGUC</label>
                  <select
                    value={siteContext.rasanteDeg}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        rasanteDeg: Number(e.target.value) as 60 | 70 | 80,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 font-mono"
                  >
                    <option value={60}>60° (Zona sur)</option>
                    <option value={70}>70° (Zona centro)</option>
                    <option value={80}>80° (Zona norte)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">
                    Orientación Norte ({siteContext.northAngleDeg}°)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={345}
                    step={15}
                    value={siteContext.northAngleDeg}
                    onChange={(e) =>
                      onUpdateSiteContext((prev) => ({
                        ...prev,
                        northAngleDeg: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-sky-400 mt-1.5 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Structured Surface Breakdown Table */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-700">
                <div>
                  <h3 className="font-display font-semibold text-sm text-white">
                    Cuadro Oficial de Superficies y Ocupación (OGUC)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Desglose calculado automáticamente desde la geometría activa de {config.customName}.
                  </p>
                </div>
                <span
                  className={`font-mono text-xs font-semibold ${
                    surfaceSummary.isDfl2Compliant ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {surfaceSummary.isDfl2Compliant
                    ? 'Apto DFL-2 (≤ 140 m²)'
                    : 'Excede 140 m² (Régimen general)'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400 text-left">
                      <th className="py-2 pr-3 font-medium">Concepto de superficie</th>
                      <th className="py-2 pr-3 font-medium">Criterio técnico / normativo</th>
                      <th className="py-2 font-mono text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Superficie del Terreno
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 font-mono tabular-nums">
                        Frente {siteContext.lotFrontM.toFixed(1)} m × Fondo{' '}
                        {siteContext.lotDepthM.toFixed(1)} m
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {surfaceSummary.lotAreaM2.toFixed(1)} m²
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Superficie Construida · Nivel 1
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        Recintos cerrados primer piso ({config.widthM.toFixed(1)}×
                        {config.lengthM.toFixed(1)} m)
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {surfaceSummary.floor1InteriorM2.toFixed(1)} m²
                      </td>
                    </tr>
                    {config.floors === 2 && (
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-white">
                          Superficie Construida · Nivel 2
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          Recintos habitables segundo piso
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                          {surfaceSummary.floor2InteriorM2.toFixed(1)} m²
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Superficie Útil Interior
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        Suma de recintos habitables cerrados (Piso 1{config.floors === 2 ? ' + Piso 2' : ''})
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-sky-300 tabular-nums">
                        {surfaceSummary.interiorUsefulM2.toFixed(1)} m²
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Terrazas / Quincho Cubiertos (50% OGUC)
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 font-mono tabular-nums">
                        {surfaceSummary.terraceQuinchoPhysicalM2.toFixed(1)} m² físicos × 0,50
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {surfaceSummary.terraceQuinchoComputableM2.toFixed(1)} m²
                      </td>
                    </tr>
                    <tr className="bg-[#0D1524]">
                      <td className="py-2.5 pr-3 font-semibold text-white">
                        Superficie Total Edificada (Computable)
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        Útil interior + recintos semicubiertos (Art. 5.1.11 OGUC)
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-white tabular-nums">
                        {surfaceSummary.totalBuiltComputableM2.toFixed(1)} m²
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Áreas Libres y Antejardín
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 font-mono tabular-nums">
                        Incluye franja antejardín de {surfaceSummary.frontSetbackAreaM2.toFixed(1)} m²
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {surfaceSummary.freeAreaM2.toFixed(1)} m²
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-white">
                        Porcentaje de Ocupación de Suelo
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 font-mono tabular-nums">
                        Huella Piso 1 ({surfaceSummary.groundFootprintM2.toFixed(1)} m²) / Terreno
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-sky-300 tabular-nums">
                        {surfaceSummary.occupancyPct.toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        Coeficiente de Constructibilidad
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        Total edificada / Superficie terreno
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {surfaceSummary.constructibilityCoeff.toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: Interactive SVG Plano de Ubicación y Emplazamiento */}
          <div className="lg:col-span-5 bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-sm text-white">
                  Plano Esquemático de Emplazamiento
                </h3>
                <p className="text-xs text-slate-400">
                  Deslindes, antejardín, rasante y silueta edificada en terreno.
                </p>
              </div>
              <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            </div>

            {(() => {
              const svgW = 360;
              const svgH = 380;
              const margin = 48;
              const availW = svgW - margin * 2;
              const availH = svgH - margin * 2 - 26;
              const pxPerM = Math.min(
                availW / Math.max(8, siteContext.lotFrontM),
                availH / Math.max(10, siteContext.lotDepthM)
              );
              const lotPxW = siteContext.lotFrontM * pxPerM;
              const lotPxH = siteContext.lotDepthM * pxPerM;
              const lotX = (svgW - lotPxW) / 2;
              const lotY = 26;
              const setbackFrontPx = Math.min(lotPxH * 0.4, siteContext.frontSetbackM * pxPerM);
              const setbackSidePx = Math.min(lotPxW * 0.28, siteContext.sideSetbackM * pxPerM);
              const housePxW = Math.min(lotPxW - setbackSidePx * 2, config.widthM * pxPerM);
              const housePxH = Math.min(
                lotPxH - setbackFrontPx - 14,
                config.lengthM * pxPerM
              );
              const houseX = lotX + (lotPxW - housePxW) / 2;
              const houseY = lotY + lotPxH - setbackFrontPx - housePxH;

              return (
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-auto border border-slate-700 rounded-lg bg-[#0B1220]"
                >
                  {/* Lot Perimeter (Deslindes) */}
                  <rect
                    x={lotX}
                    y={lotY}
                    width={lotPxW}
                    height={lotPxH}
                    fill="#111B2E"
                    stroke="#E2E8F0"
                    strokeWidth={1.8}
                    strokeDasharray="8 3 2 3"
                  />

                  {/* Antejardín Zone */}
                  <rect
                    x={lotX}
                    y={lotY + lotPxH - setbackFrontPx}
                    width={lotPxW}
                    height={setbackFrontPx}
                    fill="#14532D"
                    fillOpacity={0.38}
                    stroke="#4ADE80"
                    strokeDasharray="3 3"
                    strokeWidth={0.9}
                  />
                  <text
                    x={lotX + lotPxW / 2}
                    y={lotY + lotPxH - setbackFrontPx / 2 + 3}
                    textAnchor="middle"
                    fontSize={8.5}
                    fill="#86EFAC"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Antejardín {siteContext.frontSetbackM.toFixed(1)} m
                  </text>

                  {/* Building Footprint */}
                  <rect
                    x={houseX}
                    y={houseY}
                    width={housePxW}
                    height={housePxH}
                    fill="#38BDF8"
                    fillOpacity={0.22}
                    stroke="#38BDF8"
                    strokeWidth={2}
                  />
                  <text
                    x={houseX + housePxW / 2}
                    y={houseY + housePxH / 2 - 2}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={700}
                    fill="#F8FAFC"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Edificación ({config.floors}P)
                  </text>
                  <text
                    x={houseX + housePxW / 2}
                    y={houseY + housePxH / 2 + 10}
                    textAnchor="middle"
                    fontSize={8}
                    fill="#7DD3FC"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {config.widthM.toFixed(1)}×{config.lengthM.toFixed(1)} m
                  </text>

                  {/* Side Setback Dimension */}
                  <line
                    x1={lotX}
                    y1={houseY + housePxH / 2}
                    x2={houseX}
                    y2={houseY + housePxH / 2}
                    stroke="#F87171"
                    strokeWidth={1.1}
                  />
                  <text
                    x={(lotX + houseX) / 2}
                    y={houseY + housePxH / 2 - 5}
                    textAnchor="middle"
                    fontSize={7.5}
                    fill="#FCA5A5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {siteContext.sideSetbackM.toFixed(1)}m
                  </text>

                  {/* Surrounding Street */}
                  <rect
                    x={16}
                    y={lotY + lotPxH + 6}
                    width={svgW - 32}
                    height={32}
                    fill="#1E293B"
                  />
                  <line
                    x1={22}
                    y1={lotY + lotPxH + 22}
                    x2={svgW - 22}
                    y2={lotY + lotPxH + 22}
                    stroke="#64748B"
                    strokeDasharray="8 6"
                    strokeWidth={1.4}
                  />
                  <text
                    x={svgW / 2}
                    y={lotY + lotPxH + 25}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={600}
                    fill="#F1F5F9"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {siteContext.streetName} (Acceso Vehicular y Peatonal)
                  </text>

                  {/* Lot Outer Labels */}
                  <text
                    x={lotX + lotPxW / 2}
                    y={lotY - 7}
                    textAnchor="middle"
                    fontSize={8.5}
                    fill="#CBD5E1"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Deslinde Fondo · Frente {siteContext.lotFrontM.toFixed(1)} m
                  </text>

                  {/* Rotated North Compass */}
                  <g transform={`translate(${svgW - 32}, 34)`}>
                    <circle cx={0} cy={0} r={14} fill="#0F172A" stroke="#94A3B8" />
                    <g transform={`rotate(${siteContext.northAngleDeg}, 0, 0)`}>
                      <polygon points="0,-10 4,4 0,1 -4,4" fill="#38BDF8" />
                      <text
                        x={0}
                        y={11}
                        textAnchor="middle"
                        fontSize={7}
                        fontWeight={700}
                        fill="#F8FAFC"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        N
                      </text>
                    </g>
                  </g>
                </svg>
              );
            })()}

            <div className="text-[11px] text-slate-300 space-y-1 pt-1">
              <div>
                <strong className="text-white">Evacuación aguas lluvias:</strong> Pendiente mínima terreno{' '}
                <span className="font-mono text-sky-300">{siteContext.stormwaterSlopePct}%</span> hacia jardín/dren.
              </div>
              <div>
                <strong className="text-white">Niveles:</strong> {siteContext.naturalGroundLevel} · Piso terminado{' '}
                <span className="font-mono text-sky-300">
                  +{config.foundation === 'pilotes' ? '0.70' : '0.15'} m
                </span>
                .
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 3: ELEVACIONES FRONTALES, LATERALES, CORTE Y ESCANTILLÓN */}
      {activeModule === 'elevaciones' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#131C2E] border border-slate-700 rounded-xl px-4 py-3">
            <p className="text-xs text-slate-300">
              Visualización integrada de fachadas frontales, laterales, corte longitudinal A-A&apos; y escantillón constructivo con viñeta vinculada.
            </p>
            <button
              type="button"
              onClick={onOpenElevationsTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-[#0D1524] text-xs font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Abrir en visor superior para imprimir A3
            </button>
          </div>

          <ElevationsView
            config={config}
            titleBlock={titleBlock}
            siteContext={siteContext}
          />
        </div>
      )}

      {/* MODULE 4: ESTÁNDAR TÉCNICO DE PLANIMETRÍA (4 PILARES) */}
      {activeModule === 'especificacion' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Pilar 1 */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400 font-semibold">
                Pilar 1 · Emplazamiento y Orientación
              </div>
              <h3 className="font-display font-semibold text-base text-white">
                Norte, Deslindes, Rasantes y Niveles del Predio
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li>
                  <strong className="text-white">Orientación Norte ({siteContext.northAngleDeg}°):</strong>{' '}
                  Indicación gráfica rotada en planta, emplazamiento y viñeta para verificar asoleamiento de dormitorios y estar.
                </li>
                <li>
                  <strong className="text-white">Ubicación y emplazamiento:</strong>{' '}
                  Calles circundantes ({siteContext.streetName}), dimensiones del predio ({siteContext.lotFrontM}×
                  {siteContext.lotDepthM} m), deslindes, antejardín ({siteContext.frontSetbackM} m), distanciamientos y ángulo de rasante ({siteContext.rasanteDeg}°).
                </li>
                <li>
                  <strong className="text-white">Niveles y pendientes:</strong>{' '}
                  Cotas de Terreno Natural ({siteContext.naturalGroundLevel}), Nivel de Piso Terminado (+
                  {config.foundation === 'pilotes' ? '0.70' : '0.15'} m), pendiente de cubierta ({config.roofSlopePct}%) y evacuación pluvial ({siteContext.stormwaterSlopePct}%).
                </li>
              </ul>
            </div>

            {/* Pilar 2 */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                Pilar 2 · Elementos Constructivos y Espaciales
              </div>
              <h3 className="font-display font-semibold text-base text-white">
                Ejes, Muros, Vanos, Circulaciones y Terminaciones
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li>
                  <strong className="text-white">Ejes estructurales / de replanteo:</strong>{' '}
                  Líneas guías con letras (A, B, C...) y números (1, 2, 3...) en círculos cada{' '}
                  <span className="font-mono text-sky-300">1,20 m</span> para trazado en obra.
                </li>
                <li>
                  <strong className="text-white">Muros portantes vs tabiques:</strong>{' '}
                  Diferenciación gráfica por espesor de trazo entre envolvente estructural y tabiquería divisoria interior.
                </li>
                <li>
                  <strong className="text-white">Vanos (puertas y ventanas):</strong>{' '}
                  Ubicación exacta por recinto, ancho/alto, sentido de giro de puertas, códigos (P1, V1...) y alféizares.
                </li>
                <li>
                  <strong className="text-white">Circulaciones verticales, mobiliario y pavimentos:</strong>{' '}
                  Escalera con flecha de subida y peldaños en 2 pisos; mobiliario fijo referencial y especificación de pisos/cielos en zonas húmedas y secas.
                </li>
              </ul>
            </div>

            {/* Pilar 3 */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold">
                Pilar 3 · Vistas y Representaciones Complementarias
              </div>
              <h3 className="font-display font-semibold text-base text-white">
                Plantas, Cortes, Elevaciones y Escantillones
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li>
                  <strong className="text-white">Plantas de arquitectura:</strong>{' '}
                  Corte horizontal normalizado a <span className="font-mono text-sky-300">~1,20 m</span> sobre N.P.T. para mostrar todos los vanos y recintos por nivel.
                </li>
                <li>
                  <strong className="text-white">Cortes / secciones:</strong>{' '}
                  Corte longitudinal A-A&apos; señalando alturas libres ({config.wallHeightM.toFixed(2)} m), estructura de cerchas/vigas y fundaciones.
                </li>
                <li>
                  <strong className="text-white">Elevaciones / fachadas:</strong>{' '}
                  Vistas exteriores frontal y lateral con altura total (+
                  {(
                    (config.foundation === 'pilotes' ? 0.7 : 0.15) +
                    config.wallHeightM * config.floors +
                    config.lengthM * (config.roofSlopePct / 100) * 0.5
                  ).toFixed(2)}{' '}
                  m aprox.), vanos y rasantes.
                </li>
                <li>
                  <strong className="text-white">Detalles constructivos / escantillones:</strong>{' '}
                  Encuentro muro–piso–cubierta a escala <span className="font-mono text-sky-300">1:20</span> con capas térmicas e hídricas.
                </li>
              </ul>
            </div>

            {/* Pilar 4 */}
            <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold">
                Pilar 4 · Acotación, Simbología y Formato de Lámina
              </div>
              <h3 className="font-display font-semibold text-base text-white">
                Escala Humana, Calidad de Línea y Pliegos Normalizados
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li>
                  <strong className="text-white">Cotas, simbología y escala humana:</strong>{' '}
                  Cotas generales y parciales en metros, barra gráfica + escala numérica ({titleBlock.scaleLabel}) y silueta humana de <span className="font-mono text-sky-300">1,75 m</span> en elevaciones y cortes.
                </li>
                <li>
                  <strong className="text-white">Viñeta vinculada:</strong>{' '}
                  Cuadro de rotulación completo ({completedCount}/{checklist.length} campos completos) integrado en cada lámina exportable.
                </li>
              </ul>

              <div className="pt-2 border-t border-slate-700">
                <div className="text-xs font-semibold text-white mb-2">
                  Selector de Formato y Márgenes (Chile / ISO):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(Object.keys(SHEET_FORMATS) as SheetFormatId[]).map((fmtId) => {
                    const fmt = SHEET_FORMATS[fmtId];
                    const active = titleBlock.sheetFormat === fmtId;
                    return (
                      <button
                        key={fmtId}
                        type="button"
                        onClick={() =>
                          onUpdateTitleBlock((prev) => ({ ...prev, sheetFormat: fmtId }))
                        }
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-950/70 text-sky-100'
                            : 'border-slate-700 bg-[#0D1524] text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <div className="font-mono text-xs font-semibold">
                          {fmt.dimensionsLabel}
                        </div>
                        <div className="text-[11px] font-medium mt-0.5">{fmt.name}</div>
                        <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                          {fmt.usageChile}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
