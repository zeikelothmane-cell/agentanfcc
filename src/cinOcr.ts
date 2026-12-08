import {createWorker, PSM} from 'tesseract.js'
import {cleanPrintedAddress,cleanPrintedName,looksLikeCnieFront,readIdentity,type IdentityFields} from './identity'
import type {Frame} from './captureQuality'

export type ScanTarget='auto'|keyof IdentityFields
export type ScanStage='front-fr'|'front-ar'|'front-cin'|'back-address'
type ScanOptions={framed?:boolean; frontModel?:boolean; signal?:AbortSignal}
const nameRows=[
  [{y:.195,h:.125},{y:.209,h:.113}],
  [{y:.316,h:.131},{y:.306,h:.105}],
] as const
export const printedZones:Record<ScanStage,Frame>={
 'front-fr':{x:.337,y:.195,w:.285,h:.252},
 'front-ar':{x:.645,y:.195,w:.355,h:.252},
 'front-cin':{x:.057,y:.88,w:.245,h:.089},
 'back-address':{x:.026,y:.434,w:.945,h:.166},
}

function cropped(image:HTMLCanvasElement,region:Frame,boost=false){
 const {width:w,height:h}=image
 const canvas=document.createElement('canvas')
 canvas.width=Math.round(w*region.w);canvas.height=Math.round(h*region.h)
 const context=canvas.getContext('2d')!
 if(boost)context.filter='grayscale(1) contrast(1.35)'
 context.drawImage(image,w*region.x,h*region.y,w*region.w,h*region.h,0,0,canvas.width,canvas.height)
 return canvas
}

export async function recognizeCard(image:HTMLCanvasElement,side:'front'|'back',target:ScanTarget,progress:(text:string,stage:ScanStage)=>void,options:ScanOptions={}) {
  if(Math.max(image.width,image.height)<1800){
    const scale=Math.min(3,1800/Math.max(image.width,image.height))
    const enlarged=document.createElement('canvas')
    enlarged.width=Math.round(image.width*scale);enlarged.height=Math.round(image.height*scale)
    enlarged.getContext('2d')!.drawImage(image,0,0,enlarged.width,enlarged.height)
    image=enlarged
  }
  let stage:ScanStage=side==='front'?'front-fr':'back-address'
  let activity='Préparation du lecteur'
  let aborted=false
  const signal=options.signal
  const worker=await createWorker(['fra','ara'],1,{
    workerPath:'/ocr/worker.min.js',corePath:'/ocr',langPath:'/ocr',workerBlobURL:false,
    logger:m=>{if(!signal?.aborted&&m.status==='recognizing text')progress(activity+' — '+Math.round(m.progress*100)+' %',stage)}
  })
  let rejectAbort:(reason:DOMException)=>void=()=>{}
  const interruption=new Promise<never>((_,reject)=>{rejectAbort=reject})
  // Attach a handler even before a worker task begins.
  void interruption.catch(()=>{})
  const abort=()=>{
    if(aborted)return
    aborted=true;rejectAbort(new DOMException('Lecture annulée','AbortError'))
    void worker.terminate().catch(()=>{})
  }
  signal?.addEventListener('abort',abort,{once:true})
  if(signal?.aborted)abort()
  const run=<T,>(promise:Promise<T>)=>Promise.race([promise,interruption])
  const fields:Partial<IdentityFields>={};const texts:string[]=[]
  let model=false
  function step(next:ScanStage,message:string){stage=next;activity=message;progress(message,next)}
  async function language(lang:string,psm:PSM){
    if(aborted)throw new DOMException('Lecture annulée','AbortError')
    await run(worker.reinitialize(lang))
    await run(worker.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'300'}))
  }
  async function read(source:HTMLCanvasElement,blocks=false,rejectClipped=false){
    const {data}=await run(worker.recognize(source,{}, {text:true,blocks}))
    texts.push(data.text)
    if(rejectClipped){
      const words=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)))||[]
      if(words.some(w=>w.bbox.x0<=2||w.bbox.x1>=source.width-2))return {text:'',confidence:0}
    }
    if(!blocks||rejectClipped)return {text:data.text,confidence:data.confidence}
    const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))
      .filter(l=>l.confidence>=42).sort((a,b)=>a.bbox.y0-b.bbox.y0)
    return {text:lines?.length?lines.map(l=>l.text).join('\n'):data.confidence>=47?data.text:'',confidence:data.confidence}
  }
  function copy(parsed:Partial<IdentityFields>,keys:(keyof IdentityFields)[]){
    for(const key of keys)if(!fields[key]&&parsed[key])fields[key]=parsed[key]
  }
  try {
    if(target!=='auto'){
      const lang=target.endsWith('Ar')?'ara':target==='address'?'fra+ara':'fra'
      await language(lang,target==='address'?PSM.SINGLE_BLOCK:PSM.SINGLE_LINE)
      step(target==='address'?'back-address':target==='cin'?'front-cin':lang==='ara'?'front-ar':'front-fr','Lecture de la zone sélectionnée')
      const data=await read(image)
      const clean=target==='address'?cleanPrintedAddress(data.text):target==='cin'?data.text.trim().replace(/\s/g,''):cleanPrintedName(data.text,lang==='ara'?'ara':'fra')
      if(data.confidence>=50&&clean&&(target!=='cin'||/^[A-Z]{1,2}\d{4,8}$/.test(clean)))fields[target]=clean
    }else if(side==='front'){
      step('front-fr','Recto : lecture du prénom et du nom en français')
      await language('fra',PSM.SPARSE_TEXT)
      const latin=await read(image,true)
      step('front-ar','Recto : lecture des deux lignes en arabe')
      await language('ara',PSM.SPARSE_TEXT)
      const arabic=await read(image,true)
      model=looksLikeCnieFront(latin.text+'\n'+arabic.text)
      const parsedLatin=readIdentity(latin.text,'front',model)
      const parsedArabic=readIdentity(arabic.text,'front',model)
      copy(parsedLatin,['cin'])
      // The zones are only used with the Moroccan heading and a camera frame.
      // A gallery image or an off-centre manual photo falls back to detected text.
      if(model&&options.framed){
        for(const [lang,phase,first,last] of [['ara','front-ar','firstAr','lastAr'],['fra','front-fr','first','last']] as const){
          await language(lang,PSM.SINGLE_LINE)
          for(const [idx,key] of [first,last].entries()){
            step(phase,idx===0?'Recto : lecture ciblée du prénom':'Recto : lecture ciblée du nom')
            let best:{value:string;confidence:number}|undefined
            for(const row of nameRows[idx]){
              const data=await read(cropped(image,{...printedZones[phase],...row},true),true,true)
              const value=cleanPrintedName(data.text,lang)
              if(!value||data.confidence<56)continue
              if(!best||(value.length>best.value.length&&value.includes(best.value))||(!best.value.includes(value)&&data.confidence>best.confidence))
                best={value,confidence:data.confidence}
              if(best.confidence>=89)break
            }
            const fallback=cleanPrintedName((lang==='ara'?parsedArabic:parsedLatin)[key],lang)
            if(best){
              // Prefer a complete reading over a matching fragment; never invent characters.
              fields[key]=fallback&&fallback.includes(best.value)?fallback:best.value
            }else if(lang==='fra'&&fallback){
              fields[key]=fallback
            }
          }
        }
        if(!fields.cin){
          step('front-cin','Recto : lecture du numéro de CIN')
          await language('fra',PSM.SINGLE_LINE)
          const data=await read(cropped(image,printedZones['front-cin'],true))
          const value=readIdentity(data.text).cin
          if(value&&data.confidence>=58)fields.cin=value
        }
      }else{
        copy(parsedLatin,['first','last'])
        copy(parsedArabic,['firstAr','lastAr'])
      }
    }else{
      step('back-address','Verso : recherche de la ligne d’adresse')
      if(options.frontModel&&options.framed){
        const area=cropped(image,printedZones['back-address'],true)
        await language('ara',PSM.SINGLE_BLOCK)
        const arabic=await read(area)
        const printed=cleanPrintedAddress(arabic.text)
        if(arabic.confidence>=56&&/[\u0621-\u064a]/.test(printed)&&printed.length>=6)fields.address=printed
        if(!fields.address){
          await language('fra',PSM.SINGLE_BLOCK)
          const latin=await read(area)
          const address=cleanPrintedAddress(latin.text)
          if(latin.confidence>=60&&address.length>=6)fields.address=address
        }
      }
      if(!fields.address){
        for(const lang of ['ara','fra']){
          await language(lang,PSM.SPARSE_TEXT)
          const data=await read(image,true)
          copy(readIdentity(data.text,'back'),['address'])
          if(fields.address)break
        }
      }
      if(!fields.address){
        await language('ara+fra',PSM.AUTO)
        const data=await read(image)
        if(data.confidence>=48)copy(readIdentity(data.text,'back'),['address'])
      }
    }
    return {fields,raw:texts.join('\n\n'),model}
  }finally{
    signal?.removeEventListener('abort',abort)
    if(!aborted)await worker.terminate()
  }
}
