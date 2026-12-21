import {createHmac} from 'node:crypto';
import type {Express} from 'express';
import type {Auth} from 'firebase-admin/auth';
import {readRecord,saveRecord} from './office-store.js';

const publicSite='https://oficina-virtual-de-arquitectura-v2.vercel.app';
const flowApi='https://www.flow.cl/api';
const reference=/^COT-\d{4}-[0-9a-f]{32}$/;
type Params=Record<string,string>;

export function signature(params:Params, secret:string){
  const message=Object.keys(params).sort().map(key=>key+params[key]).join('');
  return createHmac('sha256',secret).update(message,'utf8').digest('hex');
}
async function call(method:'create'|'getStatus',values:Params){
  const params={...values,apiKey:process.env.FLOW_API_KEY!};
  const body=new URLSearchParams({...params,s:signature(params,process.env.FLOW_SECRET_KEY!)});
  const create=method==='create';
  const response=await fetch(flowApi+'/payment/'+method+(create?'':'?'+body.toString()),{
    method:create?'POST':'GET',body:create?body:undefined,redirect:'error',signal:AbortSignal.timeout(8000)
  });
  if(!response.ok) throw new Error('Flow no respondió correctamente');
  return await response.json();
}

export function confirmedPayment(q:any,status:any){
  if(!q || !status || !reference.test(q.id) || q.id!==status.commerceOrder ||
    status.currency!=='CLP' || !Number.isSafeInteger(q.amountDueClp) || !Number.isSafeInteger(q.paidAmountClp) || q.amountDueClp+q.paidAmountClp<=0 ||
    Number(status.amount)!==q.amountDueClp+q.paidAmountClp || !Number.isSafeInteger(Number(status.flowOrder)) ||
    Number(status.flowOrder)<=0 || Number(status.status)!==2) return false;
  return true;
}

export function setupFlow(app:Express,auth:Auth,privateStore:boolean,store={readRecord,saveRecord}){
  const enabled=Boolean(privateStore && process.env.VERCEL_ENV==='production'
    && process.env.FLOW_API_KEY && process.env.FLOW_SECRET_KEY);
  app.get('/api/flow/available',(_req,res)=>{res.set('Cache-Control','no-store').json({enabled});});
  app.use('/api/flow',(_req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!enabled) return res.status(503).json({error:'El pago en línea aún no está habilitado.'});
    next();
  });
  app.post('/api/flow/start',async(req,res)=>{
    const id=String(req.body?.id||'');
    if(!reference.test(id)) return res.sendStatus(400);
    const user=await auth.verifyIdToken(req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]||'').catch(()=>null);
    if(!user?.email_verified || !user.email) return res.sendStatus(401);
    try{
      const record=await store.readRecord('quotes/'+id+'.json');
      const q=record?.value;
      if(!record || q.ownerId!==user.uid || q.applicantEmail.toLowerCase()!==user.email.toLowerCase())
        return res.sendStatus(403);
      if(q.paidAmountClp!==0 || q.status!=='Solicitud recibida' || q.paymentMethod!=='flow_webpay') return res.sendStatus(409);
      const path='orders/'+id+'.json';
      const previous=await store.readRecord(path);
      if(previous) return res.json({url:previous.value.url});
      const order=await call('create',{commerceOrder:id,subject:q.planName,currency:'CLP',
        amount:String(q.amountDueClp),email:user.email,urlConfirmation:publicSite+'/api/flow/confirm',
        urlReturn:publicSite+'/api/flow/return'});
      const url=new URL(order.url);
      if(url.protocol!=='https:' || !(url.hostname==='flow.cl'||url.hostname.endsWith('.flow.cl')) ||
         !order.token || !order.flowOrder) throw new Error('Respuesta inválida');
      url.searchParams.set('token',order.token);
      await store.saveRecord(path,{url:url.href,flowOrder:String(order.flowOrder)});
      res.json({url:url.href});
    }catch{res.status(502).json({error:'No se pudo iniciar el pago. Tu solicitud sigue guardada.'});}
  });
  app.post(['/api/flow/confirm','/api/flow/return'],async(req,res)=>{
    const returning=req.path.endsWith('/return');
    const token=req.body?.token;
    if(typeof token!=='string'||!token||token.length>512) return res.sendStatus(400);
    try{
      const status=await call('getStatus',{token});
      const id=String(status.commerceOrder);
      if(!reference.test(id)) return res.sendStatus(400);
      const order=await store.readRecord('orders/'+id+'.json');
      if(!order||order.value.flowOrder!==String(status.flowOrder)||
         new URL(order.value.url).searchParams.get('token')!==token) return res.sendStatus(409);
      const path='quotes/'+id+'.json';
      const saved=await store.readRecord(path);
      if(!saved) return res.sendStatus(404);
      const q=saved.value;
      if(Number(status.status)===2){
        if(!confirmedPayment(q,status)) return res.sendStatus(409);
        if(q.paidAmountClp===0){
          try {
            await store.saveRecord(path,{...q,paidAmountClp:q.amountDueClp,amountDueClp:0,
              transactionCode:'FLOW-'+status.flowOrder,paidAt:new Date().toISOString(),
              status:'Pagada · En revisión técnica'},saved.etag);
          } catch {
            const current=await store.readRecord(path);
            if(current?.value.transactionCode!=='FLOW-'+status.flowOrder) throw new Error('Reintentar');
          }
        }
      }
      if(returning){
        const paid=Number(status.status)===2;
        return res.type('html').send('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Oficina Virtual</title><body style="background:#101b30;color:white;font:18px system-ui;padding:8%"><h1>'+
          (paid?'Pago confirmado':'Pago sin confirmar')+'</h1><p>'+id+'</p><p>'+
          (paid?'El administrador revisará y activará tu plan.':'Espera la confirmación de Flow antes de volver a pagar.')+'</p><a href="/" style="color:#7dd3fc">Volver a la oficina</a></body></html>');
      }
      res.sendStatus(200);
    }catch{res.status(502).send('No fue posible verificar la operación.');}
  });
}
