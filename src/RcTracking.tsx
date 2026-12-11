import {useState} from 'react'
import {ArrowUpRight,Copy} from 'lucide-react'
import GuidedDialog from './GuidedDialog'

export const rcTrackingUrl='https://servicesenligne.justice.gov.ma/#/suiviDemande'
export type RcTracking={code:string;email:string|null}
export function readRcTracking(code:string,email:string):RcTracking|null{
 const c=code.trim(),e=email.trim()
 return c.length>0&&c.length<=120&&!/[\u0000-\u001f\u007f]/.test(c)&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)?{code:c,email:e}:null
}
export default function RcTrackingDialog({tracking,close}:{tracking:RcTracking;close:()=>void}){
 const [status,setStatus]=useState('')
 async function copy(value:string,success:string){
  try{await navigator.clipboard.writeText(value);setStatus(success)}
  catch{setStatus('Copie automatique indisponible. Sélectionne le champ pour le copier manuellement.')}
 }
 return <GuidedDialog title="Suivre la demande RC" onCancel={close}>
  <div className="space-y-3">
   <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1">Code de demande<input readOnly dir="ltr" className="input" value={tracking.code} onFocus={e=>e.target.select()}/></label>
    <button type="button" className="guided-button guided-button-secondary" onClick={()=>void copy(tracking.code,'Code copié.')}><Copy size={15} aria-hidden="true"/> Copier le code</button>
   </div>
   {tracking.email&&<div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1">Adresse e-mail du dépôt<input readOnly dir="ltr" className="input" value={tracking.email} onFocus={e=>e.target.select()}/></label>
    <button type="button" className="guided-button guided-button-secondary" onClick={()=>void copy(tracking.email!,'E-mail copié.')}>Copier l’e-mail</button>
   </div>}
   <p className="text-sm text-slate-600">Le portail s’ouvre dans un autre onglet et le code est copié. Colle-le dans « Code de demande », puis copie et colle l’adresse e-mail{tracking.email?'':' utilisée au dépôt'}. Saisis le code de vérification sur le portail.</p>
   {status&&<p role="status">{status}</p>}
   <div className="guided-dialog-actions">
    <button type="button" className="guided-button guided-button-secondary" onClick={close}>Fermer</button>
    <a className="guided-button guided-button-primary" href={rcTrackingUrl} target="_blank" rel="noopener noreferrer"
     onClick={()=>void copy(tracking.code,'Code copié. Reviens ici pour copier l’e-mail.')}>Suivre la demande <ArrowUpRight size={16} aria-hidden="true"/></a>
   </div>
  </div>
 </GuidedDialog>
}

export function RcTrackingActions({tracking,primary=false}:{tracking:RcTracking;primary?:boolean}){
 const [details,setDetails]=useState(false),[status,setStatus]=useState('')
 async function copy(value:string,success:string){
  try{await navigator.clipboard.writeText(value);setStatus(success)}
  catch{setStatus('Copie indisponible. Ouvre « Code et e-mail » pour copier manuellement.')}
 }
 return <>
  <a className={'guided-button '+(primary?'guided-button-primary':'guided-button-secondary')}
   href={rcTrackingUrl} target="_blank" rel="noopener noreferrer"
   title="Ouvre le portail et copie le code de demande"
   onClick={()=>void copy(tracking.code,'Code copié. Après l’avoir collé, reviens ici pour copier l’e-mail.')}>
   Suivre la demande <ArrowUpRight size={16} aria-hidden="true"/>
  </a>
  {tracking.email&&<button type="button" className="dossier-edit guided-button guided-button-secondary" onClick={()=>void copy(tracking.email!,'E-mail copié.')}>Copier l’e-mail</button>}
  <button type="button" className="dossier-edit guided-button guided-button-secondary" onClick={()=>setDetails(true)}>Code et e-mail</button>
  {status&&<p role="status" className="w-full text-xs text-slate-600">{status}</p>}
  {details&&<RcTrackingDialog tracking={tracking} close={()=>setDetails(false)}/>}
 </>
}
