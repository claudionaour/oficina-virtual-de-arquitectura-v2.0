import {setupFlow} from './flow.js';
import {simplePlan,design,renderImage} from './ai-office.js';
import {readRecord, saveRecord, records} from './office-store.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const DATA_DIR = path.resolve(process.env.OFICINA_DATA_DIR || 'data');
const QUOTES_FILE = path.resolve(DATA_DIR, 'quotes.json');
const INQUIRIES_FILE = path.resolve(DATA_DIR, 'inquiries.json');
const NOTIFICATION_PREFS_FILE = path.resolve(DATA_DIR, 'notification_prefs.json');
const NOTIFICATION_EVENTS_FILE = path.resolve(DATA_DIR, 'notification_events.json');

import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { QUOTE_PLANS, SYSTEM_DETAILS } from './src/data/catalog.js';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const secret = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
const firebaseApp = initializeApp({
  projectId: firebaseConfig.projectId,
  ...(secret ? {credential:cert(JSON.parse(secret))} : {})
});
const auth = getAuth(firebaseApp);
const requireAdmin: express.RequestHandler = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) {
    res.status(401).json({error: 'Inicia sesión.'});
    return;
  }
  try {
    const user = await auth.verifyIdToken(token);
    if (!user.email_verified || user.email?.toLowerCase() !== 'naourclaudio@gmail.com') {
      res.status(403).json({error: 'Acceso reservado a administración.'});
      return;
    }
  } catch {
    res.status(401).json({error: 'No se pudo verificar la sesión.'});
    return;
  }
  next();
};

const ALLOWED_STATUSES = new Set([
  'Solicitud recibida',
  'Pagada · En revisión técnica',
  'En proceso',
  'Cotización emitida',
  'Aprobada',
  'Aprobada para obra',
  'Retracto / Cancelada',
]);

const VALID_CLADDINGS = new Set([
  'tinglado_natural',
  'grafito_nordico',
  'blanco_invierno',
  'shou_sugi',
  'verde_bosque',
]);

const CLADDING_DESCRIPTIONS: Record<string, string> = {
  tinglado_natural: 'natural warm honey-toned vertical/horizontal pine wood cladding',
  grafito_nordico: 'matte dark charcoal graphite fiber-cement siding',
  blanco_invierno: 'crisp off-white architectural siding with warm oak trim',
  shou_sugi: 'matte charred black Shou Sugi Ban timber cladding with warm wood eaves',
  verde_bosque: 'deep forest green architectural wood siding with natural timber soffits',
};

const SYSTEM_DESCRIPTIONS: Record<string, string> = {
  madera: 'Chilean impregnated pine wood-frame prefab construction',
  sip: 'modern modular 1.22m SIP (Structural Insulated Panel) prefabricated architecture',
  metalcon: 'precision galvanized steel Metalcon prefabricated residential architecture',
};

const ZONE_LANDSCAPES: Record<number, string> = {
  1: 'arid coastal northern Chile desert hill landscape, clear bright sky',
  2: 'semi-arid Elqui/La Serena valley foothills, golden sunlight',
  3: 'central Chile valley with native quillay trees and distant Andes mountains',
  4: 'south-central Chile countryside with rolling green hills and oak trees',
  5: 'lush southern Chile Araucanía clearing with araucaria and coigüe forest',
  6: 'Los Lagos region green meadow near a misty lake with southern beech trees',
  7: 'Patagonia northern valley with dramatic snow-dusted mountains and cypress pines',
  8: 'high Andes mountain clearing with pine trees and crisp alpine sunlight',
  9: 'Magallanes Patagonian steppe landscape with windswept grasses and dramatic sky',
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function snapModule(val: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  return Number((Math.round(clamped / 1.2) * 1.2).toFixed(2));
}

function ensureDataStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(QUOTES_FILE)) {
    fs.writeFileSync(QUOTES_FILE, '[]', {mode: 0o600});
  }
  if (!fs.existsSync(INQUIRIES_FILE)) {
    fs.writeFileSync(INQUIRIES_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
  if (!fs.existsSync(NOTIFICATION_PREFS_FILE)) {
    fs.writeFileSync(
      NOTIFICATION_PREFS_FILE,
      JSON.stringify(
        {
          enabled: false,
          email: '',
          notifyOnApproved: true,
          notifyOnInProgress: true,
        },
        null,
        2
      ),
      'utf-8'
    );
  }
  if (!fs.existsSync(NOTIFICATION_EVENTS_FILE)) {
    fs.writeFileSync(NOTIFICATION_EVENTS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readJsonArray(filePath: string) {
  ensureDataStore();
  const records = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(records)) throw new Error('Formato de datos incorrecto');
  return records;
}

function atomicSave(file: string, data: unknown) {
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), {mode: 0o600, flag: 'wx'});
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force:true});
  }
}

function writeJsonArray(filePath: string, data: unknown[]) {
  ensureDataStore();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Ruta de archivo no permitida');
  }
  atomicSave(resolved, data);
}

interface NotificationPrefs {
  enabled: boolean;
  email: string;
  notifyOnApproved: boolean;
  notifyOnInProgress: boolean;
  updatedAt?: string;
}

function readNotificationPrefs(): NotificationPrefs {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(NOTIFICATION_PREFS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed.enabled),
      email: typeof parsed.email === 'string' ? parsed.email : '',
      notifyOnApproved:
        typeof parsed.notifyOnApproved === 'boolean' ? parsed.notifyOnApproved : true,
      notifyOnInProgress:
        typeof parsed.notifyOnInProgress === 'boolean' ? parsed.notifyOnInProgress : true,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return {
      enabled: false,
      email: '',
      notifyOnApproved: true,
      notifyOnInProgress: true,
    };
  }
}

function writeNotificationPrefs(prefs: NotificationPrefs) {
  ensureDataStore();
  const resolved = path.resolve(NOTIFICATION_PREFS_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Ruta de archivo no permitida');
  }
  atomicSave(resolved, prefs);
}

export function createApi(hosted: boolean) {
  if (!hosted) ensureDataStore();
  const db = hosted && secret ? getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId) : null;
  const privateStore = hosted && !db && Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
  const settings = db?.collection('officeSettings').doc('notifications');
  const preferencesForOffice = async () => settings ?
    ((await settings.get()).data() ?? {enabled:false,email:'',notifyOnApproved:true,notifyOnInProgress:true}) as NotificationPrefs :
    privateStore ? (await readRecord('settings/notifications.json'))?.value ?? {
      enabled:false,email:'',notifyOnApproved:true,notifyOnInProgress:true
    } : readNotificationPrefs();
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.use('/api/flow',express.urlencoded({extended:false,limit:'8kb'}));
  setupFlow(app,auth,privateStore);
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'oficina-virtual-api' });
  });

  app.use('/api', (req,res,next) => {
    if (hosted && !db && !privateStore && !req.path.startsWith('/ai/')) {
      res.status(503).json({error:'El almacenamiento aún no está configurado. Intenta más tarde.'});
      return;
    }
    next();
  });

  app.get('/api/quotes', requireAdmin, async (_req, res, next) => {
    try {
    const quotes = db ? (await db.collection('officeQuotes').orderBy('createdAt','desc').get()).docs.map(doc => doc.data()) : privateStore ? await records('quotes/') : readJsonArray(QUOTES_FILE);
    res.json({ quotes });
    } catch (error) { next(error); }
  });

  app.post('/api/quotes', async (req, res, next) => {
    try {
    const body = req.body ?? {};
    if (Buffer.byteLength(JSON.stringify(body)) > 250000)
      return res.status(413).json({error:'El diseño supera el tamaño permitido.'});
    const planId = String(body.planId || 'pack_inicia');
    const planInfo = QUOTE_PLANS.find(plan => plan.id === planId);
    if (!planInfo) {
      return res.status(400).json({ error: 'Plan seleccionado no válido.' });
    }

    const applicantName = String(body.applicantName || '').trim();
    const applicantEmail = String(body.applicantEmail || '').trim();
    const applicantPhone = String(body.applicantPhone || '').trim();
    const commune = String(body.commune || '').trim();

    if (!applicantName || !applicantEmail || !applicantPhone || !commune) {
      return res.status(400).json({
        error: 'Nombre, correo, teléfono y comuna son obligatorios.',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail) || applicantEmail.length > 120 ||
        !body.config || typeof body.config.customName !== 'string' ||
        typeof body.config.system !== 'string' || !Object.hasOwn(SYSTEM_DETAILS, body.config.system) ||
        !Number.isFinite(body.totalAreaM2) || body.totalAreaM2 <= 0 ||
        !Number.isFinite(body.projectEstimateClp) || body.projectEstimateClp < 0) {
      return res.status(400).json({error: 'Revisa el correo, la superficie y los datos del proyecto.'});
    }
    const iva = Math.round(planInfo.priceNetClp * 0.19);
    const amountDueClp = planInfo.priceNetClp + iva;
    const paymentMethod = body.paymentMethod === 'khipu_transferencia'
      ? 'khipu_transferencia' : 'flow_webpay';
    const quoteSeq = crypto.randomUUID().replaceAll('-', '');

    const bearer=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    const owner=bearer ? await auth.verifyIdToken(bearer).catch(()=>null) : null;
    const newQuote = {
      ownerId: owner?.email_verified && owner.email?.toLowerCase()===applicantEmail.toLowerCase() ? owner.uid : null,
      id: `COT-${new Date().getFullYear()}-${quoteSeq}`,
      createdAt: new Date().toISOString(),
      planId,
      planName: planInfo.name,
      applicantName: applicantName.slice(0, 120),
      applicantEmail: applicantEmail.slice(0, 120),
      applicantPhone: applicantPhone.slice(0, 40),
      applicantRut: String(body.applicantRut || '').slice(0, 20),
      commune: commune.slice(0, 100),
      profileType: ['persona', 'constructora', 'arquitecto'].includes(body.profileType)
        ? body.profileType
        : 'persona',
      notes: String(body.notes || '').slice(0, 500),
      paymentMethod,
      transactionCode: `SOL-${quoteSeq.slice(0, 12)}`,
      paidAmountClp: 0,
      amountDueClp,
      projectEstimateClp: Number(body.projectEstimateClp) || 0,
      status: 'Solicitud recibida',
      totalAreaM2: Number(body.totalAreaM2) || 48.5,
      config: body.config,
    };

    if (db) await db.collection('officeQuotes').doc(newQuote.id).create(newQuote);
    else if (privateStore) await saveRecord('quotes/'+newQuote.id+'.json',newQuote);
    else writeJsonArray(QUOTES_FILE,[newQuote,...readJsonArray(QUOTES_FILE)]);

    return res.status(201).json({ quote: newQuote });
    } catch (error) { next(error); }
  });

  app.get('/api/notifications/preferences', requireAdmin, async (_req, res, next) => {
    try {
    const preferences = await preferencesForOffice();
    res.json({ preferences });
    } catch (error) { next(error); }
  });

  app.put('/api/notifications/preferences', requireAdmin, async (req, res, next) => {
    try {
    const body = req.body ?? {};
    const enabled = Boolean(body.enabled);
    const email = String(body.email || '').trim().slice(0, 120);
    const notifyOnApproved = Boolean(body.notifyOnApproved);
    const notifyOnInProgress = Boolean(body.notifyOnInProgress);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (enabled && !emailRegex.test(email)) {
      return res.status(400).json({
        error: 'Ingresa un correo electrónico válido para activar las notificaciones.',
      });
    }
    if (enabled && !notifyOnApproved && !notifyOnInProgress) {
      return res.status(400).json({
        error: 'Selecciona al menos un estado ("Aprobada" o "En proceso") para notificar.',
      });
    }

    const preferences: NotificationPrefs = {
      enabled,
      email,
      notifyOnApproved,
      notifyOnInProgress,
      updatedAt: new Date().toISOString(),
    };
    if (settings) await settings.set(preferences);
    else if (privateStore) await saveRecord('settings/notifications.json',preferences,undefined,true);
    else writeNotificationPrefs(preferences);
    return res.json({ preferences });
    } catch (error) { next(error); }
  });

  app.patch('/api/quotes/:id', requireAdmin, async (req, res, next) => {
    try {
    const id = String(req.params.id || '');
    const nextStatus = String(req.body?.status || '');
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Estado de cotización no válido.' });
    }

    if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({error:'Identificador inválido.'});
    const ref = db?.collection('officeQuotes').doc(id);
    const snapshot = await ref?.get();
    const quotePath = 'quotes/'+id+'.json';
    const saved = privateStore ? await readRecord(quotePath) : null;
    const existing = (privateStore ? (saved ? [saved.value] : []) : ref ? (snapshot?.exists ? [snapshot.data()] : []) : readJsonArray(QUOTES_FILE)) as Array<{
      id: string;
      status: string;
      applicantName?: string;
      applicantEmail?: string;
      config?: { customName?: string };
    }>;
    const idx = existing.findIndex((item) => item.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Solicitud no encontrada.' });
    }

    if(nextStatus==='Pagada · En revisión técnica' && !Number((existing[idx] as any).paidAmountClp))
      return res.status(409).json({error:'Se necesita confirmación de pago.'});
    const prevStatus = existing[idx].status;
    existing[idx] = { ...existing[idx], status: nextStatus };
    if (ref) await ref.update({status: nextStatus}, {lastUpdateTime:snapshot!.updateTime!});
    else if (saved) await saveRecord(quotePath,existing[idx],saved.etag);
    else writeJsonArray(QUOTES_FILE, existing);

    let notificationDispatch: {
      sent: boolean;
      recipient: string;
      quoteId: string;
      projectName: string;
      triggerStatus: string;
      deliveryMode: 'smtp_resend' | 'registrada';
      sentAt: string;
    } | null = null;

    const prefs = await preferencesForOffice();
    const isApprovedMatch =
      prefs.notifyOnApproved &&
      (nextStatus === 'Aprobada' || nextStatus === 'Aprobada para obra');
    const isInProgressMatch =
      prefs.notifyOnInProgress && nextStatus === 'En proceso';

    if (prefs.enabled && prevStatus !== nextStatus && (isApprovedMatch || isInProgressMatch)) {
      const recipient = (prefs.email || existing[idx].applicantEmail || '').trim();
      const projectName = existing[idx].config?.customName || existing[idx].id;
      if (recipient) {
        let deliveryMode: 'smtp_resend' | 'registrada' = 'registrada';
        const resendKey = process.env.RESEND_API_KEY;
        if (resendKey) {
          try {
            const mailRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from:
                  process.env.NOTIFY_FROM_EMAIL ||
                  'Oficina Virtual de Arquitectura <onboarding@resend.dev>',
                to: [recipient],
                subject: `Actualización de cotización ${existing[idx].id}: ${nextStatus}`,
                text: `Hola ${
                  existing[idx].applicantName || ''
                },\n\nTu cotización ${existing[idx].id} (${projectName}) cambió al estado: ${nextStatus}.\n\nPuedes revisar los detalles en la sección Mis Proyectos de Oficina Virtual de Arquitectura.`,
              }),
            });
            if (mailRes.ok) {
              deliveryMode = 'smtp_resend';
            }
          } catch (mailErr) {
            console.error('Error dispatching email notification:', mailErr);
          }
        }

        const sentAt = new Date().toISOString();
        notificationDispatch = {
          sent: deliveryMode === 'smtp_resend',
          recipient,
          quoteId: existing[idx].id,
          projectName,
          triggerStatus: nextStatus,
          deliveryMode,
          sentAt,
        };

        if (db) await db.collection('officeEvents').add(notificationDispatch);
        else if (privateStore) await saveRecord('events/'+crypto.randomUUID()+'.json',notificationDispatch);
        else writeJsonArray(NOTIFICATION_EVENTS_FILE, [notificationDispatch, ...readJsonArray(NOTIFICATION_EVENTS_FILE).slice(0,49)]);
      }
    }

    return res.json({ quote: existing[idx], notificationDispatch });
    } catch (error) { next(error); }
  });

  app.get('/api/inquiries',requireAdmin,async (_req,res,next)=>{
    try {
      const inquiries = db ? (await db.collection('officeInquiries').orderBy('createdAt','desc').get()).docs.map(doc=>doc.data())
        : privateStore ? await records('inquiries/') : readJsonArray(INQUIRIES_FILE);
      res.json({inquiries});
    } catch(error) { next(error); }
  });

  app.post('/api/inquiries', async (req, res, next) => {
    try {
    const name = String(req.body?.name || '').trim();
    const contact = String(req.body?.contact || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!name || !contact || !message) {
      return res.status(400).json({ error: 'Completa nombre, contacto y consulta.' });
    }

    const inquiry = {
      id: `CON-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
      name: name.slice(0, 120),
      contact: contact.slice(0, 120),
      profileType: String(req.body?.profileType || 'persona'),
      message: message.slice(0, 1000),
      designSummary: String(req.body?.designSummary || '').slice(0,1200),
    };

    if (db) await db.collection('officeInquiries').doc(inquiry.id).create(inquiry);
    else if (privateStore) await saveRecord('inquiries/'+inquiry.id+'.json',inquiry);
    else writeJsonArray(INQUIRIES_FILE,[inquiry,...readJsonArray(INQUIRIES_FILE)]);
    return res.status(201).json({ inquiryId: inquiry.id });
    } catch (error) { next(error); }
  });

  app.use('/api/ai',async(req,res,next)=>{
    const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token && req.path==='/plan' && !req.body?.sketchDataUrl) {
      res.locals.simple=true;
      return next();
    }
    if (!token) return res.status(401).json({error:'Inicia sesión con Google para usar la IA.'});
    try {
      const user=await auth.verifyIdToken(token);
      if (!user.email_verified) return res.status(403).json({error:'Verifica tu correo primero.'});
      res.locals.uid=user.uid;
    } catch { return res.status(401).json({error:'Vuelve a iniciar sesión para usar la IA.'}); }
    if (privateStore) {
      const slot=Math.floor(Date.now()/30000);
      try {
        await saveRecord('usage/'+crypto.createHash('sha256').update(res.locals.uid).digest('hex')+'-'+slot+'.json',{slot});
      } catch {return res.status(429).json({error:'Espera 30 segundos antes de volver a solicitar IA.'});}
    }
    next();
  });

  // ── AI Floor Plan Generator / Sketch Reader / Parametric Modifier ──
  app.post('/api/ai/plan', async (req, res) => {
    const instruction = String(req.body?.instruction || '').trim();
    const sketchDataUrl =
      typeof req.body?.sketchDataUrl === 'string' ? req.body.sketchDataUrl : null;
    const currentConfig = req.body?.currentConfig;
    if (!currentConfig || instruction.length>3000) return res.status(400).json({error:'Revisa el plano y usa hasta 3000 caracteres.'});

    if (!instruction && !sketchDataUrl) {
      return res
        .status(400)
        .json({ error: 'Escribe un cambio o sube un croquis para generar el plano.' });
    }

    const ai = getGeminiClient();
    try {
      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (sketchDataUrl) {
        const parsedImg = parseDataUrl(sketchDataUrl);
        if (!parsedImg) {
          return res.status(400).json({ error: 'Formato de croquis no válido.' });
        }
        parts.push({ inlineData: parsedImg });
      }

      parts.push({
        text: `Configuración actual del plano: ${JSON.stringify(currentConfig)}\n\nInstrucción del usuario / lectura de croquis: ${
          instruction || 'Interpreta el croquis adjunto y conviértelo en una configuración paramétrica modular chilena.'
        }`,
      });

      const planConfig = {
          systemInstruction:
            'Eres un motor paramétrico de planos arquitectónicos chilenos (miplanomicasa). Tu única tarea es traducir descripciones o croquis de casas prefabricadas a los parámetros exactos del plano (módulos de 1.20 m, cumplimiento OGUC altura >= 2.45 m, RT 2025 zonas 1-9). Devuelve únicamente JSON válido según el schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              customName: { type: Type.STRING },
              floors: { type: Type.INTEGER },
              bedrooms: { type: Type.INTEGER },
              bathrooms: { type: Type.INTEGER },
              widthM: { type: Type.NUMBER },
              lengthM: { type: Type.NUMBER },
              wallHeightM: { type: Type.NUMBER },
              roofSlopePct: { type: Type.INTEGER },
              system: { type: Type.STRING },
              roofType: { type: Type.STRING },
              roofMaterial: { type: Type.STRING },
              roofStructure: { type: Type.STRING },
              foundation: { type: Type.STRING },
              poyoType: { type: Type.STRING },
              terrainSlope: { type: Type.STRING },
              soilType: { type: Type.STRING },
              rainfall: { type: Type.STRING },
              windExposure: { type: Type.STRING },
              energyEfficiency: { type: Type.STRING },
              claddingId: { type: Type.STRING },
              thermalZone: { type: Type.INTEGER },
              hasTerrace: { type: Type.BOOLEAN },
              terraceM2: { type: Type.INTEGER },
              hasQuincho: { type: Type.BOOLEAN },
              hasEnSuite: { type: Type.BOOLEAN },
              hasLogia: { type: Type.BOOLEAN },
              summary: {
                type: Type.STRING,
                description:
                  'Breve resumen en español de máximo 20 palabras sobre los cambios aplicados al plano.',
              },
            },
            required: ['summary'],
          },
        };
      let providerStatus='';
      let parsed;
      if(!res.locals.simple) {
        try {
          const response = ai ? await ai.models.generateContent({
            model:process.env.PLAN_MODEL || 'gemini-3.1-flash-lite',contents:{parts},config:planConfig
          }) : await design(parts,planConfig);
          parsed=JSON.parse(response.text || 'null');
          if(typeof parsed?.summary!=='string') parsed=null;
        } catch (err) {
          const details=err as {statusCode?:number;name?:string};
          providerStatus=String(details.statusCode || details.name || 'error').replace(/[^a-zA-Z0-9_]/g,'').slice(0,50);
          console.warn('Proveedor de planos',providerStatus);
        }
      }
      if(!parsed && !sketchDataUrl) {
        parsed=simplePlan(instruction);
        if(parsed && providerStatus) parsed.summary+=' Servicio IA: '+providerStatus;
      }
      if(!parsed) return res.status(res.locals.simple?401:503).json({error:res.locals.simple ?
        'Para instrucciones más complejas, ingresa con Google. Ejemplo local: 3 dormitorios, 2 baños y terraza.' :
        'La IA no pudo interpretar el diseño. Inténtalo más tarde. '+providerStatus});

      const nextRoofMaterial = [
        'zincalum_ondulado',
        'panel_pv4',
        'teja_asfaltica',
        'teja_colonial',
      ].includes(parsed.roofMaterial)
        ? parsed.roofMaterial
        : currentConfig.roofMaterial ?? 'zincalum_ondulado';
      const nextRainfall = ['baja', 'media', 'alta'].includes(parsed.rainfall)
        ? parsed.rainfall
        : currentConfig.rainfall ?? 'media';
      const nextZone =
        typeof parsed.thermalZone === 'number' &&
        parsed.thermalZone >= 1 &&
        parsed.thermalZone <= 9
          ? Math.round(parsed.thermalZone)
          : currentConfig.thermalZone;
      const baseRoofMin =
        nextRoofMaterial === 'teja_asfaltica' || nextRoofMaterial === 'teja_colonial'
          ? 20
          : nextRoofMaterial === 'panel_pv4'
          ? 10
          : 12;
      const minRoofSlope =
        baseRoofMin + (nextRainfall === 'alta' || nextZone >= 7 ? 2 : 0);
      const rawSlope =
        typeof parsed.roofSlopePct === 'number'
          ? Math.round(parsed.roofSlopePct)
          : currentConfig.roofSlopePct;

      const nextConfig = {
        ...currentConfig,
        customName:
          typeof parsed.customName === 'string' && parsed.customName.trim()
            ? parsed.customName.trim().slice(0, 60)
            : currentConfig.customName,
        floors: parsed.floors === 2 ? 2 : parsed.floors === 1 ? 1 : currentConfig.floors,
        bedrooms: [1, 2, 3, 4].includes(parsed.bedrooms)
          ? parsed.bedrooms
          : currentConfig.bedrooms,
        bathrooms: [1, 2, 3].includes(parsed.bathrooms)
          ? parsed.bathrooms
          : currentConfig.bathrooms,
        widthM:
          typeof parsed.widthM === 'number'
            ? snapModule(parsed.widthM, 6.0, 14.4)
            : currentConfig.widthM,
        lengthM:
          typeof parsed.lengthM === 'number'
            ? snapModule(parsed.lengthM, 4.8, 10.8)
            : currentConfig.lengthM,
        wallHeightM:
          typeof parsed.wallHeightM === 'number'
            ? Number(Math.max(2.35, Math.min(2.9, parsed.wallHeightM)).toFixed(2))
            : currentConfig.wallHeightM,
        roofSlopePct: Math.max(minRoofSlope, Math.min(35, rawSlope)),
        system: ['madera', 'sip', 'metalcon'].includes(parsed.system)
          ? parsed.system
          : currentConfig.system,
        roofType: ['un_agua', 'dos_aguas', 'cuatro_aguas'].includes(parsed.roofType)
          ? parsed.roofType
          : currentConfig.roofType,
        roofMaterial: nextRoofMaterial,
        roofStructure: ['vigas_vista', 'cerchas'].includes(parsed.roofStructure)
          ? parsed.roofStructure
          : currentConfig.roofStructure,
        foundation: ['pilotes', 'radier'].includes(parsed.foundation)
          ? parsed.foundation
          : currentConfig.foundation,
        poyoType: ['hormigon_prefabricado', 'madera_tratada', 'base_metalica'].includes(
          parsed.poyoType
        )
          ? parsed.poyoType
          : currentConfig.poyoType ?? 'hormigon_prefabricado',
        terrainSlope: ['plano', 'pendiente_suave', 'pendiente_pronunciada'].includes(
          parsed.terrainSlope
        )
          ? parsed.terrainSlope
          : currentConfig.terrainSlope ?? 'plano',
        soilType: ['arcilloso', 'arenoso', 'rocoso'].includes(parsed.soilType)
          ? parsed.soilType
          : currentConfig.soilType ?? 'arcilloso',
        rainfall: ['baja', 'media', 'alta'].includes(parsed.rainfall)
          ? parsed.rainfall
          : currentConfig.rainfall ?? 'media',
        windExposure: ['costa', 'interior', 'montana'].includes(parsed.windExposure)
          ? parsed.windExposure
          : currentConfig.windExposure ?? 'interior',
        energyEfficiency: ['estandar', 'eco_eficiente', 'passive_house'].includes(
          parsed.energyEfficiency
        )
          ? parsed.energyEfficiency
          : currentConfig.energyEfficiency ?? 'estandar',
        claddingId: VALID_CLADDINGS.has(parsed.claddingId)
          ? parsed.claddingId
          : currentConfig.claddingId,
        thermalZone:
          typeof parsed.thermalZone === 'number' &&
          parsed.thermalZone >= 1 &&
          parsed.thermalZone <= 9
            ? Math.round(parsed.thermalZone)
            : currentConfig.thermalZone,
        hasTerrace:
          typeof parsed.hasTerrace === 'boolean'
            ? parsed.hasTerrace
            : currentConfig.hasTerrace,
        terraceM2:
          typeof parsed.terraceM2 === 'number'
            ? Math.max(8, Math.min(36, Math.round(parsed.terraceM2)))
            : currentConfig.terraceM2,
        hasQuincho:
          typeof parsed.hasQuincho === 'boolean'
            ? parsed.hasQuincho
            : currentConfig.hasQuincho,
        hasEnSuite:
          typeof parsed.hasEnSuite === 'boolean'
            ? parsed.hasEnSuite
            : currentConfig.hasEnSuite,
        hasLogia:
          typeof parsed.hasLogia === 'boolean' ? parsed.hasLogia : currentConfig.hasLogia,
      };

      return res.json({
        config: nextConfig,
        summary:
          String(parsed.summary || '').slice(0,400) ||
          'Plano actualizado paramétricamente según tus indicaciones.',
      });
    } catch (err) {
      console.warn('Error al preparar el plano');
      const message = err instanceof Error ? err.message : 'Error al procesar el plano con IA.';
      return res.status(502).json({ error: message });
    }
  });

  // ── AI Architectural Render & Illustrated Floor Plan Image Generator/Editor ──
  app.post('/api/ai/render', async (req, res) => {
    const mode = String(req.body?.mode || 'render_exterior');
    const aspectRatio = ['16:9', '4:3', '1:1'].includes(req.body?.aspectRatio)
      ? req.body.aspectRatio
      : '16:9';
    const imageSize = req.body?.imageSize === '2K' ? '2K' : '1K';
    const customAtmosphere = String(req.body?.customAtmosphere || '').trim();
    const editInstruction = String(req.body?.editInstruction || '').trim();
    const sourceImageDataUrl =
      typeof req.body?.sourceImageDataUrl === 'string'
        ? req.body.sourceImageDataUrl
        : null;
    const cfg = req.body?.config;
    const rooms = Array.isArray(req.body?.rooms) ? req.body.rooms : [];

    if (!cfg) {
      return res.status(400).json({ error: 'Falta la configuración del plano.' });
    }

    const ai = getGeminiClient();
    try {
      const claddingDesc =
        CLADDING_DESCRIPTIONS[cfg.claddingId] || CLADDING_DESCRIPTIONS.tinglado_natural;
      const sysDesc = SYSTEM_DESCRIPTIONS[cfg.system] || SYSTEM_DESCRIPTIONS.sip;
      const landscape = ZONE_LANDSCAPES[cfg.thermalZone] || ZONE_LANDSCAPES[4];
      const roomListStr = rooms
        .map((r: { name: string; areaM2: number }) => `${r.name} (${r.areaM2} m²)`)
        .join(', ');

      let prompt = '';
      if (editInstruction && sourceImageDataUrl) {
        prompt = `Edit this architectural image according to the instruction while preserving the Chilean prefabricated house proportions (${cfg.widthM}m x ${cfg.lengthM}m, ${cfg.floors} floor(s), ${claddingDesc}): ${editInstruction}`;
      } else if (mode === 'plano_ilustrado') {
        prompt = `Architectural top-down 2D illustrated color floor plan rendering on crisp white drafting paper of a ${cfg.widthM}m by ${cfg.lengthM}m Chilean prefabricated house (${cfg.floors} level(s), ${cfg.bedrooms} bedrooms, ${cfg.bathrooms} bathrooms). Rooms layout: ${roomListStr}. Show clean dark walls, light oak wood flooring textures, bathroom tile textures, modern minimalist furniture, ${
          cfg.hasTerrace ? 'a covered wooden terrace deck with outdoor seating, ' : ''
        }${
          cfg.hasQuincho ? 'an attached quincho/workshop wing, ' : ''
        }soft architectural drop shadows, clean minimalist graphic style, ultra sharp top-down orthographic architectural presentation. ${customAtmosphere}`;
      } else if (mode === 'render_interior') {
        prompt = `Photorealistic architectural interior photograph of the living, dining and integrated kitchen space inside a ${sysDesc} home in Chile. Interior ceiling height ${cfg.wallHeightM}m with ${
          cfg.roofStructure === 'vigas_vista'
            ? 'warm exposed structural timber ceiling beams'
            : 'clean modern sloped white drywall ceiling'
        }, large modulated floor-to-ceiling thermopanel windows with ${cfg.windowFrameColor} frames looking out to a ${landscape}. Warm natural daylight, Nordic-Chilean timber and stone finishes, architectural digest photography, ultra sharp. ${customAtmosphere}`;
      } else {
        const poyoDescMap: Record<string, string> = {
          hormigon_prefabricado: 'precast concrete piers with galvanized steel brackets',
          madera_tratada: 'CCA treated timber sleeper blocks',
          base_metalica: 'adjustable galvanized steel leveling pedestals',
        };
        const slopeDescMap: Record<string, string> = {
          plano: 'flat leveled terrain',
          pendiente_suave: 'gentle hillside slope with stepped foundation',
          pendiente_pronunciada: 'steep hillside slope with tall braced pilotes',
        };
        const soilDescMap: Record<string, string> = {
          arcilloso: 'clay soil terrain',
          arenoso: 'sandy soil terrain',
          rocoso: 'rocky outcrop terrain',
        };
        const windDescMap: Record<string, string> = {
          costa: 'coastal breezy climate with marine air',
          interior: 'calm inland valley climate',
          montana: 'highland mountain weather',
        };
        const rainDescMap: Record<string, string> = {
          baja: 'dry clear daylight sky with low precipitation vegetation',
          media: 'temperate partly cloudy sky with fresh greenery',
          alta: 'lush rain-washed southern greenery, atmospheric mist, and damp stone tones',
        };
        const energyGlazingMap: Record<string, string> = {
          estandar: 'modulated double-glazed thermopanel windows',
          eco_eficiente: 'modulated Low-E argon double-glazed thermopanel windows with slim exterior insulated trim',
          passive_house: 'deeply recessed triple-glazed Passive House thermopanel windows with high-performance airtight frames',
        };
        const poyoDesc =
          poyoDescMap[cfg.poyoType || 'hormigon_prefabricado'] ||
          poyoDescMap.hormigon_prefabricado;
        const slopeDesc = slopeDescMap[cfg.terrainSlope || 'plano'] || slopeDescMap.plano;
        const soilDesc = soilDescMap[cfg.soilType || 'arcilloso'] || soilDescMap.arcilloso;
        const windDesc = windDescMap[cfg.windExposure || 'interior'] || windDescMap.interior;
        const rainDesc = rainDescMap[cfg.rainfall || 'media'] || rainDescMap.media;
        const glazingDesc =
          energyGlazingMap[cfg.energyEfficiency || 'estandar'] ||
          energyGlazingMap.estandar;
        const totalWindows = Number(req.body?.totalWindows || 0);
        const windowCountNote =
          totalWindows > 0 ? ` (${totalWindows} windows across facades)` : '';
        const roofMatMap: Record<string, string> = {
          zincalum_ondulado: 'corrugated prepainted Zincalum metal roofing',
          panel_pv4: 'standing-seam PV4 steel roofing',
          teja_asfaltica: 'matte architectural asphalt shingle roofing',
          teja_colonial: 'terracotta stone-coated colonial tile roofing',
        };
        const roofMatDesc =
          roofMatMap[cfg.roofMaterial || 'zincalum_ondulado'] ||
          roofMatMap.zincalum_ondulado;
        const roofShapeDesc =
          cfg.roofType === 'un_agua'
            ? `a clean single-slope shed roof (${cfg.roofSlopePct}% slope)`
            : cfg.roofType === 'cuatro_aguas'
            ? `a symmetrical four-slope hip roof (${cfg.roofSlopePct}% slope)`
            : `a crisp two-slope pitched gable roof (${cfg.roofSlopePct}% slope)`;
        prompt = `Photorealistic exterior architectural photograph of a ${cfg.floors}-story ${sysDesc} house (${cfg.widthM}m wide by ${cfg.lengthM}m deep, ${cfg.bedrooms} bedrooms) featuring ${claddingDesc}, ${
          cfg.foundation === 'pilotes'
            ? `elevated +0.70m on treated 6x6 timber pilotes over ${poyoDesc}`
            : 'resting cleanly on a concrete slab foundation'
        }, built on ${slopeDesc} and ${soilDesc} under ${windDesc} and ${rainDesc}, ${roofShapeDesc} clad in ${roofMatDesc} with generous protective overhanging eaves, large ${glazingDesc}${windowCountNote} with ${cfg.windowFrameColor} frames glowing warmly inside${
          cfg.hasTerrace ? ', a covered timber front terrace deck' : ''
        }${cfg.hasQuincho ? ', and an attached quincho wing' : ''}. Set in a ${landscape}. Golden hour crisp natural illumination, Leica 35mm architectural photography. ${customAtmosphere}`;
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (editInstruction && sourceImageDataUrl) {
        const parsedSrc = parseDataUrl(sourceImageDataUrl);
        if (parsedSrc) {
          parts.push({ inlineData: parsedSrc });
        }
      }
      parts.push({ text: prompt });

      const response = !ai ? await renderImage(parts,aspectRatio,imageSize) : await ai.models.generateContent({
        model: process.env.RENDER_MODEL || 'gemini-3.1-flash-image',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio,
            imageSize,
          },
        },
      });

      let imageUrl: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) {
        return res.status(502).json({
          error: 'El modelo no devolvió una imagen. Intenta ajustar la descripción.',
        });
      }

      if (imageUrl.length > 4300000 && privateStore)
        return res.status(413).json({error:'El render supera el máximo de descarga. Utiliza 1K.'});
      return res.json({ imageUrl });
    } catch (err) {
      console.warn('No se pudo generar la imagen');
      const message='No se pudo generar el render. Comprueba la disponibilidad del modelo y el saldo de IA.';
      return res.status(502).json({ error: message });
    }
  });

  app.use('/api', ((err, _req, res, _next) => {
    const badInput = err.status === 400 || err.status === 413;
    res.status(badInput ? err.status : 500).json({
      error: badInput ? 'Datos inválidos o demasiado grandes.' : 'No se pudo acceder a los datos. Revisa el almacenamiento.'
    });
  }) as express.ErrorRequestHandler);

  return app;
}
