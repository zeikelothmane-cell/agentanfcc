import {useRef,useState,type FormEvent} from 'react'
import {emptyPortalForm,portalPayload,portalServices,type PortalForm,type PortalService} from './portalServices'

export default function PortalOperationForm({portal,initial,save,cancel}:{
 portal:PortalService;initial?:PortalForm;save:(value:ReturnType<typeof portalPayload>)=>Promise<void>;cancel:()=>void
}){
 const [form,setForm]=useState(initial??emptyPortalForm(portal))
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const writing=useRef(false)
 const [kindEntries]=useState(()=>Object.entries(portalServices[portal].options))
 function set(key:keyof PortalForm,value:string){setForm(old=>({...old,[key]:value}))}
 async function submit(e:FormEvent){
  e.preventDefault()
  if(writing.current)return
  let data:ReturnType<typeof portalPayload>
  try{data=portalPayload(portal,form)}catch(err){setError((err as Error).message);return}
  writing.current=true;setBusy(true);setError('')
  try{await save(data)}
  catch(err){setError(err instanceof Error?err.message:'Enregistrement impossible. Réessaie.')}
  finally{writing.current=false;setBusy(false)}
 }
 return <form className="space-y-3" onSubmit={e=>void submit(e)}>
  <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
   <label>Nom du client<input autoFocus autoComplete="off" className="input" required maxLength={120} value={form.lastName} onChange={e=>set('lastName',e.target.value)}/></label>
   <label>Prénom du client<input autoComplete="off" className="input" required maxLength={120} value={form.firstName} onChange={e=>set('firstName',e.target.value)}/></label>
   <label>Téléphone du client<input type="tel" autoComplete="off" className="input" required maxLength={32} value={form.phone} onChange={e=>set('phone',e.target.value)}/></label>
   <label>Frais de service (DH)<input className="input" required inputMode="decimal" maxLength={11} value={form.price} onChange={e=>set('price',e.target.value)}/></label>
   {kindEntries.length>1&&<label className="sm:col-span-2">Type de service<select className="input" value={form.kind} onChange={e=>set('kind',e.target.value)}>{kindEntries.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
  </fieldset>
  <p className="text-sm text-slate-600">Les coordonnées restent dans l’agent. Les frais facturés ne sont pas un paiement encaissé.</p>
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <div className="guided-dialog-actions">
   <button type="button" disabled={busy} className="guided-button guided-button-secondary" onClick={cancel}>Annuler</button>
   <button type="submit" disabled={busy} className="guided-button guided-button-primary">{busy?'Enregistrement…':initial?'Enregistrer les modifications':'Enregistrer l’opération'}</button>
  </div>
 </form>
}
