import {createWorker, PSM} from 'tesseract.js'
import {cleanPrintedAddress,cleanPrintedName,looksLikeCnieFront,readIdentity,type IdentityFields} from './identity'
import type {Frame} from './captureQuality'
import {placeLatinNames} from './cnieLayout'

export type ScanTarget='auto'|keyof IdentityFields
export type ScanStage='front-fr'|'front-ar'|'front-cin'|'back-address'
type ScanOptions={framed?:boolean; signal?:AbortSignal}
const nameRows=[{y:.18,h:.15},{y:.31,h:.135}] as const
export const printedZones:Record<ScanStage,Frame>={
 'front-fr':{x:.314,y:.158,w:.315,h:.326},
 'front-ar':{x:.613,y:.18,w:.387,h:.281},
 'front-cin':{x:.027,y:.829,w:.318,h:.16},
 'back-address':{x:.014,y:.414,w:.972,h:.224},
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
    const positioned=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))||[]
    if(rejectClipped&&positioned.some(l=>l.words.some(w=>w.bbox.x0<=2||w.bbox.x1>=source.width-2)))
      return {text:'',confidence:0,positioned:[]}
    if(!blocks||rejectClipped)return {text:data.text,confidence:data.confidence,positioned}
    const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))
      .filter(l=>l.confidence>=42).sort((a,b)=>a.bbox.y0-b.bbox.y0)
    return {text:lines?.length?lines.map(l=>l.text).join('\n'):data.confidence>=47?data.text:'',confidence:data.confidence,positioned}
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
      const clean=target==='address'?cleanPrintedAddress(data.text):target==='cin'?readIdentity(data.text).cin:cleanPrintedName(data.text,lang==='ara'?'ara':'fra')
      if(data.confidence>=50&&clean&&(target!=='cin'||/^[A-Z]{1,2}\d{4,8}$/.test(clean)))fields[target]=clean
    }else if(options.framed){
      model=side==='front'
      if(side==='front'){
        step('front-ar','Recto : lecture des deux lignes en arabe')
        const anchors:{first?:number;last?:number}={}
        await language('ara',PSM.SINGLE_LINE)
        for(const [i,key] of ['firstAr','lastAr'].entries()){
          const row=nameRows[i]
          const zone={...printedZones['front-ar'],...row}
          const source=cropped(image,zone,true)
          const data=await read(source,true,true)
          const value=cleanPrintedName(data.text,'ara')
          if(value&&data.confidence>=53){
            copy({[key]:value},['firstAr','lastAr'])
            const line=data.positioned[0]
            if(line){
              const y=row.y+row.h*(line.bbox.y0+line.bbox.y1)/(2*source.height)
              if(y>=(i===0?.208:.335)&&y<=(i===0?.335:.446))anchors[i===0?'first':'last']=y
            }
          }
        }

        step('front-fr','Recto : prénom et nom en français')
        await language('fra',PSM.SPARSE_TEXT)
        const zone=printedZones['front-fr']
        const names=cropped(image,zone,true)
        const data=await read(names,true)
        const candidates=data.positioned.flatMap(line=>{
          const value=cleanPrintedName(line.text,'fra')
          const words=line.words.filter(w=>w.confidence>=44)
          const ink=words.length?words.map(w=>w.bbox):[line.bbox]
          const top=Math.min(...ink.map(b=>b.y0)),bottom=Math.max(...ink.map(b=>b.y1))
          const y=zone.y+zone.h*(top+bottom)/(2*names.height)
          return value&&line.confidence>=50
            ?[{value,y,confidence:line.confidence}]:[]
        })
        copy(placeLatinNames(candidates,anchors),['first','last'])
        for(const [i,key] of (['first','last'] as const).entries()){
          if(fields[key])continue
          const anchor=anchors[key]
          // If OCR found an ambiguous line, do not read it a second time as a
          // different field. An anchored single-line read only covers this row.
          if(anchor===undefined||anchors.first===undefined||anchors.last===undefined)continue
          const expected=anchor+.027
          const other=anchors[i===0?'last':'first']
          const half=other===undefined?.039:Math.min(.048,Math.abs(anchor-other)*.44)
          const source=cropped(image,{...zone,y:expected-half,h:2*half},true)
          await run(worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE}))
          const line=await read(source)
          const value=cleanPrintedName(line.text,'fra')
          if(value&&value!==fields[i===0?'last':'first']&&line.confidence>=62)fields[key]=value
        }

        step('front-cin','Recto : numéro de CIN')
        await run(worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT}))
        const bottom=await read(cropped(image,printedZones['front-cin'],true),true)
        copy(readIdentity(bottom.text),['cin'])
        if(!fields.cin){
          const full=await read(image,true)
          copy(readIdentity(full.text),['cin'])
        }
      }else{
        step('back-address','Verso : adresse (العنوان)')
        const area=cropped(image,printedZones['back-address'])
        await language('ara',PSM.SINGLE_BLOCK)
        const data=await read(area,true)
        const fromLabel=readIdentity(data.text,'back').address
        if(fromLabel.length>=6)fields.address=fromLabel
        if(!fields.address){
          await language('ara+fra',PSM.SPARSE_TEXT)
          const wide=cropped(image,{x:.01,y:.33,w:.98,h:.32})
          const alternate=await read(wide,true)
          const labeled=readIdentity(alternate.text,'back').address
          if(labeled.length>=6)fields.address=labeled
          else {
            const address=cleanPrintedAddress(data.text)
            if(data.confidence>=48&&address.length>=6&&!/العنوان|adresse|الوالد|الحالة|etat civil|fils de|fille de/i.test(address))fields.address=address
          }
        }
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
