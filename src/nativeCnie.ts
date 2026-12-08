import {cleanPrintedAddress,cleanPrintedName,readIdentity,type IdentityFields} from './identity'

type BridgeWindow=Window & {webkit?:{messageHandlers?:{iglCnie?:{postMessage:(ticket:string)=>void}}}}
type Payload={front:string;back:string;fields:Partial<IdentityFields>;arabic:boolean}
const jpeg=/^[A-Za-z0-9+/]+={0,2}$/
export const nativeCamera=()=> (window as BridgeWindow).webkit?.messageHandlers?.iglCnie

export function parseNativeScan(input:unknown):Payload|null{
 if(typeof input!=='object'||!input)return null
 const p=input as Record<string,unknown>
 if(typeof p.front!=='string'||typeof p.back!=='string'||![p.front,p.back].every(s=>s.length>=8&&s.length<=6_000_000&&s.startsWith('/9j/')&&jpeg.test(s)))return null
 const fields:Partial<IdentityFields>={}
 if(p.fields&&typeof p.fields==='object'){
  const data=p.fields as Record<string,unknown>
  for(const key of ['first','last','firstAr','lastAr','cin','address'] as const){
   const raw=data[key]
   if(typeof raw!=='string'||!raw.trim()||raw.length>280)continue
   const value=key==='cin'?readIdentity(raw).cin:key==='address'?cleanPrintedAddress(raw):cleanPrintedName(raw,key.endsWith('Ar')?'ara':'fra')
   if(value)fields[key]=value
  }
 }
 return {front:p.front,back:p.back,fields,arabic:p.arabic===true}
}

export function requestNativeScan(signal:AbortSignal):Promise<Payload|null>{
 return new Promise((resolve,reject)=>{
  const bridge=nativeCamera()
  if(!bridge||signal.aborted){resolve(null);return}
  const ticket=crypto.randomUUID()
  const timer=window.setTimeout(()=>finish(null,new Error('Le scanner iPhone n’a pas répondu.')),5*60_000)
  const abort=()=>finish(null)
  function receive(message:Event){
   const detail=(message as CustomEvent).detail
   if(!detail||detail.ticket!==ticket)return
   if(detail.cancelled===true){finish(null);return}
   if(typeof detail.error==='string'){finish(null,new Error(detail.error));return}
   const parsed=parseNativeScan(detail)
   finish(parsed,parsed?undefined:new Error('Réponse du scanner iPhone non valide.'))
  }
  function finish(data:Payload|null,error?:Error){
   window.removeEventListener('igl:cnie:result',receive)
   signal.removeEventListener('abort',abort)
   clearTimeout(timer)
   if(error)reject(error);else resolve(data)
  }
  window.addEventListener('igl:cnie:result',receive)
  signal.addEventListener('abort',abort,{once:true})
  try{bridge.postMessage(ticket)}catch{finish(null,new Error('Impossible d’ouvrir le scanner iPhone.'))}
 })
}

export async function nativePhoto(jpeg64:string){
 const image=new Image()
 image.src='data:image/jpeg;base64,'+jpeg64
 await image.decode()
 const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight))
 const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale)
 canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
 return canvas
}

export function preferNativeFields(native:Partial<IdentityFields>,local:Partial<IdentityFields>):Partial<IdentityFields>{
 return {...local,...native}
}
