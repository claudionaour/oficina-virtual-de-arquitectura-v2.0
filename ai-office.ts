import {generateText} from 'ai';
import {gateway} from '@ai-sdk/gateway';

type Part = {text:string} | {inlineData:{mimeType:string;data:string}};
function messages(parts:Part[]) {
  return [{role:'user' as const,content:parts.map(part=>'text' in part ?
    {type:'text' as const,text:part.text} :
    {type:'image' as const,image:Buffer.from(part.inlineData.data,'base64'),mediaType:part.inlineData.mimeType})}];
}

export async function design(parts:Part[], config:{systemInstruction:string;responseSchema:unknown}) {
  const answer=await generateText({
    model:gateway(process.env.PLAN_MODEL || 'google/gemini-3.1-flash-lite'),
    system:config.systemInstruction+' Responde sin Markdown. Esquema: '+JSON.stringify(config.responseSchema),
    messages:messages(parts),maxRetries:0,maxOutputTokens:1500,abortSignal:AbortSignal.timeout(45000)
  });
  return {text:answer.text.replace(/^\s*```(?:json)?|\s*```\s*$/gi,'').trim()};
}

export async function renderImage(parts:Part[],aspectRatio:string,imageSize:string) {
  const result=await generateText({
    model:gateway(process.env.RENDER_MODEL || 'google/gemini-3.1-flash-image'),
    messages:messages(parts),maxRetries:0,abortSignal:AbortSignal.timeout(95000),
    providerOptions:{google:{responseModalities:['TEXT','IMAGE'],imageConfig:{aspectRatio,imageSize}}}
  });
  const image=result.files.find(file=>file.mediaType.startsWith('image/'));
  if (!image) throw new Error('Sin imagen');
  return {candidates:[{content:{parts:[{inlineData:{mimeType:image.mediaType,data:image.base64}}]}}]};
}

export function simplePlan(text:string) {
  const words:Record<string,string>={un:'1',una:'1',uno:'1',dos:'2',tres:'3',cuatro:'4'};
  const query=text.toLowerCase().replace(/\b(un|una|uno|dos|tres|cuatro) (?=dormitorio|pieza|habitaci|piso|baño|bano)/g,(_,n)=>words[n]+' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const updates:Record<string,unknown>={};
  const summary:string[]=[];
  const size=query.match(/\b(\d+(?:[.,]\d+)?)\s*m?\s*(?:x|por|×)\s*(\d+(?:[.,]\d+)?)/);
  if(size) {
    const [w,l]=size.slice(1).map(n=>Number(n.replace(',','.')));
    if(w>=6 && w<=14.4 && l>=4.8 && l<=10.8) {
      updates.widthM=w;updates.lengthM=l;summary.push('dimensiones ajustadas al módulo');
    }
  }
  for(const [key,re,label] of [
    ['bedrooms',/\b([1-4])\s*(?:dormitorios?|habitaciones?|piezas?)\b/,'dormitorios'],
    ['bathrooms',/\b([1-3])\s*banos?\b/,'baños'],
    ['floors',/\b([12])\s*pisos?\b/,'pisos']
  ] as const) {
    const match=query.match(re);
    if(match){updates[key]=Number(match[1]);summary.push(label+' '+match[1]);}
  }
  for(const [key,noun] of [['hasTerrace','terraza'],['hasQuincho','quincho'],['hasLogia','logia'],['hasEnSuite','suite']]) {
    if (query.includes(noun)){
      const enabled=!new RegExp('(?:sin|quita|elimina|quitar|eliminar) (?:la |el |bano en )?'+noun).test(query);
      updates[key]=enabled;summary.push((enabled?'con ':'sin ')+noun);
    }
  }
  const system=query.match(/\b(sip|metalcon|madera)\b/);
  if(system){updates.system=system[1];summary.push(system[1]);}
  if(!summary.length) return null;
  return { ...updates,summary:'Modo local. Cambios reconocidos: '+summary.join(', ')+'. Revisa el plano.'};
}
