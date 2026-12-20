import {auth} from '../lib/firebase';
import React, { useRef, useState } from 'react';
import { Sparkles, Upload, X, Loader2, ArrowRight } from 'lucide-react';
import type { HouseConfig } from '../types/architecture';

interface AiPlanPromptBarProps {
  config: HouseConfig;
  onApplyConfig: (nextConfig: HouseConfig, summary: string) => void;
}

export const AiPlanPromptBar: React.FC<AiPlanPromptBarProps> = ({
  config,
  onApplyConfig,
}) => {
  const [instruction, setInstruction] = useState('');
  const [sketchPreview, setSketchPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('La foto del croquis debe pesar menos de 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSketchPreview(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() && !sketchPreview) return;

    setLoading(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const res = await fetch('/api/ai/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(auth.currentUser ? {Authorization:'Bearer '+await auth.currentUser.getIdToken()} : {}) },
        body: JSON.stringify({
          instruction: instruction.trim(),
          sketchDataUrl: sketchPreview,
          currentConfig: config,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No pudimos generar el plano con IA.');
      }
      onApplyConfig(data.config, data.summary);
      setFeedback(data.summary);
      setInstruction('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar el plano.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#131C2E] border border-slate-700 rounded-xl p-4 space-y-3 no-print">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <span className="font-display font-semibold text-sm text-white">
            Modificar plano · Cambios básicos sin sesión o IA con Google
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            'Casa 2 pisos, 3 dormitorios en SIP con quincho',
            'Agranda el frente a 10,8 m y techo a dos aguas',
            'Cabaña 1 dormitorio madera natural en Zona 6',
          ].map((presetText) => (
            <button
              key={presetText}
              type="button"
              onClick={() => setInstruction(presetText)}
              className="px-2.5 py-1 rounded-md bg-[#0D1524] border border-slate-700 hover:border-sky-400 text-xs text-slate-200 cursor-pointer transition-colors"
            >
              {presetText}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          {sketchPreview ? 'Cambiar croquis' : 'Subir croquis'}
        </button>

        <input
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Describe tu casa o pide un cambio al plano (ej. 'agrega baño en suite y terraza en Panel SIP')..."
          className="flex-1 px-3.5 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
        />

        <button
          type="submit"
          disabled={loading || (!instruction.trim() && !sketchPreview)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Interpretando plano...
            </>
          ) : (
            <>
              Aplicar al plano
              <ArrowRight className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </form>

      {sketchPreview && (
        <div className="flex items-center gap-3 p-2 rounded-lg bg-[#0D1524] border border-slate-700">
          <img
            src={sketchPreview}
            alt="Croquis cargado"
            className="w-16 h-12 object-cover rounded border border-slate-600"
          />
          <span className="text-xs text-slate-200 flex-1">
            Croquis listo para lectura geométrica y conversión a plano modular.
          </span>
          <button
            type="button"
            onClick={() => setSketchPreview(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Quitar croquis"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedback && (
        <div className="text-xs text-emerald-200 bg-emerald-950/70 border border-emerald-700 rounded-lg px-3 py-2">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="text-xs text-rose-200 bg-rose-950/70 border border-rose-700 rounded-lg px-3 py-2">
          {errorMsg}
        </div>
      )}
    </div>
  );
};
