import {createWorker, PSM} from 'tesseract.js'
import {readIdentity, type IdentityFields} from './identity'
export type ScanTarget='auto'|keyof IdentityFields
export async function recognizeCard(image:HTMLCanvasElement,side:'front'|'back',target:ScanTarget,progress:(text:string)=>void) {
  // Upscale small scans before recognition; bound the dimensions on mobile devices.
  if(Math.max(image.width,image.height)<1800){
    const scale=Math.min(3,1800/Math.max(image.width,image.height))
    const enlarged=document.createElement('canvas')
    enlarged.width=Math.round(image.width*scale);enlarged.height=Math.round(image.height*scale)
    enlarged.getContext('2d')!.drawImage(image,0,0,enlarged.width,enlarged.height)
    image=enlarged
  }
  let stage='Préparation du lecteur'
  const worker=await createWorker(['fra','ara'],1,{
    workerPath:'/ocr/worker.min.js',corePath:'/ocr',langPath:'/ocr',workerBlobURL:false,
    logger:m=>{if(m.status==='recognizing text')progress(stage+' — '+Math.round(m.progress*100)+' %')}
  })
  const fields:Partial<IdentityFields>={};const texts:string[]=[]
  try {
    if(target!=='auto'){
      const lang=target.endsWith('Ar')?'ara':target==='address'?'fra+ara':'fra'
      await worker.reinitialize(lang)
      await worker.setParameters({tessedit_pageseg_mode:target==='address'?PSM.SINGLE_BLOCK:PSM.SINGLE_LINE,user_defined_dpi:'300'})
      stage='Lecture de la zone sélectionnée'
      const {data}=await worker.recognize(image)
      texts.push(data.text)
      const clean=data.text.trim().replace(/\s+/g,' ')
      const valid=target==='cin'?/^[A-Z]{1,2}\s*\d{4,8}$/.test(clean):target.endsWith('Ar')?/^[\u0621-\u065f '’\-]+$/.test(clean):target==='address'?clean.length>5:/^[A-Za-zÀ-ÖØ-öø-ÿ '’\-]+$/.test(clean)
      if(data.confidence>=45&&valid)fields[target]=target==='cin'?clean.replace(/\s/g,''):clean
    } else {
      // Separate language passes avoid Latin transliterations replacing printed Arabic.
      for(const lang of ['fra','ara']){
        stage=lang==='fra'?'Lecture du français':'Lecture de l’arabe'
        progress(stage)
        await worker.reinitialize(lang)
        await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT,user_defined_dpi:'300'})
        const {data}=await worker.recognize(image,{}, {text:true,blocks:true})
        texts.push(data.text)
        const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines)).filter(l=>l.confidence>=40).sort((a,b)=>a.bbox.y0-b.bbox.y0)
        const parsed=readIdentity(lines?.length?lines.map(l=>l.text).join('\n'):data.confidence>=45?data.text:'',side)
        for(const key of (lang==='fra'?['last','first','cin','address']:['lastAr','firstAr','address']) as (keyof IdentityFields)[]){
          if(parsed[key]&&!fields[key])fields[key]=parsed[key]
        }
      }
      // A block pass preserves MRZ and multi-line address order on the reverse side.
      if(side==='back'){
        stage='Lecture de l’adresse et de la zone de contrôle'
        progress(stage)
        await worker.reinitialize('fra+ara')
        await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,user_defined_dpi:'300'})
        const {data}=await worker.recognize(image)
        texts.push(data.text)
        const parsed=readIdentity(data.confidence>=35?data.text:'',side)
        for(const key of ['last','first','cin','address'] as const)if(parsed[key]&&!fields[key])fields[key]=parsed[key]
      }
    }
    return {fields,raw:texts.join('\n\n')}
  } finally {await worker.terminate()}
}
