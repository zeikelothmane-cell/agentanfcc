import {useCallback,useEffect,useRef,useState} from 'react'
import {ChevronLeft,CircleHelp,IdCard,X,Zap,ZapOff} from 'lucide-react'
import {cardFrame,inspectFrame} from './captureQuality'

type Side='front'|'back'
type Props={onClose:()=>void;onRead:(front:HTMLCanvasElement,back:HTMLCanvasElement)=>void}
type ImageSource={source:CanvasImageSource;width:number;height:number}
const ratio=1.586
const emptyHint='Rapprochez-vous de la caméra'

function drawFrame({source,width,height}:ImageSource,context:CanvasRenderingContext2D,outW:number,outH:number){
 const w=Math.min(width,height*outW/outH),h=w*outH/outW
 context.drawImage(source,(width-w)/2,(height-h)/2,w,h,0,0,outW,outH)
}

export default function CardCapture({onClose,onRead}:Props){
 const [side,setSide]=useState<Side>('front')
 const [photo,setPhoto]=useState<HTMLCanvasElement|null>(null)
 const [preview,setPreview]=useState('')
 const [automatic,setAutomatic]=useState(true)
 const [hint,setHint]=useState(emptyHint)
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
 const front=useRef<HTMLCanvasElement|null>(null)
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
  setError('');setHint(emptyHint);setLoading(true)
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
  const timer=window.setTimeout(()=>void start(),0)
  return()=>{window.clearTimeout(timer);alive.current=false;stop();if(element?.open)element.close()}
 },[start,stop])

 useEffect(()=>{
  const v=video.current
  if(camera&&v){
   v.srcObject=stream.current
   void v.play().catch(()=>{if(alive.current&&video.current===v){setError('Impossible de démarrer la vidéo. Réessayez ou choisissez une image.');stop()}})
  }
 },[camera,stop])

 const review=useCallback((canvas:HTMLCanvasElement)=>{
  stop()
  setPhoto(canvas);setPreview(canvas.toDataURL('image/jpeg',.94));setError('');setTips(false)
 },[stop])

 const capture=useCallback(()=>{
  const v=video.current
  if(!stream.current||!v?.videoWidth||v.readyState<2)return
  const c=document.createElement('canvas')
  c.width=Math.round(Math.min(2000,v.videoWidth,v.videoHeight*ratio));c.height=Math.round(c.width/ratio)
  const context=c.getContext('2d')
  if(!context)return
  drawFrame({source:v,width:v.videoWidth,height:v.videoHeight},context,c.width,c.height)
  review(c)
 },[review])

 useEffect(()=>{
  if(!camera||!automatic||photo||tips)return
  const sample=document.createElement('canvas')
  const width=144,height=Math.round(width/ratio)
  sample.width=width;sample.height=height
  const context=sample.getContext('2d',{willReadFrequently:true})
  if(!context)return
  const guide=cardFrame(width,height)
  let previous:Uint8Array|undefined,stable=0
  const timer=window.setInterval(()=>{
   const v=video.current
   if(document.hidden||!stream.current||!v?.videoWidth||v.readyState<2){previous=undefined;stable=0;return}
   drawFrame({source:v,width:v.videoWidth,height:v.videoHeight},context,width,height)
   const rgba=context.getImageData(0,0,width,height).data
   const luma=new Uint8Array(width*height)
   for(let i=0;i<luma.length;i++)luma[i]=(rgba[i*4]*77+rgba[i*4+1]*150+rgba[i*4+2]*29)>>8
   const {framed,steady}=inspectFrame(luma,width,height,guide,previous)
   previous=luma
   stable=framed&&steady?stable+1:0
   setHint(framed?'Ne bougez plus…':emptyHint)
   if(stable>=4)capture()
  },170)
  return()=>window.clearInterval(timer)
 },[camera,automatic,photo,tips,capture])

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
 function retake(){setPhoto(null);setPreview('');void start()}
 function back(){
  if(tips){setTips(false);return}
  if(photo){retake();return}
  if(side==='back'&&front.current){setSide('front');review(front.current);return}
  onClose()
 }
 function accept(){
  if(!photo)return
  if(side==='front'){front.current=photo;setSide('back');setPhoto(null);setPreview('');void start();return}
  if(front.current){const first=front.current;front.current=null;stop();onRead(first,photo)}
 }
 async function toggleTorch(){
  const track=stream.current?.getVideoTracks()[0]
  if(!track)return
  try{await track.applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});if(stream.current?.getVideoTracks()[0]===track)setTorch(!torch)}
  catch{if(stream.current?.getVideoTracks()[0]===track){setCanTorch(false);setError('Flash indisponible. Éclairez la carte sans reflet.')}}
 }

 const face=side==='front'?'recto':'verso'
 const label=side==='front'?'Recto':'Verso'
 const guide=cardFrame(144,Math.round(144/ratio))
 const iconButton='grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
 return <dialog ref={dialog} aria-label="Scanner la carte d’identité" onCancel={e=>{e.preventDefault();onClose()}}
 className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-auto border-0 bg-black p-0 text-white backdrop:bg-black/70 sm:m-auto sm:h-[min(780px,calc(100dvh-32px))] sm:max-w-[510px] sm:rounded-2xl sm:bg-[#101523]">
  <section className="mx-auto flex min-h-full max-w-[510px] flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-9">
   <header className="flex items-center justify-between gap-2">
    <button type="button" aria-label="Retour" onClick={back} className={iconButton}><ChevronLeft size={28}/></button>
    {photo?<span className="text-sm text-white/70">{label} · {side==='front'?'1':'2'}/2</span>:<button type="button" onClick={()=>setAutomatic(v=>!v)} aria-pressed={automatic}
     className="flex items-center gap-2 rounded-full bg-[#252525] px-4 py-2 text-sm leading-tight sm:text-base"><span aria-hidden className={'size-2 rounded-full '+(automatic?'bg-white':'bg-white/40')}/>{automatic?'Autocapture activée':'Autocapture désactivée'}</button>}
    <button type="button" aria-label="Fermer le scanner" onClick={onClose} className={iconButton}><X size={24}/></button>
   </header>
   <div className="my-auto w-full py-6 sm:py-8">
    <p className={'mb-4 rounded-md px-4 py-3 text-center text-base leading-relaxed sm:text-lg '+(photo?'bg-white/5':'bg-[#242424]')}>
     {photo?'Assurez-vous que l’éclairage est suffisant et que les inscriptions sont clairement lisibles avant de poursuivre.':side==='front'?'Prenez une photo nette du recto de votre carte d’identité.':'Retournez la carte et prenez une photo nette du verso.'}
    </p>
    <div className="overflow-hidden rounded-[14px] border-[3px] border-white">
     <div className="relative aspect-[1.586] bg-[#181818]">
      {photo?<img src={preview} alt={'Aperçu du '+face} className="absolute inset-0 size-full object-contain"/>:camera?<video ref={video} autoPlay muted playsInline onCanPlay={()=>setReady(true)} className="absolute inset-0 size-full object-cover"/>:null}
      <div aria-hidden="true" className="pointer-events-none absolute" style={{left:guide.x*100+'%',top:guide.y*100+'%',width:guide.w*100+'%',height:guide.h*100+'%'}}>
       <i className="absolute left-0 top-0 size-4 rounded-tl-md border-l-[3px] border-t-[3px] border-white"/>
       <i className="absolute right-0 top-0 size-4 rounded-tr-md border-r-[3px] border-t-[3px] border-white"/>
       <i className="absolute bottom-0 left-0 size-4 rounded-bl-md border-b-[3px] border-l-[3px] border-white"/>
       <i className="absolute bottom-0 right-0 size-4 rounded-br-md border-b-[3px] border-r-[3px] border-white"/>
      </div>
      {!photo&&(ready&&automatic||loading)&&<p role="status" className="absolute inset-x-4 top-1/2 mx-auto w-fit max-w-[calc(100%-2rem)] -translate-y-1/2 rounded-md bg-black/65 px-3 py-2 text-center text-sm sm:text-base">{ready?hint:'Ouverture de la caméra…'}</p>}
     </div>
     <div className="flex items-center gap-3 bg-[#ededed] px-4 py-3 text-sm font-medium text-[#141414] sm:text-base"><IdCard aria-hidden size={30} className="shrink-0 text-[#4c1d95]"/>{label} de la carte d’identité</div>
    </div>
    {error&&<p role="alert" className="mt-3 text-center text-sm text-amber-200">{error}</p>}
    {!photo&&<div className="mt-5 text-center">
     <button type="button" aria-expanded={tips} onClick={()=>setTips(v=>!v)} className="mx-auto flex items-center gap-2 rounded px-2 py-1 text-[15px]"><CircleHelp aria-hidden size={19}/>Conseils de capture</button>
     {tips&&<p className="mt-2 text-sm text-white/75">Posez la carte sur un fond uni, rapprochez les quatre bords des repères et évitez les reflets.</p>}
     {(!camera&&!loading||tips)&&<div className="mt-3 flex flex-wrap justify-center gap-4 text-sm">
      {!camera&&!loading&&<button type="button" className="underline" onClick={()=>void start()}>Ouvrir la caméra</button>}
      <label className="cursor-pointer underline">Choisir dans la galerie<input aria-label={'Choisir le '+face} type="file" accept="image/*" className="sr-only" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void useFile(file)}}/></label>
     </div>}
    </div>}
   </div>
   <footer className="mt-auto pb-2">
    {photo?<div className="grid gap-3">
     <button type="button" onClick={accept} className="min-h-12 rounded-full bg-white px-4 py-3 font-semibold text-black">Utiliser cette photo</button>
     <button type="button" onClick={retake} className="min-h-12 rounded-full border-2 border-white px-4 py-3 font-semibold">Reprendre la photo</button>
    </div>:<div className="relative flex h-[78px] items-center justify-center">
     <button type="button" aria-label="Prendre la photo" disabled={!ready} onClick={capture} className="grid size-[70px] place-items-center rounded-full border-[3px] border-white disabled:opacity-35"><span aria-hidden className="size-[57px] rounded-full bg-white"/></button>
     {canTorch&&<button type="button" aria-label={torch?'Éteindre le flash':'Allumer le flash'} aria-pressed={torch} onClick={()=>void toggleTorch()} className={'absolute right-0 '+iconButton}>{torch?<ZapOff size={25}/>:<Zap size={25} fill="currentColor"/>}</button>}
    </div>}
   </footer>
  </section>
 </dialog>
}
