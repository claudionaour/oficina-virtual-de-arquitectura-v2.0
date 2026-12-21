import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {setupFlow} from './flow.ts';
const id='COT-2026-'+'a'.repeat(32);
const quotePath='quotes/'+id+'.json';
const rows=new Map([[quotePath,{id,ownerId:'uid',applicantEmail:'test@example.invalid',amountDueClp:35688,paidAmountClp:0,status:'Solicitud recibida',paymentMethod:'flow_webpay',planName:'Pack Inicia'}]]);
let paidWrites=0;
const store={
  async readRecord(key){return rows.has(key)?{value:rows.get(key),etag:'current'}:null},
  async saveRecord(key,value,etag){
    if(key===quotePath){assert.equal(etag,'current');paidWrites++}
    rows.set(key,value);
  }
};
const realFetch=globalThis.fetch;
let status={status:1,amount:35688,flowOrder:789,commerceOrder:id,currency:'CLP'};
let creates=0;
globalThis.fetch=async (url,options)=>{
  const target=new URL(url);
  assert.equal(target.origin,'https://www.flow.cl');
  const args=options.body??target.searchParams;
  assert.equal(args.get('s').length,64);
  if(target.pathname==='/api/payment/create'){
    creates++;
    assert.equal(args.get('amount'),'35688');
    assert.equal(args.get('commerceOrder'),id);
    assert.equal(args.get('currency'),'CLP');
    return Response.json({flowOrder:789,url:'https://www.flow.cl/app/web/pay.php',token:'demo'});
  }
  assert.equal(target.pathname,'/api/payment/getStatus');
  return Response.json(status);
};
Object.assign(process.env,{VERCEL_ENV:'production',FLOW_API_KEY:'demo',FLOW_SECRET_KEY:'demo'});
const app=express();
app.use(express.json(),express.urlencoded({extended:false}));
setupFlow(app,{verifyIdToken:async token=>token==='demo'?{email_verified:true,uid:'uid',email:'test@example.invalid'}:null},true,store);
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const post=(name,body,token='demo')=>realFetch('http://127.0.0.1:'+server.address().port+'/api/flow/'+name,{
  method:'POST',headers:{Authorization:'Bearer '+token},body:new URLSearchParams(body)
});
try{
  assert.equal((await post('start',{id},'x')).status,401);
  assert.equal((await post('start',{id,amount:'1'})).status,200);
  assert.equal((await post('start',{id})).status,200);
  assert.equal(creates,1);
  const check=()=>post('confirm',{token:'demo'});
  assert.equal((await check()).status,200);
  assert.equal(paidWrites,0);
  status.status=2;
  for(const wrong of [{currency:'USD'},{amount:1},{flowOrder:31},{commerceOrder:'invalid'}]){
    const good=status;status={...good,...wrong};assert.ok((await check()).status>=400);status=good;
  }
  assert.equal((await post('confirm',{token:'unrelated'})).status,409);
  assert.equal(paidWrites,0);
  assert.equal((await check()).status,200);
  assert.equal((await check()).status,200);
  assert.equal((await post('return',{token:'demo'})).status,200);
  assert.equal(paidWrites,1);
  assert.equal(rows.get(quotePath).paidAmountClp,35688);
  assert.equal(rows.get(quotePath).amountDueClp,0);
  assert.equal((await post('start',{id})).status,409);
  console.log('Flow simulado OK: acceso, precio del servidor, estados, moneda, orden, token, retorno y duplicados');
}finally{globalThis.fetch=realFetch;server.close()}
