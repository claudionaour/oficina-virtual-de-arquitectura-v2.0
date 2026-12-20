import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  CreditCard,
  Building2,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  MessageCircle,
  Loader2,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QUOTE_PLANS, SYSTEM_DETAILS, CLADDING_FINISHES } from '../data/catalog';
import { isSuperAdminUser, PLAN_QUOTAS } from '../lib/firebase';
import {
  activatePaidPlanWithReceipt,
  canUserCreateProject,
  createPlanGatedProject,
} from '../services/firestoreService';
import { formatClp } from '../utils/architectureEngine';
import type {
  HouseConfig,
  PaymentMethod,
  QuoteCalculation,
  QuotePlan,
  QuoteRequestRecord,
  UserAccountProfile,
  UserPrivatePii,
  UserProfileType,
} from '../types/architecture';

interface QuotePaymentModalProps {
  isOpen: boolean;
  initialPlanId?: QuotePlan['id'];
  config: HouseConfig;
  quote: QuoteCalculation;
  currentUser?: User | null;
  userProfile?: UserAccountProfile | null;
  userPii?: UserPrivatePii | null;
  onOpenAuthModal?: () => void;
  onPaymentActivated?: (createdProjectId?: string) => void;
  onPlanChange?: (planId: QuotePlan['id']) => void;
  onClose: () => void;
  onQuoteCreated: (record: QuoteRequestRecord) => void;
}

export const QuotePaymentModal: React.FC<QuotePaymentModalProps> = ({
  isOpen,
  initialPlanId = 'pack_inicia',
  config,
  quote,
  currentUser = null,
  userProfile = null,
  userPii = null,
  onOpenAuthModal,
  onPaymentActivated,
  onPlanChange,
  onClose,
  onQuoteCreated,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedPlanId, setSelectedPlanId] = useState<QuotePlan['id']>(initialPlanId);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantRut, setApplicantRut] = useState('');
  const [commune, setCommune] = useState('');
  const [profileType, setProfileType] = useState<UserProfileType>('persona');
  const [notes, setNotes] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('flow_webpay');
  const [cardLast4, setCardLast4] = useState('4532');
  const [cardHolder, setCardHolder] = useState('');
  const [installments, setInstallments] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<QuoteRequestRecord | null>(null);
  const [activatedProjectId, setActivatedProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlanId(initialPlanId);
      setPaymentMethod('flow_webpay');
      setStep(1);
      setErrorMsg(null);
      setCreatedOrder(null);
      setActivatedProjectId(null);
      if (userProfile?.displayName || currentUser?.displayName) {
        setApplicantName((prev) => prev || userProfile?.displayName || currentUser?.displayName || '');
      }
      if (userPii?.email || currentUser?.email) {
        setApplicantEmail((prev) => prev || userPii?.email || currentUser?.email || '');
      }
      if (userPii?.phone) {
        setApplicantPhone((prev) => prev || userPii.phone || '');
      }
      if (userPii?.rut) {
        setApplicantRut((prev) => prev || userPii.rut || '');
      }
      if (userPii?.commune) {
        setCommune((prev) => prev || userPii.commune || '');
      }
      if (userProfile?.profileType) {
        setProfileType(userProfile.profileType);
      }
    }
  }, [isOpen, initialPlanId, currentUser, userProfile, userPii]);

  if (!isOpen) return null;

  const selectedPlan =
    QUOTE_PLANS.find((p) => p.id === selectedPlanId) ?? QUOTE_PLANS[0];
  const finish =
    CLADDING_FINISHES.find((f) => f.id === config.claddingId) ?? CLADDING_FINISHES[0];

  const planNet = selectedPlan.priceNetClp;
  const planIva = Math.round(planNet * 0.19);
  const planTotal = planNet + planIva;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const effectiveMethod: PaymentMethod =
        planTotal === 0 ? 'solicitud_gratuita' : paymentMethod;

      const response = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan.id,
          applicantName: applicantName.trim(),
          applicantEmail: applicantEmail.trim(),
          applicantPhone: applicantPhone.trim(),
          applicantRut: applicantRut.trim(),
          commune: commune.trim(),
          profileType,
          notes: notes.trim(),
          paymentMethod: effectiveMethod,
          paymentDetails: {
            cardLast4: cardLast4 || '0000',
            installments,
          },
          config,
          totalAreaM2: quote.interiorAreaM2,
          projectEstimateClp: quote.totalWithIvaClp,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No pudimos procesar tu solicitud.');
      }

      setCreatedOrder(data.quote);
      onQuoteCreated(data.quote);

      let syncedProjectId: string | undefined;
      if (currentUser && userProfile) {
        const isSuper = isSuperAdminUser(currentUser);
        if (!isSuper && planTotal > 0 && (effectiveMethod === 'flow_webpay' || effectiveMethod === 'khipu_transferencia')) {
          const paymentRec = await activatePaidPlanWithReceipt({
            user: currentUser,
            plan: selectedPlan,
            paymentMethod: effectiveMethod,
            transactionCode: data.quote.transactionCode,
            paidAmountClp: planTotal,
          });
          const upgradedProfile: UserAccountProfile = {
            ...userProfile,
            activePlanId: selectedPlan.id,
            paymentStatus: 'pagado',
            maxProjects: PLAN_QUOTAS[selectedPlan.id] ?? 1,
            lastPaymentId: paymentRec.id,
          };
          if (canUserCreateProject(currentUser, upgradedProfile).allowed) {
            const proj = await createPlanGatedProject({
              user: currentUser,
              profile: upgradedProfile,
              config,
              totalAreaM2: quote.interiorAreaM2,
              projectEstimateClp: quote.totalWithIvaClp,
              commune: commune.trim() || 'Chile',
              status: 'Pagada · En revisión técnica',
            });
            syncedProjectId = proj.id;
            setActivatedProjectId(proj.id);
          }
        } else if (isSuper) {
          const proj = await createPlanGatedProject({
            user: currentUser,
            profile: userProfile,
            config,
            totalAreaM2: quote.interiorAreaM2,
            projectEstimateClp: quote.totalWithIvaClp,
            commune: commune.trim() || 'Chile',
            status: 'Pagada · En revisión técnica',
          });
          syncedProjectId = proj.id;
          setActivatedProjectId(proj.id);
        }
        onPaymentActivated?.(syncedProjectId);
      }

      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error de conexión con la pasarela.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep(1);
    setErrorMsg(null);
    setCreatedOrder(null);
    onClose();
  };

  const whatsappHref = createdOrder
    ? `https://wa.me/56900000000?text=${encodeURIComponent(
        `Hola Oficina Virtual de Arquitectura, envío mi solicitud ${createdOrder.id} (${createdOrder.planName}). Proyecto: ${config.customName} · ${quote.interiorAreaM2.toFixed(
          1
        )} m² · Sistema ${SYSTEM_DETAILS[config.system].shortName} · Comuna ${createdOrder.commune}.`
      )}`
    : '#';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Pasarela de pagos y solicitud de cotización"
    >
      <div className="bg-[#131C2E] border border-slate-700 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-auto text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 bg-[#0D1524]">
          <div>
            <h2 className="font-display font-bold text-lg text-white">
              {step === 4
                ? 'Solicitud y Pago Confirmados'
                : 'Gestión de Cotización y Pasarela de Pago'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {config.customName} · {quote.interiorAreaM2.toFixed(1)} m² ·{' '}
              {SYSTEM_DETAILS[config.system].shortName} · {finish.name}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        {step < 4 && (
          <div className="grid grid-cols-3 border-b border-slate-700 bg-[#0D1524] text-xs font-medium">
            {[
              [1, '1. Modalidad y Plan'],
              [2, '2. Datos y Terreno'],
              [3, '3. Pago Integrado'],
            ].map(([idx, label]) => (
              <div
                key={idx}
                className={`py-2.5 px-4 text-center border-b-2 transition-colors ${
                  step === idx
                    ? 'border-sky-400 text-sky-300 bg-[#131C2E] font-semibold'
                    : step > Number(idx)
                    ? 'border-emerald-400 text-emerald-300'
                    : 'border-transparent text-slate-400'
                }`}
              >
                {label}
              </div>
            ))}
          </div>
        )}

        <div className="p-6 max-h-[76vh] overflow-y-auto">
          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {step < 4 && !currentUser && onOpenAuthModal && (
            <div className="mb-4 p-3.5 rounded-xl bg-sky-950/50 border border-sky-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-sky-100">
                <strong className="text-white">Vincula tu cuenta de usuario:</strong> Inicia sesión antes de pagar para activar automáticamente tus cupos de proyectos en <strong className="text-white">Mis Proyectos</strong>.
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuthModal();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-400 text-slate-950 font-semibold hover:bg-sky-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Ingresar / Crear cuenta
              </button>
            </div>
          )}

          {/* STEP 1: Choose Plan / Service */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUOTE_PLANS.map((plan) => {
                  const active = selectedPlanId === plan.id;
                  const net = plan.priceNetClp;
                  const total = net + Math.round(net * 0.19);
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        onPlanChange?.(plan.id);
                      }}
                      className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-950/50 ring-1 ring-sky-400'
                          : 'border-slate-700 hover:border-slate-500 bg-[#0D1524]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display font-semibold text-sm text-white">
                          {plan.name}
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-sky-300">
                          {net === 0 ? '$0' : `${formatClp(net)} + IVA`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                        {plan.description}
                      </p>
                      <div className="mt-2.5 pt-2 border-t border-slate-700/80 text-[11px] font-mono tabular-nums text-slate-300">
                        {net === 0 ? 'Sin cobro en pasarela' : `Total con IVA: ${formatClp(total)}`}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-xl bg-[#0D1524] border border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-300">
                    Presupuesto referencial de tu casa configurada
                  </div>
                  <div className="font-mono font-bold text-base text-white tabular-nums">
                    {formatClp(quote.totalWithIvaClp)} (IVA incluido · ≈ {quote.estimatedUf} UF)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer"
                >
                  Continuar a datos
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Applicant & Site Info */}
          {step === 2 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!applicantName.trim() || !applicantEmail.trim() || !applicantPhone.trim() || !commune.trim()) {
                  setErrorMsg('Completa nombre, correo, teléfono y comuna del terreno.');
                  return;
                }
                if (!acceptedTerms) {
                  setErrorMsg('Debes aceptar los términos de uso y condiciones de retracto.');
                  return;
                }
                setErrorMsg(null);
                setStep(3);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="Ej. Camila Rojas Pérez"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    RUT (Opcional para boleta/factura)
                  </label>
                  <input
                    type="text"
                    value={applicantRut}
                    onChange={(e) => setApplicantRut(e.target.value)}
                    placeholder="12.345.678-9"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={applicantEmail}
                    onChange={(e) => setApplicantEmail(e.target.value)}
                    placeholder="correo@ejemplo.cl"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    placeholder="+56 9 8765 4321"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Comuna y Región del proyecto *
                  </label>
                  <input
                    type="text"
                    required
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    placeholder="Ej. Puerto Varas, Los Lagos"
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Perfil de solicitante
                  </label>
                  <select
                    value={profileType}
                    onChange={(e) => setProfileType(e.target.value as UserProfileType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm bg-[#0D1524] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  >
                    <option value="persona">Persona que quiere construir</option>
                    <option value="constructora">Constructora o fábrica de casas</option>
                    <option value="arquitecto">Arquitecto o dibujante</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1">
                  Comentarios sobre terreno, acceso o terminaciones
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Terreno con pendiente suave, requiere despacho de kit SIP a parcela..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-600 bg-[#0D1524] text-slate-100 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#0D1524] border border-slate-700 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600 accent-sky-400"
                />
                <span>
                  Acepto las condiciones del plan <strong className="text-white">{selectedPlan.name}</strong> (sin renovación automática) y declaro conocer el derecho a retracto de 10 días según los términos de uso de Claudio Naour SpA.
                </span>
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Volver
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer"
                >
                  Ir a Pasarela de Pago
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Integrated Payment Gateway */}
          {step === 3 && (
            <form onSubmit={handleSubmitOrder} className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-100 text-slate-950 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-600 font-medium">
                    Servicio seleccionado · {selectedPlan.name}
                  </div>
                  <div className="font-display font-semibold text-base mt-0.5">
                    {config.customName} ({quote.interiorAreaM2.toFixed(1)} m²)
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-700">
                    Neto {formatClp(planNet)} + IVA {formatClp(planIva)}
                  </div>
                  <div className="text-xl font-bold">{formatClp(planTotal)}</div>
                </div>
              </div>

              {planTotal === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700 text-sm text-emerald-200">
                  Esta modalidad es <strong>gratuita ($0)</strong>. Al confirmar se registrará tu solicitud de cotización y recibirás tu código de seguimiento al instante.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-slate-200">
                    Selecciona medio de pago integrado (Flow Chile)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('flow_webpay')}
                      className={`p-3.5 rounded-xl border text-left flex items-start gap-3 cursor-pointer transition-colors ${
                        paymentMethod === 'flow_webpay'
                          ? 'border-sky-400 bg-sky-950/50'
                          : 'border-slate-700 bg-[#0D1524] hover:border-slate-500'
                      }`}
                    >
                      <CreditCard className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Flow · Webpay Plus
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">
                          Tarjetas Débito Redcompra, Crédito hasta 12 cuotas
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('khipu_transferencia')}
                      className={`p-3.5 rounded-xl border text-left flex items-start gap-3 cursor-pointer transition-colors ${
                        paymentMethod === 'khipu_transferencia'
                          ? 'border-sky-400 bg-sky-950/50'
                          : 'border-slate-700 bg-[#0D1524] hover:border-slate-500'
                      }`}
                    >
                      <Building2 className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Transferencia Khipu
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">
                          Conciliación inmediata con bancos chilenos
                        </div>
                      </div>
                    </button>
                  </div>

                  {paymentMethod === 'flow_webpay' ? (
                    <div className="p-4 rounded-xl border border-slate-700 bg-[#0D1524] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-200 mb-1">
                            Titular de la tarjeta
                          </label>
                          <input
                            type="text"
                            required
                            value={cardHolder || applicantName}
                            onChange={(e) => setCardHolder(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm bg-[#131C2E] text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1">
                            Cuotas
                          </label>
                          <select
                            value={installments}
                            onChange={(e) => setInstallments(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm bg-[#131C2E] text-white"
                          >
                            <option value="1">Débito / 1 cuota</option>
                            <option value="3">3 cuotas sin interés</option>
                            <option value="6">6 cuotas sin interés</option>
                            <option value="12">12 cuotas</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <label className="block text-xs font-medium text-slate-200 mb-1">
                            Últimos 4 dígitos tarjeta de prueba
                          </label>
                          <input
                            type="text"
                            maxLength={4}
                            value={cardLast4}
                            onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm font-mono bg-[#131C2E] text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1">
                            Vencimiento
                          </label>
                          <input
                            type="text"
                            defaultValue="09/28"
                            className="w-full px-3 py-2 rounded-lg border border-slate-600 text-sm font-mono bg-[#131C2E] text-white"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-slate-700 bg-[#0D1524] text-xs text-slate-200 space-y-1.5">
                      <div className="font-semibold text-white">
                        Instrucción Khipu · Banco Estado / Santander / Chile
                      </div>
                      <p>
                        Al confirmar generaremos la orden de transferencia automática a nombre de{' '}
                        <strong className="text-white">Claudio Naour SpA (RUT 77.821.271-4)</strong> por{' '}
                        <strong className="font-mono text-sky-300">{formatClp(planTotal)}</strong>.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Editar datos
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-400 text-slate-950 text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Procesando pago...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      {planTotal === 0
                        ? 'Enviar Solicitud Gratis'
                        : `Pagar ${formatClp(planTotal)} y Enviar`}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 4: Verified Receipt */}
          {step === 4 && createdOrder && (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-950/60 border border-emerald-700">
                <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display font-semibold text-base text-white">
                    ¡Solicitud {createdOrder.id} registrada correctamente!
                  </h3>
                  <p className="text-xs text-emerald-200 mt-1">
                    Comprobante emitido para <strong>{createdOrder.applicantName}</strong> ({createdOrder.applicantEmail}).{' '}
                    {activatedProjectId
                      ? `Tu plan ${selectedPlan.name} y el proyecto ${activatedProjectId} quedaron activos en tu cuenta.`
                      : 'Ya puedes verla y gestionarla en Mis Proyectos.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#0D1524] border border-slate-700">
                  <div className="text-slate-400">N° Solicitud</div>
                  <div className="font-mono font-semibold text-white mt-1">
                    {createdOrder.id}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D1524] border border-slate-700">
                  <div className="text-slate-400">Código Pasarela</div>
                  <div className="font-mono font-semibold text-white mt-1">
                    {createdOrder.transactionCode}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D1524] border border-slate-700">
                  <div className="text-slate-400">Total Pagado</div>
                  <div className="font-mono font-semibold text-white tabular-nums mt-1">
                    {formatClp(createdOrder.paidAmountClp)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D1524] border border-slate-700">
                  <div className="text-slate-400">Estado Actual</div>
                  <div className="font-semibold text-sky-300 mt-1">{createdOrder.status}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-600 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-300" />
                  Enviar ficha por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-5 py-2.5 rounded-lg bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white cursor-pointer"
                >
                  Ver en Mis Cotizaciones
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
