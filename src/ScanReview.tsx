import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {recognizeCard} from './cinOcr'
import type {IdentityFields} from './identity'

const labels={first:'Prénom en français',last:'Nom en français',firstAr:'Prénom en arabe',lastAr:'Nom en arabe',cin:'Numéro de CIN',address:'Adresse du verso'} as const
type Key=keyof IdentityFields
type Point={x:number;y:number}
export function selectedArea(a:Point,b:Point){
 return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}
}
const btn='min-h-11 rounded-lg border border-white/40 px-3 py-2 text-sm font-medium'
export default function ScanReview({front,back,values,onAccept,onRetake}:{
 front:HTMLCanvasElement;back:HTMLCanvasElement;values:Partial<IdentityFields>
 onAccept:(fields:Partial<IdentityFields>)=>void;onRetake:()=>void
}){
 const [fields,setFields]=useState(values)
 const [target,setTarget]=useState<Key|null>(null)
 const [start,setStart]=useState<Point|null>(null),[end,setEnd]=useState<Point|null>(null)
 const [preview,setPreview]=useState('')
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const heading=useRef<HTMLHeadingElement>(null)
 const panel=useRef<HTMLElement>(null)
 const pointer=useRef<number|null>(null)
 const run=useRef<AbortController|null>(null)
 const canvas=target==='address'?back:front
 const box=start&&end?selectedArea(start,end):null
 useEffect(()=>{heading.current?.focus();return()=>run.current?.abort()},[])
 useEffect(()=>{if(target)panel.current?.scrollIntoView({block:'start'})},[target])
 function select(key:Key){
  run.current?.abort();run.current=null;setBusy(false)
  setTarget(key);setStart(null);setEnd(null);setNotice('')
  setPreview((key==='address'?back:front).toDataURL('image/jpeg',.9))
 }
 function point(e:PointerEvent<HTMLDivElement>){
  const bounds=e.currentTarget.getBoundingClientRect()
  const clamp=(value:number)=>Math.max(0,Math.min(1,value))
  return {x:clamp((e.clientX-bounds.left)/bounds.width),y:clamp((e.clientY-bounds.top)/bounds.height)}
 }
 function update(key:Key,value:string){setFields(old=>({...old,[key]:value}))}
 async function reread(){
  if(!target||!box||box.w<.035||box.h<.027||busy)return
  const crop=document.createElement('canvas')
  crop.width=Math.round(box.w*canvas.width);crop.height=Math.round(box.h*canvas.height)
  crop.getContext('2d')!.drawImage(canvas,box.x*canvas.width,box.y*canvas.height,box.w*canvas.width,box.h*canvas.height,0,0,crop.width,crop.height)
  const controller=new AbortController();run.current=controller;setBusy(true);setNotice('Lecture de la sélection…')
  try{
   const r=await recognizeCard(crop,target==='address'?'back':'front',target,()=>{},{signal:controller.signal})
   if(!controller.signal.aborted){
    const value=r.fields[target]
    if(value){update(target,value);setNotice('Champ mis à jour. Vérifiez le texte ci-dessous.')}
    else setNotice('Zone non lue. Sélectionnez la ligne plus précisément ou corrigez le champ au clavier.')
   }
  }catch{if(!controller.signal.aborted)setNotice('Lecture impossible. Vous pouvez corriger le champ au clavier.')}
  finally{if(!controller.signal.aborted)setBusy(false)}
 }
 function accept(){
  const output:Partial<IdentityFields>={}
  for(const key of Object.keys(labels) as Key[]){
   const value=fields[key]?.trim()
   if(value)output[key]=value
  }
  onAccept(output)
 }
 return <div className="mt-4 space-y-4 pb-4">
   <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">Vérifier les champs lus</h2>
   <p className="text-sm text-white/75">Corrigez une case au clavier ou relisez seulement sa ligne sur la photo déjà prise.</p>
   {target&&<section ref={panel} aria-label="Relire sur la photo" className="space-y-2 rounded-xl border border-white/25 p-2">
    <h3 className="text-sm font-semibold">{labels[target]}</h3>
    <p className="text-sm text-white/75">Entourez la ligne avec le doigt, puis appuyez sur « Lire cette zone ».</p>
    <div className="relative touch-none select-none overflow-hidden rounded bg-neutral-800" style={{aspectRatio:canvas.width/canvas.height}}
     data-testid="scan-selection"
     onPointerDown={e=>{if(busy||pointer.current!==null)return;pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);const p=point(e);setStart(p);setEnd(p)}}
     onPointerMove={e=>{if(pointer.current===e.pointerId)setEnd(point(e))}}
     onPointerUp={e=>{if(pointer.current!==e.pointerId)return;setEnd(point(e));pointer.current=null}}
     onPointerCancel={()=>{pointer.current=null;setStart(null);setEnd(null)}}>
     <img src={preview} alt={target==='address'?'Photo du verso':'Photo du recto'} draggable={false} className="pointer-events-none absolute inset-0 size-full"/>
     {box&&<div className="pointer-events-none absolute border-2 border-emerald-300 bg-emerald-300/25" style={{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'}}/>}
    </div>
    <button type="button" className={btn+' disabled:opacity-40'} onClick={()=>void reread()} disabled={busy||!box||box.w<.035||box.h<.027}>Lire cette zone</button>
    {notice&&<p role="status" className="text-sm text-emerald-200">{notice}</p>}
    <label className="block text-sm">{labels[target]} à corriger
     <input dir="auto" value={fields[target]??''} onChange={e=>update(target,e.target.value)} className="mt-1 w-full rounded border border-white/40 bg-neutral-900 px-3 py-2"/>
    </label>
   </section>}
   <div className="grid gap-3">
    {(Object.keys(labels) as Key[]).map(key=><div className="grid grid-cols-[1fr_auto] items-end gap-2" key={key}>
      <label className="min-w-0 text-sm">{labels[key]}{!fields[key]&&<small className="ml-2 text-amber-200">Non lu</small>}
      <input dir="auto" value={fields[key]??''} onChange={e=>update(key,e.target.value)} className="mt-1 w-full rounded border border-white/40 bg-neutral-900 px-3 py-2"/>
      </label>
      <button type="button" className={btn} aria-label={'Relire : '+labels[key]} onClick={()=>select(key)}>Relire</button>
    </div>)}
   </div>
   <button type="button" onClick={accept} disabled={busy} className="min-h-12 w-full rounded-full bg-white px-4 py-3 font-semibold text-black disabled:opacity-50">Remplir le formulaire</button>
   <button type="button" onClick={onRetake} className={btn+' w-full'}>Reprendre les photos</button>
 </div>
}
