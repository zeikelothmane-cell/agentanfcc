import {createWorker, PSM} from 'tesseract.js'
import {cleanPrintedAddress,cleanPrintedName,looksLikeCnieFront,readIdentity,type IdentityFields} from './identity'
import type {Frame} from './captureQuality'

export type ScanTarget='auto'|keyof IdentityFields
export type ScanStage='front-fr'|'front-ar'|'front-cin'|'back-address'
type ScanOptions={framed?:boolean; signal?:AbortSignal}
const nameRows=[{y:.195,h:.125},{y:.316,h:.131}] as const
export const printedZones:Record<ScanStage,Frame>={
 'front-fr':{x:.337,y:.195,w:.285,h:.252},
 'front-ar':{x:.645,y:.195,w:.355,h:.252},
 'front-cin':{x:.055,y:.867,w:.265,h:.113},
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
    }else if(options.framed){
      model=side==='front'
      if(side==='front'){
        // Pack only the required boxes into each OCR pass. Each line is mapped
        // back by its position, so an unreadable first line never shifts the next one.
        for(const [lang,phase,keys] of [
          ['fra','front-fr',['first','last','cin']],
          ['ara','front-ar',['firstAr','lastAr']],
        ] as const){
          step(phase,lang==='fra'?'Recto : prénom, nom et numéro de CIN':'Recto : prénom et nom en arabe')
          await language(lang,lang==='ara'?PSM.SINGLE_LINE:PSM.SPARSE_TEXT)
          const zones=[...nameRows.map(row=>({...printedZones[phase],...row})),...(lang==='fra'?[printedZones['front-cin']]:[])]
          const crops=zones.map(z=>cropped(image,z,true))
          if(lang==='ara'){
            for(const [i,key] of keys.entries()){
              const data=await read(crops[i],true,true)
              const value=cleanPrintedName(data.text,'ara')
              if(value&&data.confidence>=56)fields[key]=value
            }
            continue
          }
          const sheet=document.createElement('canvas')
          const strip=Math.max(...crops.map(c=>c.height))+44
          sheet.width=Math.max(...crops.map(c=>c.width))+48;sheet.height=strip*crops.length
          const ctx=sheet.getContext('2d')!
          ctx.fillStyle='#fff';ctx.fillRect(0,0,sheet.width,sheet.height)
          crops.forEach((crop,i)=>ctx.drawImage(crop,24,i*strip+22))
          const {data}=await run(worker.recognize(sheet,{}, {text:true,blocks:true}))
          const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))||[]
          const scores:Partial<Record<keyof IdentityFields,number>>={}
          for(const line of lines){
            const key=keys[Math.floor(((line.bbox.y0+line.bbox.y1)/2)/strip)]
            if(!key||line.confidence<52||(scores[key]||0)>=line.confidence)continue
            const name=key==='cin'?readIdentity(line.text).cin:cleanPrintedName(line.text,lang)
            if(name){fields[key]=name;scores[key]=line.confidence}
          }
          // A single-line pass can recover small print missed by sparse mode.
          if(keys.some(key=>!fields[key])){
            await run(worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE}))
            for(const [i,key] of keys.entries()){
              if(fields[key])continue
              if(key==='cin')step('front-cin','Recto : numéro de CIN')
              const line=await read(crops[i],true,true)
              const value=key==='cin'?readIdentity(line.text).cin:cleanPrintedName(line.text,lang)
              if(value&&line.confidence>=60)fields[key]=value
            }
          }
        }
      }else{
        step('back-address','Verso : adresse (العنوان)')
        const area=cropped(image,printedZones['back-address'],true)
        await language('ara+fra',PSM.SINGLE_BLOCK)
        const data=await read(area)
        const fromLabel=readIdentity(data.text,'back').address
        const address=fromLabel||cleanPrintedAddress(data.text)
        if(data.confidence>=54&&address.length>=6)fields.address=address
      }
    }else if(side==='front'){
      step('front-fr','Recto : prénom et nom en français')
      await language('fra',PSM.SPARSE_TEXT)
      const latin=await read(image,true)
      step('front-ar','Recto : prénom et nom en arabe')
      await language('ara',PSM.SPARSE_TEXT)
      const arabic=await read(image,true)
      model=looksLikeCnieFront(latin.text+'\n'+arabic.text)
      copy(readIdentity(latin.text,'front',model),['first','last','cin'])
      copy(readIdentity(arabic.text,'front',model),['firstAr','lastAr'])
    }else{
      step('back-address','Verso : recherche de l’adresse (العنوان)')
      await language('ara+fra',PSM.SPARSE_TEXT)
      const data=await read(image,true)
      copy(readIdentity(data.text,'back'),['address'])
      if(!fields.address){
        await run(worker.setParameters({tessedit_pageseg_mode:PSM.AUTO}))
        const full=await read(image)
        if(full.confidence>=48)copy(readIdentity(full.text,'back'),['address'])
      }
    }
    return {fields,raw:texts.join('\n\n'),model}
  }finally{
    signal?.removeEventListener('abort',abort)
    if(!aborted)await worker.terminate()
  }
}
