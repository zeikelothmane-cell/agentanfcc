import {useCallback,useEffect,useRef,useState} from 'react'
import type {ScanTarget} from './cinOcr'
import {cardFrame,inspectFrame} from './captureQuality'
type Box={x:number;y:number;w:number;h:number}
const full:Box={x:0,y:0,w:1,h:1}
const targets={auto:'Tous les champs de cette face',last:'Nom en français',first:'Prénom en français',lastAr:'Nom en arabe',firstAr:'Prénom en arabe',cin:'Numéro de CIN',address:'Adresse'}
export default function CardCapture({side,busy,onRead}:{side:'front'|'back';busy:boolean;onRead:(canvas:HTMLCanvasElement,side:'front'|'back',target:ScanTarget)=>Promise<void>}){
 const [source,setSource]=useState<HTMLCanvasElement|null>(null)
 const [preview,setPreview]=useState('')
 const [box,setBox]=useState<Box>(full)
 const [target,setTarget]=useState<ScanTarget>('auto')
 const [camera,setCamera]=useState(false)
 const [automatic,setAutomatic]=useState(true)
 const [hint,setHint]=useState('')
 const [guide,setGuide]=useState(full)
 const [torch,setTorch]=useState(false)
 const [canTorch,setCanTorch]=useState(false)
 const [error,setError]=useState('')
 const [loading,setLoading]=useState(false)
 const video=useRef<HTMLVideoElement>(null)
 const stream=useRef<MediaStream|null>(null)
 const start=useRef<{x:number;y:number}|null>(null)
 const alive=useRef(true)
 const opening=useRef(false)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stream.current?.getTracks().forEach(t=>t.stop())}},[])
 const stop=useCallback(()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setCamera(false);setTorch(false);setCanTorch(false)},[])
 async function toggleTorch(){
  const track=stream.current?.getVideoTracks()[0]
  if(!track)return
  try{await track.applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});setTorch(!torch)}
  catch{setError('Flash indisponible sur cette caméra. Éclairez la carte sans reflet.');setCanTorch(false)}
 }
 const prepare=useCallback((image:CanvasImageSource,width:number,height:number,region:Box=full)=>{
  const w=width*region.w,h=height*region.h,scale=Math.min(1,2400/Math.max(w,h));const c=document.createElement('canvas')
  c.width=Math.round(w*scale);c.height=Math.round(h*scale);c.getContext('2d')!.drawImage(image,width*region.x,height*region.y,w,h,0,0,c.width,c.height)
  setSource(c);setPreview(c.toDataURL('image/jpeg',.92));setBox(full);setTarget('auto');return c
 },[])
 async function file(file:File){
  setError('');setLoading(true)
  const url=URL.createObjectURL(file)
  try{
   const img=new Image();img.src=url;await img.decode()
   if(!alive.current)return
   const c=prepare(img,img.naturalWidth,img.naturalHeight)
   await onRead(c,side,'auto')
  }catch{setError('Photo illisible. Choisissez une image JPG/PNG ou prenez une nouvelle photo.')}
  finally{URL.revokeObjectURL(url);if(alive.current)setLoading(false)}
 }
 async function openCamera(){
  if(opening.current||stream.current)return
  opening.current=true
  setError('')
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})
   if(!alive.current){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media
   const capabilities=media.getVideoTracks()[0]?.getCapabilities?.() as (MediaTrackCapabilities & {torch?:boolean})|undefined
   setCanTorch(capabilities?.torch===true);setHint('Placez la carte dans le cadre, sur un fond uni.');setCamera(true)
  }catch{setError('Caméra inaccessible. Autorisez la caméra dans le navigateur ou utilisez Galerie / fichier.')}
  finally{opening.current=false}
 }
 useEffect(()=>{if(camera&&video.current){video.current.srcObject=stream.current;void video.current.play().catch(()=>setError('Impossible de démarrer la caméra.'))}},[camera])
 const latestRead=useRef(onRead)
 useEffect(()=>{latestRead.current=onRead},[onRead])
 const capture=useCallback((auto:boolean)=>{
  const v=video.current
  if(!stream.current||!v?.videoWidth||!v.videoHeight)return
  const box=cardFrame(v.videoWidth,v.videoHeight)
  // Leave margin for slight misalignment. Manual fallback retains the full photo.
  const padX=box.w*.07,padY=box.h*.07
  const region=auto?{x:box.x-padX,y:box.y-padY,w:box.w+2*padX,h:box.h+2*padY}:full
  const c=prepare(v,v.videoWidth,v.videoHeight,region)
  stop()
  void latestRead.current(c,side,'auto')
 },[prepare,side,stop])
 useEffect(()=>{
  if(!camera||busy)return
  const sample=document.createElement('canvas')
  const ctx=sample.getContext('2d',{willReadFrequently:true})
  if(!ctx)return
  let previous:Uint8Array|undefined,stable=0,guideKey=''
  const timer=window.setInterval(()=>{
   const v=video.current
   if(!stream.current||!v||v.readyState<2||!v.videoWidth)return
   const width=144,height=Math.max(84,Math.round(width*v.videoHeight/v.videoWidth))
   const box=cardFrame(v.videoWidth,v.videoHeight)
   const key=v.videoWidth+':'+v.videoHeight
   if(key!==guideKey){setGuide(box);guideKey=key;stable=0;previous=undefined}
   if(!automatic||document.hidden){stable=0;previous=undefined;return}
   if(sample.width!==width||sample.height!==height){sample.width=width;sample.height=height}
   ctx.drawImage(v,0,0,width,height)
   const rgba=ctx.getImageData(0,0,width,height).data
   const luma=new Uint8Array(width*height)
   for(let i=0;i<luma.length;i++)luma[i]=(rgba[i*4]*77+rgba[i*4+1]*150+rgba[i*4+2]*29)>>8
   const quality=inspectFrame(luma,width,height,box,previous)
   previous=luma
   stable=quality.framed&&quality.steady?stable+1:0
   setHint(quality.framed?'Ne bougez plus…':'Alignez les quatre bords sur le cadre, sans reflet.')
   if(stable>=4)capture(true)
  },170)
  return()=>window.clearInterval(timer)
 },[camera,automatic,busy,capture])
 function crop(){
  if(!source)return
  const c=document.createElement('canvas');const w=source.width*box.w,h=source.height*box.h
  const scale=Math.min(3,Math.max(1,1800/w))
  c.width=Math.round(w*scale);c.height=Math.round(h*scale)
  c.getContext('2d')!.drawImage(source,box.x*source.width,box.y*source.height,w,h,0,0,c.width,c.height)
  void onRead(c,side,target)
 }
 function point(e:React.PointerEvent<HTMLDivElement>){const r=e.currentTarget.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
 return <fieldset disabled={busy||loading} className="min-w-0 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
  <legend className="px-2 font-semibold">{side==='front'?'Recto — noms et CIN':'Verso — adresse'}</legend>
  {!preview&&<div className="flex aspect-[1.586] items-center justify-center rounded-xl border-2 border-dashed border-emerald-300 bg-white p-6 text-center text-slate-500">{side==='front'?'بطاقة التعريف الوطنية\nCarte nationale — recto':'العنوان\nCarte nationale — verso'}</div>}
  {preview&&<div className="relative overflow-hidden rounded-xl border bg-white" style={{touchAction:'none'}} onPointerDown={e=>{if(busy)return;start.current=point(e);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(!start.current||busy)return;const p=point(e);setBox({x:Math.min(start.current.x,p.x),y:Math.min(start.current.y,p.y),w:Math.abs(p.x-start.current.x),h:Math.abs(p.y-start.current.y)})}} onPointerUp={()=>{start.current=null;if(box.w<.03||box.h<.03)setBox(full)}} onPointerCancel={()=>{start.current=null;setBox(full)}}>
   <img src={preview} alt={side==='front'?'Recto de la CIN à lire':'Verso de la CIN à lire'} className="block w-full select-none" draggable={false}/>
   <div className="pointer-events-none absolute border-2 border-emerald-500 bg-emerald-300/10" style={{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'}}/>
  </div>}
  <div className="flex flex-wrap gap-2">
   <button type="button" className="rounded-lg border bg-white p-2" onClick={()=>void openCamera()}>📷 Caméra</button>
   <label className="cursor-pointer rounded-lg border bg-white p-2">Galerie / fichier<input aria-label={'Choisir le '+(side==='front'?'recto':'verso')} className="sr-only" type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void file(f)}}/></label>
  </div>
  {camera&&<div className="space-y-2">
   <div className="relative"><video ref={video} autoPlay playsInline muted className="block w-full rounded-xl"/><div aria-hidden="true" className="pointer-events-none absolute rounded-xl border-2 border-white" style={{left:guide.x*100+'%',top:guide.y*100+'%',width:guide.w*100+'%',height:guide.h*100+'%'}}/></div>
   <p role="status" className="text-sm">{automatic?hint:'Cadrez la carte entière, puis prenez la photo.'}</p>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)}/>Capture automatique</label>
   <div className="flex flex-wrap items-center gap-2"><button type="button" className="rounded-lg bg-forest p-2 text-white" onClick={()=>capture(false)}>Prendre la photo</button>
   {canTorch&&<button type="button" aria-pressed={torch} className="rounded-lg border p-2" onClick={()=>void toggleTorch()}>{torch?'Éteindre le flash':'Allumer le flash'}</button>}
   <button type="button" className="underline" onClick={stop}>Fermer</button></div>
  </div>}
  {preview&&<details><summary>Recadrer ou relire un champ</summary><p className="my-2 text-sm">Tracez un rectangle sur la photo autour de la carte ou du texte souhaité. Pour un seul champ, sélectionnez uniquement sa valeur, sans son libellé.</p><label>Champ à remplir<select className="input" value={target} onChange={e=>setTarget(e.target.value as ScanTarget)}>{Object.entries(targets).filter(([k])=>k==='auto'||(side==='back'?k==='address':k!=='address')).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="mt-2 flex flex-wrap gap-2"><button type="button" className="rounded-lg bg-forest p-2 text-white" onClick={crop}>Lire la sélection</button><button type="button" className="rounded-lg border p-2" onClick={()=>setBox(full)}>Image entière</button><button type="button" className="rounded-lg border p-2" onClick={()=>{if(!source)return;const c=document.createElement('canvas');c.width=source.height;c.height=source.width;const ctx=c.getContext('2d')!;ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(source,0,0);setSource(c);setPreview(c.toDataURL('image/jpeg',.92));setBox(full)}}>Pivoter ↻</button></div></details>}
  {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 </fieldset>
}
