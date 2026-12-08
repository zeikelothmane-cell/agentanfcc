import {useCallback,useEffect,useRef,useState} from 'react'
import {ChevronLeft,CircleHelp,IdCard,X,Zap,ZapOff} from 'lucide-react'
import {cardFrame,inspectFrame,type Frame} from './captureQuality'
import {printedZones,recognizeCard,type ScanStage} from './cinOcr'
import {fieldsFromScanSide,type IdentityFields} from './identity'
import ScanReview from './ScanReview'
import {nativeCamera,nativePhoto,preferNativeFields,requestNativeScan} from './nativeCnie'

type Side='front'|'back'
type Values=Partial<IdentityFields>
type Shot={canvas:HTMLCanvasElement;framed:boolean;original?:HTMLCanvasElement}
type Props={onClose:()=>void;onRead:(fields:Values)=>void}
type ImageSource={source:CanvasImageSource;width:number;height:number}
const ratio=1.586

function drawFrame({source,width,height}:ImageSource,context:CanvasRenderingContext2D,outW:number,outH:number){
 const w=Math.min(width,height*outW/outH),h=w*outH/outW
 context.drawImage(source,(width-w)/2,(height-h)/2,w,h,0,0,outW,outH)
}

export default function CardCapture({onClose,onRead}:Props){
 const [iphone,setIphone]=useState(()=>!!nativeCamera())
 const [side,setSide]=useState<Side>('front')
 const [photo,setPhoto]=useState<HTMLCanvasElement|null>(null)
 const [preview,setPreview]=useState('')
 const [reading,setReading]=useState(false)
 const [reviewed,setReviewed]=useState<{front:HTMLCanvasElement;back:HTMLCanvasElement;fields:Values}|null>(null)
 const [progress,setProgress]=useState('')
 const [stage,setStage]=useState<ScanStage>('front-fr')
 const [framedPhoto,setFramedPhoto]=useState(false)
 const [error,setError]=useState('')
 const [camera,setCamera]=useState(false)
 const [ready,setReady]=useState(false)
 const [loading,setLoading]=useState(false)
 const [tips,setTips]=useState(false)
 const [torch,setTorch]=useState(false)
 const [canTorch,setCanTorch]=useState(false)
 const video=useRef<HTMLVideoElement>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 const stream=useRef<MediaStream|null>(null)
 const generation=useRef(0)
 const front=useRef<Shot|null>(null)
 const ocr=useRef<AbortController|null>(null)
 const alive=useRef(false)

 const stop=useCallback(()=>{
  generation.current++
  stream.current?.getTracks().forEach(track=>track.stop())
  stream.current=null
  if(alive.current){setCamera(false);setReady(false);setTorch(false);setCanTorch(false);setLoading(false)}
 },[])

 const start=useCallback(async()=>{
  stop()
  const current=generation.current
  setError('');setLoading(true)
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})
   if(!alive.current||current!==generation.current){media.getTracks().forEach(track=>track.stop());return}
   stream.current=media
   const capabilities=media.getVideoTracks()[0]?.getCapabilities?.() as (MediaTrackCapabilities & {torch?:boolean})|undefined
   setCanTorch(capabilities?.torch===true);setCamera(true)
  }catch{
   if(alive.current&&current===generation.current)setError('Caméra indisponible. Autorisez-la ou choisissez une image dans la galerie.')
  }finally{if(alive.current&&current===generation.current)setLoading(false)}
 },[stop])

 useEffect(()=>{
  alive.current=true
  const element=dialog.current
  if(element&&!element.open)element.showModal()
  // Wait until the component is mounted, so a closed dialog never requests a camera.
  const timer=window.setTimeout(()=>{if(!nativeCamera())void start()},0)
  return()=>{window.clearTimeout(timer);alive.current=false;ocr.current?.abort();stop();if(element?.open)element.close()}
 },[start,stop])

 useEffect(()=>{
  const v=video.current
  if(camera&&v){
   v.srcObject=stream.current
   void v.play().catch(()=>{if(alive.current&&video.current===v){setError('Impossible de démarrer la vidéo. Réessayez ou choisissez une image.');stop()}})
  }
 },[camera,stop])

 const review=useCallback((canvas:HTMLCanvasElement,framed=false,original?:HTMLCanvasElement)=>{
  if(side==='front'){
   front.current={canvas,framed,original}
   setSide('back');setError('');setTips(false)
   if(!stream.current)void start()
   return
  }
  const recto=front.current
  if(!recto||ocr.current)return
  stop()
  const run=new AbortController()
  ocr.current=run
  setError('');setTips(false);setReading(true)
  function show(shot:Shot,phase:ScanStage,message:string){
   setPhoto(shot.canvas);setPreview(shot.canvas.toDataURL('image/jpeg',.9))
   setFramedPhoto(shot.framed);setStage(phase);setProgress(message)
  }
  async function read(shot:Shot,face:Side){
   if(run.signal.aborted||!alive.current)return {}
   show(shot,face==='front'?'front-fr':'back-address',face==='front'?'Lecture des zones du recto…':'Lecture de l’adresse au verso…')
   try{
    const result=await recognizeCard(shot.canvas,face,'auto',(message,phase)=>{
     if(!run.signal.aborted&&alive.current){setProgress(message);setStage(phase)}
    },{framed:shot.framed,signal:run.signal})
    return fieldsFromScanSide(face,result.fields)
   }catch{return {}}
  }
  void (async()=>{
   const first=await read(recto,'front')
   const last=await read({canvas,framed},'back')
   if(!run.signal.aborted&&alive.current){
    const fields={...first,...last}
    ocr.current=null
    setReading(false)
    setReviewed({front:recto.original??recto.canvas,back:original??canvas,fields})
   }
  })()
 },[side,start,stop])

 const capture=useCallback(()=>{
  const v=video.current
  if(!stream.current||!v?.videoWidth||v.readyState<2)return
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(Math.min(1900,v.videoWidth,v.videoHeight*ratio));canvas.height=Math.round(canvas.width/ratio)
  drawFrame({source:v,width:v.videoWidth,height:v.videoHeight},canvas.getContext('2d')!,canvas.width,canvas.height)
  const sample=document.createElement('canvas')
  sample.width=144;sample.height=Math.round(144/ratio)
  const context=sample.getContext('2d',{willReadFrequently:true})!
  context.drawImage(canvas,0,0,sample.width,sample.height)
  const rgba=context.getImageData(0,0,sample.width,sample.height).data
  const luma=new Uint8Array(sample.width*sample.height)
  for(let i=0;i<luma.length;i++)luma[i]=(rgba[i*4]*77+rgba[i*4+1]*150+rgba[i*4+2]*29)>>8
  const guide=cardFrame(sample.width,sample.height)
  const found=inspectFrame(luma,sample.width,sample.height,guide).bounds
  // No wait for edge detection: the manual guide is the fallback crop.
  const b=found??{x:guide.x-.018,y:guide.y-.018,w:guide.w+.036,h:guide.h+.036}
  const card=document.createElement('canvas')
  card.width=Math.round(canvas.width*b.w);card.height=Math.round(canvas.height*b.h)
  card.getContext('2d')!.drawImage(canvas,canvas.width*b.x,canvas.height*b.y,canvas.width*b.w,canvas.height*b.h,0,0,card.width,card.height)
  review(card,true,canvas)
 },[review])

 async function useNative(){
  if(ocr.current)return
  const run=new AbortController()
  ocr.current=run
  stop();setReading(true);setError('');setProgress('Ouverture de la caméra iPhone…')
  try{
   const result=await requestNativeScan(run.signal)
   if(!result||run.signal.aborted||!alive.current)return
   const [recto,verso]=await Promise.all([nativePhoto(result.front),nativePhoto(result.back)])
   if(run.signal.aborted||!alive.current)return
   setProgress(result.arabic?'Vérification des champs manquants…':'Lecture locale de secours pour les champs manquants…')
   const missing=(Object.keys(result.fields).length<6)
   let fallback:Values={}
   if(missing){
    for(const [face,canvas,keys] of [
     ['front',recto,['first','last','firstAr','lastAr','cin']],
     ['back',verso,['address']],
    ] as const){
     if(run.signal.aborted||keys.every(key=>result.fields[key]))continue
     try{
      const read=await recognizeCard(canvas,face,'auto',(message)=>setProgress(message),{framed:true,signal:run.signal})
      fallback={...fallback,...fieldsFromScanSide(face,read.fields)}
     }catch{/* Keep the Apple results; missing fields remain editable. */}
    }
   }
   if(!run.signal.aborted&&alive.current)setReviewed({front:recto,back:verso,fields:preferNativeFields(result.fields,fallback)})
  }catch(error){
   if(!run.signal.aborted&&alive.current)setError(error instanceof Error?error.message:'Scanner iPhone indisponible.')
  }finally{
   if(ocr.current===run)ocr.current=null
   if(!run.signal.aborted&&alive.current)setReading(false)
  }
 }

 async function useFile(file:File){
  stop();setLoading(true);setError('')
  const current=generation.current
  const url=URL.createObjectURL(file)
  try{
   const image=new Image();image.src=url;await image.decode()
   if(!alive.current||current!==generation.current)return
   const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight))
   const canvas=document.createElement('canvas')
   canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale)
   canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
   review(canvas)
  }catch{if(alive.current&&current===generation.current)setError('Image illisible. Choisissez une photo nette au format JPG ou PNG.')}
  finally{URL.revokeObjectURL(url);if(alive.current&&current===generation.current)setLoading(false)}
 }
 function retake(){
  ocr.current?.abort();ocr.current=null;front.current=null
  setSide('front');setReviewed(null);setReading(false);setPhoto(null);setPreview('');setError('');if(!iphone)void start()
 }
 function back(){
  if(tips){setTips(false);return}
  if(side==='back'||photo){retake();return}
  onClose()
 }
 async function toggleTorch(){
  const track=stream.current?.getVideoTracks()[0]
  if(!track)return
  try{await track.applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});if(stream.current?.getVideoTracks()[0]===track)setTorch(!torch)}
  catch{if(stream.current?.getVideoTracks()[0]===track){setCanTorch(false);setError('Flash indisponible. Éclairez la carte sans reflet.')}}
 }

 const isFront=photo?stage!=='back-address':side==='front'
 const face=isFront?'recto':'verso'
 const label=isFront?'Recto':'Verso'
 const guide=cardFrame(144,Math.round(144/ratio))
 const overlay=printedZones[stage]
 const previewRatio=photo?photo.width/photo.height:ratio
 const iconButton='grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
 return <dialog ref={dialog} aria-label="Scanner la carte d’identité" onCancel={e=>{e.preventDefault();onClose()}}
 className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-auto border-0 bg-black p-0 text-white backdrop:bg-black sm:backdrop:bg-black/70 sm:m-auto sm:h-[min(780px,calc(100dvh-32px))] sm:max-w-[510px] sm:rounded-2xl sm:bg-[#101523]">
  <section className="mx-auto flex min-h-full max-w-[510px] flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-9">
   <header className="flex items-center justify-between gap-2">
    <button type="button" aria-label="Retour" onClick={back} className={iconButton}><ChevronLeft size={28}/></button>
    <span className="text-sm text-white/75">{reviewed?'Relecture':label+' · '+(isFront?'1':'2')+'/2'}</span>
    <button type="button" aria-label="Fermer le scanner" onClick={onClose} className={iconButton}><X size={24}/></button>
   </header>
   {iphone&&!reviewed?<div className="m-auto w-full space-y-4 py-8">
     <h2 className="text-lg font-semibold">Scanner la CIN avec l’iPhone</h2>
     <p className="text-sm text-white/75">Scannez les deux faces avec la caméra Apple. Vérifiez les champs avant de remplir le formulaire.</p>
     <button type="button" disabled={reading} onClick={()=>void useNative()} className="min-h-12 w-full rounded-full bg-white px-4 py-3 font-semibold text-black disabled:opacity-50">Ouvrir le scanner iPhone</button>
     {reading&&<p role="status">{progress}</p>}
     {error&&<p role="alert" className="text-amber-200">{error}</p>}
     <button type="button" disabled={reading} onClick={()=>{setIphone(false);void start()}} className="underline disabled:opacity-50">Utiliser le scanner web</button>
   </div>:reviewed?<ScanReview front={reviewed.front} back={reviewed.back} values={reviewed.fields} onAccept={onRead} onRetake={retake}/>:<>
   <div className="my-auto w-full py-6 sm:py-8">
    <p className={'mb-4 rounded-md px-4 py-3 text-center text-base leading-relaxed sm:text-lg '+(photo?'bg-white/5':'bg-[#242424]')}>
     {photo?reading?'Lecture automatique en cours…':'Réessayez avec une photo nette.':side==='front'?'Placez le recto de votre CIN dans le cadre.':'Recto pris. Retournez la CIN et photographiez le verso.'}
    </p>
    <div className="overflow-hidden rounded-[14px] border-[3px] border-white">
     <div className="relative bg-[#181818]" style={{aspectRatio:previewRatio}}>
      {photo?<img src={preview} alt={'Aperçu du '+face} className="absolute inset-0 size-full object-contain"/>:camera?<video ref={video} autoPlay muted playsInline onCanPlay={()=>setReady(true)} className="absolute inset-0 size-full object-cover"/>:null}
      {!photo&&<div aria-hidden="true" className="pointer-events-none absolute" style={{left:guide.x*100+'%',top:guide.y*100+'%',width:guide.w*100+'%',height:guide.h*100+'%'}}>
       <i className="absolute left-0 top-0 size-4 rounded-tl-md border-l-[3px] border-t-[3px] border-white"/>
       <i className="absolute right-0 top-0 size-4 rounded-tr-md border-r-[3px] border-t-[3px] border-white"/>
       <i className="absolute bottom-0 left-0 size-4 rounded-bl-md border-b-[3px] border-l-[3px] border-white"/>
       <i className="absolute bottom-0 right-0 size-4 rounded-br-md border-b-[3px] border-r-[3px] border-white"/>
      </div>}
      {photo&&reading&&framedPhoto&&<div aria-hidden="true" className="pointer-events-none absolute rounded-md border-2 border-emerald-300 bg-emerald-300/15" style={{left:overlay.x*100+'%',top:overlay.y*100+'%',width:overlay.w*100+'%',height:overlay.h*100+'%'}}/>}
      {!photo&&loading&&<p role="status" className="absolute inset-x-4 top-1/2 mx-auto w-fit -translate-y-1/2 rounded-md bg-black/65 px-3 py-2 text-center text-sm">Ouverture de la caméra…</p>}
     </div>
     <div className="flex items-center gap-3 bg-[#ededed] px-4 py-3 text-sm font-medium text-[#141414] sm:text-base"><IdCard aria-hidden size={30} className="shrink-0 text-[#4c1d95]"/>{label} de la carte d’identité</div>
    </div>
    {photo&&reading&&<p role="status" className="mt-3 text-center text-sm text-emerald-200">{progress}</p>}
    {error&&<p role="alert" className="mt-3 text-center text-sm text-amber-200">{error}</p>}
    {!photo&&<div className="mt-5 text-center">
     <button type="button" aria-expanded={tips} onClick={()=>setTips(v=>!v)} className="mx-auto flex items-center gap-2 rounded px-2 py-1 text-[15px]"><CircleHelp aria-hidden size={19}/>Conseils de capture</button>
     {tips&&<p className="mt-2 text-sm text-white/75">Posez la carte sur un fond uni contrasté. Laissez un peu d’espace autour des quatre bords, sans reflet.</p>}
     {(!camera&&!loading||tips)&&<div className="mt-3 flex flex-wrap justify-center gap-4 text-sm">
      {!camera&&!loading&&<button type="button" className="underline" onClick={()=>void start()}>Ouvrir la caméra</button>}
      <label className="cursor-pointer underline">Choisir dans la galerie<input aria-label={'Choisir le '+face} type="file" accept="image/*" className="sr-only" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void useFile(file)}}/></label>
     </div>}
    </div>}
   </div>
   <footer className="mt-auto pb-2">
    {photo?(reading?null:<button type="button" onClick={retake} className="min-h-12 w-full rounded-full border-2 border-white px-4 py-3 font-semibold">Reprendre les photos</button>):<div className="relative flex h-[78px] items-center justify-center">
     <button type="button" aria-label={'Photographier le '+face} disabled={!ready} onClick={capture} className="grid size-[70px] place-items-center rounded-full border-[3px] border-white disabled:opacity-35"><span aria-hidden className="size-[57px] rounded-full bg-white"/></button>
     {canTorch&&<button type="button" aria-label={torch?'Éteindre le flash':'Allumer le flash'} aria-pressed={torch} onClick={()=>void toggleTorch()} className={'absolute right-0 '+iconButton}>{torch?<ZapOff size={25}/>:<Zap size={25} fill="currentColor"/>}</button>}
    </div>}
   </footer></>}
  </section>
 </dialog>
}
