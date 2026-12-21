import React, { useState } from 'react';
import { ChevronDown, Send, CheckCircle2, ArrowRight } from 'lucide-react';
import { FAQ_ITEMS, QUOTE_PLANS, SYSTEM_DETAILS } from '../data/catalog';
import { formatClp } from '../utils/architectureEngine';
import type {
  ConstructionSystem,
  HouseConfig,
  QuotePlan,
  UserProfileType,
} from '../types/architecture';

interface GuidesAndConsultasProps {
  config: HouseConfig;
  onSelectSystem: (sys: ConstructionSystem) => void;
  onSelectPlanForCheckout: (planId: QuotePlan['id']) => void;
}

export const GuidesAndConsultas: React.FC<GuidesAndConsultasProps> = ({
  config,
  onSelectSystem,
  onSelectPlanForCheckout,
}) => {
  const [annualEmpresa, setAnnualEmpresa] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const [contactName, setContactName] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [contactProfile, setContactProfile] = useState<UserProfileType>('persona');
  const [contactMsg, setContactMsg] = useState('');
  const [includePlanLink, setIncludePlanLink] = useState(true);
  const [sendingContact, setSendingContact] = useState(false);
  const [contactError,setContactError] = useState(false);
  const [contactSentId, setContactSentId] = useState<string | null>(null);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactChannel.trim() || !contactMsg.trim()) return;
    setSendingContact(true);
    setContactError(false); setContactSentId(null);
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName.trim(),
          contact: contactChannel.trim(),
          profileType: contactProfile,
          message: contactMsg.trim(),
          designSummary: includePlanLink
            ? `${config.customName} · ${config.widthM}x${config.lengthM}m · ${config.system}`
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      if (res.ok) {
        setContactSentId(data.inquiryId);
        setContactMsg('');
      }
    } catch { setContactError(true); } finally {
      setSendingContact(false);
    }
  };

  const mainPlans = QUOTE_PLANS.filter((p) => p.id !== 'reserva_kit');

  return (
    <div className="space-y-16 py-8 no-print">
      {/* Guías de Sistemas Constructivos */}
      <section id="guias" className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div className="max-w-2xl mb-8">
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Guías de Sistemas Constructivos en Chile
          </h2>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">
            Compara tabiquería de madera impregnada, panel SIP (1,22 m) y Metalcon estructural en el mismo proyecto. Haz clic en un sistema para aplicarlo inmediatamente a tu casa en 3D.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(['madera', 'sip', 'metalcon'] as ConstructionSystem[]).map((sysKey) => {
            const sys = SYSTEM_DETAILS[sysKey];
            const isSelected = config.system === sysKey;
            return (
              <div
                key={sys.id}
                className={`bg-[#131C2E] border rounded-xl overflow-hidden flex flex-col transition-all ${
                  isSelected
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-700 hover:border-slate-500'
                }`}
              >
                <div className="aspect-[4/3] bg-[#0D1524] overflow-hidden">
                  <img
                    src={sys.image}
                    alt={sys.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                      <span>Módulo {sys.moduleM.toFixed(2)} m</span>
                      <span className="font-mono tabular-nums font-semibold text-sky-300">
                        Desde {formatClp(sys.basePricePerM2Clp)}/m²
                      </span>
                    </div>
                    <h3 className="font-display font-semibold text-base text-white mt-1.5">
                      {sys.name}
                    </h3>
                    <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                      {sys.description}
                    </p>
                    <ul className="mt-3 space-y-1 text-xs text-slate-200">
                      {sys.pros.map((pro) => (
                        <li key={pro} className="flex items-center gap-1.5">
                          <span className="text-emerald-300 font-bold">·</span>
                          {pro}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSystem(sysKey)}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                        : 'bg-slate-100 text-slate-950 hover:bg-white'
                    }`}
                  >
                    {isSelected ? 'Sistema activo en tu diseño' : `Aplicar ${sys.shortName} al modelo`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Planes y Pasarela */}
      <section id="planes" className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
              Planes para Personas, Constructoras y Arquitectos
            </h2>
            <p className="text-sm text-slate-300 mt-1.5">
              Precios netos más IVA. Enviar una solicitud no genera cargos ni activa el servicio.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#131C2E] border border-slate-700 rounded-lg">
            <button
              type="button"
              onClick={() => setAnnualEmpresa(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                !annualEmpresa ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Pago mensual / único
            </button>
            <button
              type="button"
              onClick={() => setAnnualEmpresa(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                annualEmpresa ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Anual Empresa (2 meses gratis)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {mainPlans.map((plan) => {
            const isEmpresa = plan.id === 'empresa' || plan.id === 'empresa_plus';
            const displayPrice =
              annualEmpresa && isEmpresa ? plan.priceNetClp * 10 : plan.priceNetClp;
            return (
              <div
                key={plan.id}
                className={`bg-[#131C2E] border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                  plan.id === 'pro'
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-sky-300 font-medium">
                    <span>{plan.badge || 'Plan'}</span>
                  </div>
                  <h3 className="font-display font-bold text-base text-white mt-1">
                    {plan.name}
                  </h3>
                  <div className="mt-2 font-mono font-bold text-2xl text-white tabular-nums">
                    {displayPrice === 0 ? '$0' : formatClp(displayPrice)}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {displayPrice === 0
                      ? 'Gratis para personas'
                      : annualEmpresa && isEmpresa
                      ? '+ IVA / año (2 meses gratis)'
                      : plan.id === 'pack_inicia'
                      ? '+ IVA · Pago único'
                      : plan.id === 'un_plano'
                      ? '+ IVA / 14 días'
                      : '+ IVA / mes'}
                  </div>

                  <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                    {plan.description}
                  </p>

                  <ul className="mt-4 space-y-1.5 text-xs text-slate-200">
                    {plan.includes.map((inc) => (
                      <li key={inc} className="flex items-start gap-1.5">
                        <span className="text-sky-300 font-bold">·</span>
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlanForCheckout(plan.id)}
                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    plan.id === 'pro'
                      ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                      : 'bg-slate-100 text-slate-950 hover:bg-white'
                  }`}
                >
                  Solicitar plan
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Ayuda y Consultas Directas */}
      <section id="consultas" className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Preguntas Frecuentes */}
          <div className="lg:col-span-6 space-y-3">
            <h2 className="font-display font-bold text-2xl text-white mb-4">
              Ayuda y Preguntas Frecuentes
            </h2>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="bg-[#131C2E] border border-slate-700 rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-[#19243A] transition-colors"
                  >
                    <span className="font-display font-semibold text-sm text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-300 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs text-slate-200 leading-relaxed border-t border-slate-700/80 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Formulario Directo con Constructora / Equipo */}
          <div className="lg:col-span-6">
            <form
              onSubmit={handleContactSubmit}
              className="bg-[#131C2E] border border-slate-700 rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-2xl text-white">
                  Enviar una consulta a la oficina
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  ¿Necesitas asesoría directa sobre despacho de kits prefabricados, factibilidad de terreno o convenios Empresa? Escríbenos aquí.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Tu nombre"
                  className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <input
                  type="text"
                  required
                  value={contactChannel}
                  onChange={(e) => setContactChannel(e.target.value)}
                  placeholder="Teléfono o correo"
                  className="px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <select
                value={contactProfile}
                onChange={(e) => setContactProfile(e.target.value as UserProfileType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm bg-[#0D1524] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="persona">Persona que quiere construir</option>
                <option value="constructora">Constructora / Fábrica de casas</option>
                <option value="arquitecto">Arquitecto / Dibujante</option>
              </select>
              <textarea
                rows={4}
                required
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder="Cuéntanos sobre tu proyecto, comuna de destino o requerimiento..."
                className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePlanLink}
                    onChange={(e) => setIncludePlanLink(e.target.checked)}
                    className="accent-sky-400"
                  />
                  Adjuntar resumen de mi diseño actual
                </label>
                <button
                  type="submit"
                  disabled={sendingContact}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingContact ? 'Enviando...' : 'Enviar consulta'}
                </button>
              </div>
              {contactError && <p role="alert">No se pudo guardar la consulta. Revisa los datos e intenta nuevamente.</p>}
              {contactSentId && (
                <div className="flex items-center gap-2 text-xs text-emerald-200 bg-emerald-950/70 border border-emerald-700 rounded-lg p-3">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
                  Consulta registrada ({contactSentId}). Te responderemos a la brevedad.
                </div>
              )}
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
