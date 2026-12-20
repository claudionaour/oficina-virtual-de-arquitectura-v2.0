import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';

const dir = mkdtempSync(join(tmpdir(), 'oficina-'));
const port = 38000 + Math.floor(Math.random()*10000);
const server = spawn(process.execPath, ['--import','tsx','start.ts'], {
  env: {...process.env, NODE_ENV:'production', PORT:String(port), OFICINA_DATA_DIR:dir},
  stdio: ['ignore','pipe','inherit']
});
try {
  for await (const chunk of server.stdout) {
    if (chunk.toString().includes('server listening')) break;
  }
  assert.equal(server.exitCode,null);
  const api = (path,method='GET',body) => fetch('http://127.0.0.1:'+port+'/api/'+path,{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  assert.equal((await api('health')).status,200);
  for (const [route, method] of [['quotes','GET'],['quotes/a','PATCH'],['notifications/preferences','GET'],['notifications/preferences','PUT']]) {
    assert.equal((await api(route,method)).status,401);
  }
  const plan=await api('ai/plan','POST',{instruction:'3 dormitorios, 2 baños y terraza en panel SIP',currentConfig:{roofSlopePct:20}});
  assert.equal(plan.status,200);
  const result=await plan.json();
  assert.equal(result.config.bedrooms,3);
  assert.equal(result.config.bathrooms,2);
  assert.equal(result.config.hasTerrace,true);
  assert.equal(result.config.system,'sip');
  assert.equal((await api('ai/render','POST',{})).status,401);
  assert.equal((await api('inquiries')).status,401);
  const input = {planId:'pack_inicia',applicantName:'Prueba',applicantEmail:'test@example.com',
    applicantPhone:'123456789',commune:'Castro',config:{system:'madera',customName:'Casa'},
    totalAreaM2:55,projectEstimateClp:20000000};
  const post = changes => api('quotes','POST',{...input,...changes});
  for (const change of [{planId:'inexistente'},{applicantEmail:'invalido'},{totalAreaM2:-1},{config:null}]) {
    assert.equal((await post(change)).status,400);
  }
  const response=await post();
  assert.equal(response.status,201);
  const {quote}=await response.json();
  assert.equal(quote.paidAmountClp,0);
  assert.equal(quote.amountDueClp,35688);
  assert.equal(quote.status,'Solicitud recibida');
  const file=join(dir,'quotes.json');
  assert.equal(JSON.parse(readFileSync(file))[0].id,quote.id);
  writeFileSync(file,'incompleto');
  assert.equal((await post()).status,500);
  assert.equal(readFileSync(file,'utf8'),'incompleto');
  console.log('OK: acceso, validación, IVA, estado y conservación de datos');
} finally {
  if(server.exitCode===null){server.kill();await once(server,'exit');}
  rmSync(dir,{recursive:true,force:true});
}
