import IdentityEntry, { emptyIdentity, arabicValues, type Identity } from './IdentityEntry'
import { useState, useEffect, useRef } from 'react'
import { supabase } from './session'
import type { Client } from './types'

import { normalizeTitle, officeOptions } from './conservations'
import TitlePaste from './TitlePaste'
import PortalLaunch from './PortalLaunch'
import ServiceRegister from './ServiceRegister'
import { duplicateTitle, titleKey } from './titleImport'
import { amount, businessDate, normalizeCpp, normalizePhone, officialUrl, serviceOptions, services, type AncfccService } from './ancfccServices'
type Title = { office: string; number: string; index: string; special: string }
type Saved = {service:AncfccService;phone:string|null;last_fr:string|null;first_fr:string|null;identity_number:string|null;id:string;client_id:string|null;last_ar:string;first_ar:string;address:string;email:string;titles:Title[];step:number;cpp:string;updated_at:string}
const emptyTitle = (): Title => ({office:'',number:'',index:'',special:''})
const steps = ['Préparer le formulaire','Vérifier les titres sur le portail','Valider le téléphone sur le portail','Payer sur la page bancaire','Conserver le reçu et le CPP','Attendre le SMS de disponibilité','Suivre et télécharger le certificat']
export default function GuidedRequest({clients}:{clients:Client[]}) {
 const [clientId,setClientId]=useState('')
 const [identity,setIdentity]=useState<Identity>(emptyIdentity)
 const [entryKey,setEntryKey]=useState(0)
 const {lastAr,firstAr}=arabicValues(identity)
 const address=identity.address
 const [email,setEmail]=useState('')
 const [titles,setTitles]=useState<Title[]>([emptyTitle()])
 const [step,setStep]=useState(0)
 const [cpp,setCpp]=useState('')
 const [service,setService]=useState<AncfccService>('property')
 const { indices: officeIndices, specials: officeSpecialIndices } = officeOptions(service)
 const [phone,setPhone]=useState('')
 const [fee,setFee]=useState('')
 const [revision,setRevision]=useState(0)
 const saving=useRef(false)
 const feeInput=useRef<HTMLInputElement>(null)
 const serviceInput=useRef<HTMLSelectElement>(null)
 const [titleCheck,setTitleCheck]=useState<{query:string;keys:string[]}>({query:'',keys:[]})
 const titleQuery=JSON.stringify(titles.filter(t=>t.office&&t.index&&t.number.trim()).map(titleKey))
 const duplicateKeys=titleCheck.query===titleQuery?titleCheck.keys:[]
 useEffect(()=>{
  const client=supabase
  const keys=JSON.parse(titleQuery) as string[]
  if(!client||!keys.length)return
  let active=true
  const wait=window.setTimeout(async()=>{
   const result=await client.from('ancfcc_daily_titles').select('title_key')
    .eq('business_date',businessDate()).filter('title_key','in','('+keys.map(key=>JSON.stringify(key)).join(',')+')')
   if(active&&!result.error)setTitleCheck({query:titleQuery,keys:result.data.map(row=>row.title_key)})
  },250)
  return()=>{active=false;window.clearTimeout(wait)}
 },[titleQuery,revision])
 const [registerMessage,setRegisterMessage]=useState('')
 const [saved,setSaved]=useState<Saved[]>([])
 const [id,setId]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [scanBusy,setScanBusy]=useState(false)
 async function load() {
  if(!supabase)return
  const {data,error}=await supabase.from('guided_cases').select('*').order('updated_at',{ascending:false})
  if(error){setMessage('Lecture impossible');return}
  setSaved((data||[]) as Saved[])
 }
 useEffect(()=>{void load()},[])
 function openCase(d:Saved){fillIdentity(d.client_id??'',d);setId(d.id);setClientId(d.client_id??'');setEmail(d.email);setTitles(d.titles.length?d.titles.map(title=>normalizeTitle(title,d.service)):[emptyTitle()]);setStep(d.step);setCpp(d.cpp||'');setFee('');setService(d.service||'property');setRegisterMessage('');setMessage('Dossier chargé')}
 function reset(){fillIdentity('');setId('');setClientId('');setEmail('');setTitles([emptyTitle()]);setStep(0);setCpp('');setFee('');setService('property');setRegisterMessage('');setMessage('Nouveau dossier')}
 async function save(){
  if(!supabase||(!clientId&&!id)||busy)return
  setBusy(true);setMessage('')
  try{
   const payload={client_id:clientId||null,last_fr:identity.last,first_fr:identity.first,identity_number:identity.cin,last_ar:lastAr,first_ar:firstAr,address,email,titles,step,cpp,service,phone,updated_at:new Date().toISOString()}
   const result=id?await supabase.from('guided_cases').update(payload).eq('id',id).select().single():await supabase.from('guided_cases').insert(payload).select().single()
   if(result.error)throw result.error
   setId(result.data.id);await load();setMessage('Dossier enregistré')
  }catch{setMessage('Échec de la sauvegarde. Réessayez.')}finally{setBusy(false)}
 }
 async function recordService(){
  if(!supabase||busy||scanBusy||saving.current)return
  const code=normalizeCpp(cpp)
  const telephone=normalizePhone(phone)
  const completeTitles=titles.filter(t=>t.office||t.index||t.number.trim()||t.special)
  if(!completeTitles.length||completeTitles.some(t=>!t.office||!t.index||!/^\d+$/.test(t.number))){
   setRegisterMessage('Renseignez la conservation, le numéro et l’indice de chaque titre foncier.')
   return
  }
  if(duplicateTitle(completeTitles)>=0){
   setRegisterMessage('Le même titre foncier figure plusieurs fois dans ce formulaire.')
   return
  }
  const price=fee.trim().replace(',','.')
  if(!identity.last.trim()||!identity.first.trim()||!/^\+?[0-9]{8,15}$/.test(telephone)||!code||code.length>100){
   setRegisterMessage('Vérifiez le nom, le prénom, le téléphone et le code CPP.')
   return
  }
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(price)){
   setRegisterMessage('Saisissez les frais de service en DH. Indiquez 0 si le service est offert.')
   feeInput.current?.focus()
   return
  }
  saving.current=true
  setBusy(true)
  setRegisterMessage('')
  try{
   const {error}=await supabase.from('ancfcc_service_register').insert({
    service,last_name:identity.last.trim(),first_name:identity.first.trim(),
    phone:telephone,cpp:code,service_fee:Number(price),title_keys:completeTitles.map(titleKey),
   })
   if(error?.code==='23505'){
    setRegisterMessage('Un titre foncier de ce dossier a déjà été enregistré aujourd’hui.')
    return
   }
   if(error)throw error
   reset()
   setRevision(value=>value+1)
   setMessage('')
   setRegisterMessage('Dossier enregistré. Le formulaire est prêt pour le client suivant.')
   requestAnimationFrame(()=>serviceInput.current?.focus())
  }catch{
   setRegisterMessage('Enregistrement indisponible. Les informations saisies sont conservées.')
  }finally{
   saving.current=false
   setBusy(false)
  }
 }
 async function removeDraft(){
  if(!supabase||!id||busy||!window.confirm('Supprimer définitivement ce brouillon ?'))return
  setBusy(true)
  try{
   const {data,error}=await supabase.from('guided_cases').delete().eq('id',id).select('id').maybeSingle()
   if(error||!data)throw new Error()
   reset()
   await load()
   setMessage('Brouillon supprimé.')
  }catch{setMessage('Suppression du brouillon impossible.')}
  finally{setBusy(false)}
 }
 function fillIdentity(value:string,snapshot?:Saved){
  const c=clients.find(c=>c.id===value)
  setPhone(snapshot?.phone??c?.phone??'')
  setEntryKey(old=>old+1)
  setIdentity({last:snapshot?.last_fr??c?.lastName??'',first:snapshot?.first_fr??c?.firstName??'',cin:snapshot?.identity_number??c?.cin??'',
    lastAr:(snapshot?snapshot.last_ar:c?.lastAr)||null,firstAr:(snapshot?snapshot.first_ar:c?.firstAr)||null,address:(snapshot?snapshot.address:c?.address)||''})

 }
 const change=(i:number,key:keyof Title,value:string)=>setTitles(old=>old.map((t,j)=>i===j?{...t,[key]:value}:t))
 return <section className="space-y-5">
 <h1 className="text-2xl font-bold text-forest">Assistant ANCFCC — parcours guidé</h1>
 <p className="rounded-xl bg-amber-50 p-4 text-sm">Saisissez les noms en français ou scannez la CIN, puis vérifiez les champs et renseignez les titres. Le favori remplit le formulaire dans votre navigateur.</p>
 <div className="space-y-3 rounded-2xl bg-white p-5">
 <p role="status" aria-live="polite">{registerMessage}</p>
 <label>Service demandé<select ref={serviceInput} className="input" disabled={busy||scanBusy} value={service} onChange={e=>{const next=e.target.value as AncfccService;setService(next);setTitles(old=>old.map(title=>normalizeTitle(title,next))) }}>
 {serviceOptions.map(option=><option key={option} value={option}>{services[option].label} · {amount(services[option].fee)} ANCFCC</option>)}
 </select></label>
 <button disabled={busy||scanBusy} onClick={reset} className="rounded-lg border p-2">Nouveau dossier</button>
 <label>Dossiers enregistrés<select disabled={busy||scanBusy} className="input" value={id} onChange={e=>{const d=saved.find(x=>x.id===e.target.value);if(d)openCase(d);else reset()}}><option value="">Nouveau dossier</option>{saved.map(d=><option key={d.id} value={d.id}>{d.last_fr||clients.find(c=>c.id===d.client_id)?.lastName||'Client'} · {d.titles.map(t=>t.number+'/'+t.index).join(', ')} · {new Date(d.updated_at).toLocaleDateString()}</option>)}</select></label>
 <label>Client<select className="input" value={clientId} disabled={scanBusy||busy} onChange={e=>{setId('');setClientId(e.target.value);fillIdentity(e.target.value);setEmail('');setTitles([emptyTitle()]);setCpp('');setFee('');setRegisterMessage('');setStep(0)}}><option value="">Choisir un client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></label>
 <IdentityEntry key={entryKey} value={identity} update={setIdentity} busy={busy||scanBusy} onScan={setScanBusy}/>
 <label>Téléphone du client<input className="input" type="tel" autoComplete="tel" disabled={busy} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
 <label>Email<input className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 </div>
 <div className="space-y-4 rounded-2xl bg-white p-5"><h2 className="font-bold">Titres fonciers</h2>
 {titles.map((t,i)=>{
 const indices=Object.hasOwn(officeIndices,t.office)?officeIndices[t.office]:[]
 const specials=Object.hasOwn(officeSpecialIndices,t.office)?officeSpecialIndices[t.office]:[]
 return <div key={i} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
 <label>Conservation foncière<select className="input" value={t.office} onChange={e=>{const office=e.target.value;setTitles(old=>old.map((row,j)=>j===i?{...row,office,index:'',special:''}:row))}}>
   <option value="">Choisir une conservation</option>
   {t.office&&!Object.hasOwn(officeIndices,t.office)&&<option value={t.office}>{t.office} (valeur enregistrée)</option>}
   {Object.keys(officeIndices).map(name=><option key={name}>{name}</option>)}
 </select></label>
 <label>Numéro<input className="input" inputMode="numeric" value={t.number} onChange={e=>change(i,'number',e.target.value.replace(/[^0-9]/g,''))}/></label>
 <label>Indice<select className="input" value={t.index} disabled={!t.office} onChange={e=>change(i,'index',e.target.value)}>
   <option value="">{t.office?'Choisir un indice':'Choisir d’abord la conservation'}</option>
   {t.index&&!indices.includes(t.index)&&<option value={t.index}>{t.index} (valeur enregistrée)</option>}
   {indices.map(value=><option key={value}>{value}</option>)}
 </select></label>
 <label>Indice spécial<select className="input" disabled={!t.office} value={t.special} onChange={e=>change(i,'special',e.target.value)}><option value="">Aucun</option>{t.special&&!specials.includes(t.special)&&<option value={t.special}>{t.special} (valeur enregistrée)</option>}{specials.map(value=><option key={value}>{value}</option>)}</select></label>
 {titles.length>1&&<button type="button" onClick={()=>setTitles(old=>old.filter((_,j)=>j!==i))}>Retirer ce titre</button>}
 </div>})}
 <button className="rounded-lg border p-3" onClick={()=>setTitles(old=>[...old,{...emptyTitle(),office:old[0]?.office||''}])}>+ Ajouter un titre</button>
 <TitlePaste service={service} titles={titles} setTitles={setTitles}/>
 {duplicateKeys.length>0&&<p role="alert" className="font-medium text-red-700">
  Déjà enregistré aujourd’hui : {titles.filter(t=>duplicateKeys.includes(titleKey(t))).map(t=>[t.office,t.number,t.index,t.special].filter(Boolean).join(' / ')).join(', ')}.
 </p>}
 {duplicateKeys.length===0&&<PortalLaunch service={service} draft={{fields:{TextBoxNom:identity.last,TextBoxPrenom:identity.first,TextBoxIdentifiant:identity.cin,TextBoxNomAr:lastAr,TextBoxPrenomAr:firstAr,TextBoxAdresse:address,TextBoxEmail:email},titles}}/>}
 {duplicateKeys.length===0&&<a href={officialUrl(service)} target="_blank" rel="noopener noreferrer" className="underline">Ouvrir le formulaire officiel — {services[service].label}</a>}
 </div>
 <div className="space-y-3 rounded-2xl bg-white p-5"><h2 className="font-bold">Suivi des étapes sur le portail</h2>
 {steps.map((s,i)=><label key={s} className="flex items-center gap-3"><input type="checkbox" checked={i<step} disabled={i>step} onChange={()=>setStep(i<step?i:i+1)}/>{s}</label>)}
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void recordService()}}>
 <label>Code de suivi CPP<input className="input" value={cpp} disabled={busy} maxLength={100} onChange={e=>setCpp(e.target.value)} onPaste={e=>{
  const code=normalizeCpp(e.clipboardData.getData('text'))
  if(!code||code.length>100)return
  e.preventDefault()
  setCpp(code)
  requestAnimationFrame(()=>feeInput.current?.focus())
 }} autoComplete="off" required/></label>
 {cpp.trim()&&<label>Combien avez-vous demandé au client en frais de service (DH) ?
 <input ref={feeInput} className="input" type="text" inputMode="decimal" maxLength={11} disabled={busy} value={fee} onChange={e=>setFee(e.target.value)} required/>
 </label>}
 <button disabled={busy||scanBusy||!cpp.trim()||duplicateKeys.length>0} className="w-full rounded-xl bg-forest p-3 text-white disabled:opacity-50">{busy?'Enregistrement…':'Enregistrer et ouvrir un nouveau formulaire'}</button>
 {registerMessage&&!registerMessage.startsWith('Dossier enregistré')&&<p role="alert">{registerMessage}</p>}
 </form>
 <a href="https://www.ancfcc.gov.ma/" target="_blank" rel="noopener noreferrer" className="block text-forest underline">Portail officiel — rubrique Suivre</a>
 <button disabled={busy||scanBusy||(!clientId&&!id)} onClick={save} className="w-full rounded-xl bg-forest p-3 text-white disabled:opacity-50">{busy?'Enregistrement…':'Enregistrer le brouillon'}</button>
 {id&&<button type="button" disabled={busy||scanBusy} className="text-red-700 underline" onClick={()=>void removeDraft()}>Supprimer le brouillon</button>}
 <p role="status">{message}</p>
 </div>
 <ServiceRegister revision={revision}/>
 </section>
}
