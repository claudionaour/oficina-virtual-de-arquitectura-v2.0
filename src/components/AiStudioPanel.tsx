import {auth} from '../lib/firebase';
import React, { useState } from 'react';
import {
  Image as ImageIcon,
  Wand2,
  Download,
  Loader2,
  RefreshCw,
  Compass,
  Home,
  Armchair,
  Sparkles,
} from 'lucide-react';
import {
  CLADDING_FINISHES,
  ENERGY_EFFICIENCY_OPTIONS,
  RAINFALL_OPTIONS,
  SOIL_TYPE_OPTIONS,
  SYSTEM_DETAILS,
  TERRAIN_SLOPE_OPTIONS,
  THERMAL_ZONES,
  WIND_EXPOSURE_OPTIONS,
} from '../data/catalog';
import { getAllPlacedWindows } from '../utils/architectureEngine';
import type { HouseConfig, RoomSpec } from '../types/architecture';

export type RenderMode = 'render_exterior' | 'render_interior' | 'plano_ilustrado';

interface AiStudioPanelProps {
  config: HouseConfig;
  rooms: RoomSpec[];
}

interface GeneratedRenderItem {
  id: string;
  mode: RenderMode;
  imageUrl: string;
  promptNote: string;
  createdAt: string;
}

const RENDER_MODE_META: Record<
  RenderMode,
  { label: string; subtitle: string; icon: React.FC<{ className?: string }> }
> = {
  render_exterior: {
    label: 'Render Exterior 3D',
    subtitle: 'Fotografía arquitectónica fotorrealista de tu casa en su entorno chileno',
    icon: Home,
  },
  render_interior: {
    label: 'Render Interior',
    subtitle: 'Vista interior del estar-comedor con ventanales y estructura del techo',
    icon: Armchair,
  },
  plano_ilustrado: {
    label: 'Imagen de Plano Ilustrado',
    subtitle: 'Planta arquitectónica renderizada con texturas, sombras y mobiliario',
    icon: Compass,
  },
};

export const AiStudioPanel: React.FC<AiStudioPanelProps> = ({ config, rooms }) => {
  const [mode, setMode] = useState<RenderMode>('render_exterior');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1'>('16:9');
  const [imageSize, setImageSize] = useState<'1K' | '2K'>('1K');
  const [customAtmosphere, setCustomAtmosphere] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedRenderItem[]>([]);
  const [activeRenderId, setActiveRenderId] = useState<string | null>(null);

  const activeRender = gallery.find((g) => g.id === activeRenderId) ?? gallery[0] ?? null;

  const finish =
    CLADDING_FINISHES.find((f) => f.id === config.claddingId) ?? CLADDING_FINISHES[0];
  const thermal =
    THERMAL_ZONES.find((z) => z.zone === config.thermalZone) ?? THERMAL_ZONES[2];
  const slopeOpt = TERRAIN_SLOPE_OPTIONS[config.terrainSlope ?? 'plano'];
  const soilOpt = SOIL_TYPE_OPTIONS[config.soilType ?? 'arcilloso'];
  const rainfallOpt = RAINFALL_OPTIONS[config.rainfall ?? 'media'];
  const windOpt = WIND_EXPOSURE_OPTIONS[config.windExposure ?? 'interior'];
  const energyOpt = ENERGY_EFFICIENCY_OPTIONS[config.energyEfficiency ?? 'estandar'];
  const totalWindows = getAllPlacedWindows(rooms, config).length;

  const handleGenerate = async (isEdit = false, overrideMode?: RenderMode) => {
    const targetMode = overrideMode ?? mode;
    if (overrideMode && overrideMode !== mode) {
      setMode(overrideMode);
    }

    setErrorMsg(null);
    setGenerating(true);

    try {
      const response = await fetch('/api/ai/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(auth.currentUser ? {Authorization:'Bearer '+await auth.currentUser.getIdToken()} : {}) },
        body: JSON.stringify({
          mode: targetMode,
          aspectRatio,
          imageSize,
          customAtmosphere: customAtmosphere.trim(),
          editInstruction: isEdit ? editPrompt.trim() : undefined,
          sourceImageDataUrl: isEdit && activeRender ? activeRender.imageUrl : undefined,
          config,
          rooms,
          totalWindows,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar el renderizado arquitectónico.');
      }

      const item: GeneratedRenderItem = {
        id: `rnd-${Date.now()}`,
        mode: targetMode,
        imageUrl: data.imageUrl,
        promptNote: isEdit
          ? `Edición: ${editPrompt.trim()}`
          : `${RENDER_MODE_META[targetMode].label} · ${SYSTEM_DETAILS[config.system].shortName} · ${finish.name}`,
        createdAt: new Date().toLocaleTimeString('es-CL', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setGallery((prev) => [item, ...prev]);
      setActiveRenderId(item.id);
      if (isEdit) setEditPrompt('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al generar la imagen arquitectónica.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700">
        <div>
          <h3 className="font-display font-semibold text-base text-white">
            Renderizados e Imágenes del Plano con Gemini IA
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            {config.customName} · {config.widthM.toFixed(1)}×{config.lengthM.toFixed(1)} m · {totalWindows} ventanas
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300">
          <span>Resolución</span>
          <select
            value={imageSize}
            onChange={(e) => setImageSize(e.target.value as '1K' | '2K')}
            className="px-2 py-1 rounded-md border border-slate-600 bg-[#0D1524] text-slate-100"
          >
            <option value="1K">1K Estándar</option>
            <option value="2K">2K Alta Definición</option>
          </select>
          <select
            value={aspectRatio}
            onChange={(e) => setAspectRatio(e.target.value as '16:9' | '4:3' | '1:1')}
            className="px-2 py-1 rounded-md border border-slate-600 bg-[#0D1524] text-slate-100"
          >
            <option value="16:9">16:9 Panorámico</option>
            <option value="4:3">4:3 Lámina</option>
            <option value="1:1">1:1 Cuadrado</option>
          </select>
          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate(false, 'render_exterior')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-950 font-sans text-xs font-semibold hover:bg-white transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {generating && mode === 'render_exterior' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            )}
            Render Fotorrealista (Gemini)
          </button>
        </div>
      </div>

      {/* Active Architectural Context Fed Into Gemini */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 bg-[#0D1524] border border-slate-700 rounded-lg p-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Sistema constructivo
          </div>
          <div className="text-xs font-semibold text-white mt-0.5 truncate">
            {SYSTEM_DETAILS[config.system].shortName}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Revestimiento
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="w-2.5 h-2.5 rounded-sm border border-slate-400 shrink-0"
              style={{ backgroundColor: finish.wallHex }}
            />
            <span className="text-xs font-semibold text-white truncate">{finish.name}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Entorno y clima
          </div>
          <div className="text-xs font-semibold text-white mt-0.5 truncate">
            {thermal.cities.split(',')[0]} · {windOpt.name} · Lluvia {rainfallOpt.name.toLowerCase()}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Terreno y eficiencia
          </div>
          <div className="text-xs font-semibold text-white mt-0.5 truncate">
            {slopeOpt.name} / {soilOpt.name} · {energyOpt.name}
          </div>
        </div>
      </div>

      {/* Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {(['render_exterior', 'render_interior', 'plano_ilustrado'] as RenderMode[]).map(
          (m) => {
            const meta = RENDER_MODE_META[m];
            const Icon = meta.icon;
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-950/60 ring-1 ring-sky-400'
                    : 'border-slate-700 hover:border-slate-500 bg-[#0D1524]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>{meta.label}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {meta.subtitle}
                </p>
              </button>
            );
          }
        )}
      </div>

      {/* Prompt & Generate Controls */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={customAtmosphere}
          onChange={(e) => setCustomAtmosphere(e.target.value)}
          placeholder={
            mode === 'plano_ilustrado'
              ? 'Opcional: piso de madera roble claro, vegetación en terraza, estilo acuarela técnica...'
              : 'Opcional: entorno bosque nativo sur de Chile, atardecer, terraza con fogón...'
          }
          className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
        />
        <button
          type="button"
          disabled={generating}
          onClick={() => handleGenerate(false)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generando con Gemini...
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              {mode === 'render_exterior'
                ? 'Generar render fotorrealista'
                : mode === 'render_interior'
                  ? 'Generar render interior'
                  : 'Generar imagen del plano'}
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Viewport Display */}
      {activeRender ? (
        <div className="space-y-3">
          <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black">
            <img
              src={activeRender.imageUrl}
              alt={activeRender.promptNote}
              className="w-full max-h-[480px] object-contain mx-auto bg-black"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0D1524] border-t border-slate-700">
              <div className="text-xs text-slate-200">
                <span className="font-semibold text-white">{activeRender.promptNote}</span>
                <span className="text-slate-400 ml-2 font-mono">{activeRender.createdAt}</span>
              </div>
              <a
                href={activeRender.imageUrl}
                download={`${config.modelId}_${activeRender.mode}.png`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar imagen
              </a>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editPrompt.trim()) handleGenerate(true);
            }}
            className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-[#0D1524] border border-slate-700"
          >
            <input
              type="text"
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              placeholder="Editar esta imagen (ej. 'cambia el cielo a atardecer cordillerano', 'agrega muebles de terraza')..."
              className="flex-1 px-3 py-2 rounded-lg border border-slate-600 text-xs bg-[#131C2E] text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <button
              type="submit"
              disabled={generating || !editPrompt.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Editar renderizado
            </button>
          </form>

          {gallery.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {gallery.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveRenderId(item.id)}
                  className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    item.id === activeRender.id
                      ? 'border-sky-400'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.promptNote}
                    className="w-24 h-16 object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="border border-dashed border-slate-600 rounded-xl p-10 text-center bg-[#0D1524]">
          <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
          <p className="font-display font-semibold text-sm text-white">
            Genera una imagen fotorrealista de tu diseño actual con Gemini
          </p>
          <p className="text-xs text-slate-300 mt-1 max-w-lg mx-auto">
            Toma tus medidas ({config.widthM.toFixed(1)}×{config.lengthM.toFixed(1)} m, {totalWindows} ventanas), sistema ({SYSTEM_DETAILS[config.system].shortName}), revestimiento ({finish.name}) y entorno ({thermal.cities.split(',')[0]}, {slopeOpt.name.toLowerCase()}, viento {windOpt.name.toLowerCase()}).
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(false, 'render_exterior')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando render fotorrealista...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generar render fotorrealista con Gemini
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
