import {useEffect,useRef,useState,type FormEvent} from 'react'
import {createPortal} from 'react-dom'
import {Printer, PlusCircle, WalletCards} from 'lucide-react'
import {businessDate} from './ancfccServices'
import {supabase} from './session'
import GuidedDialog from './GuidedDialog'
import {cashKinds,cashMoney,cashTime,countTotal,denominations,entryTotal,payments,unitCents,type CashDay,type CashEntry,type CashKind,type Count,type Payment} from './cashRegister'
import './cashRegister.css'

export default function CashRegister(){
 const [day,setDay]=useState(businessDate),[register,setRegister]=useState<CashDay|null>(null),[revision,refresh]=useState(0)
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading'),[notice,setNotice]=useState('')
 const [counting,setCounting]=useState<'opening'|'closing'|null>(null),[voiding,setVoiding]=useState<CashEntry|null>(null)
 const [report,setReport]=useState(false)
 const today=businessDate()
 useEffect(()=>{
  if(!supabase){setState('error');return}
  let live=true
  setState('loading')
  void Promise.resolve(supabase.rpc('cash_register_read',{p_day:day})).then(({data,error})=>{
   if(!live)return
   if(error||!data){setRegister(null);setState('error');return}
   setRegister(data as CashDay);setState('ready')
  }).catch(()=>{if(live){setRegister(null);setState('error')}})
  return()=>{live=false}
 },[day,revision])
 useEffect(()=>{
  if(!report||state!=='ready'||!register?.is_admin||register.status==='absent')return
  document.body.classList.add('cash-report-mode')
  return()=>document.body.classList.remove('cash-report-mode')
 },[report,register,state])
 function changed(message:string){
  setNotice(message);refresh(n=>n+1)
 }
 const active=register?.day===day?register:null
 const ready=state==='ready'&&active
 return <section className="space-y-4" aria-label="Caisse journalière">
  <header className="studio-page-header"><div><h1>Caisse</h1><p>Fond d’ouverture, ventes Divers, mouvements et clôture.</p></div></header>
  <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4">
   <label>Journée à consulter<input className="input" type="date" value={day} max={today} onChange={e=>{
    if(e.target.value){setDay(e.target.value);setNotice('');setReport(false);setCounting(null);setVoiding(null)}
   }}/></label>
   <button type="button" className="guided-button guided-button-secondary" onClick={()=>{setDay(businessDate());refresh(n=>n+1)}}>Aujourd’hui / Actualiser</button>
  </div>
  {notice&&<p role="status" className="text-emerald-900">{notice}</p>}
  {state==='loading'&&<p role="status">Chargement de la caisse…</p>}
  {state==='error'&&<p role="alert">La caisse est indisponible. Actualise ou reconnecte-toi.</p>}
  {ready&&active.status==='absent'&&<div className="space-y-3 rounded-xl bg-white p-4">
   <p>Aucun fond de caisse enregistré pour cette journée.</p>
   {active.is_admin&&day===today?<button type="button" className="guided-button guided-button-primary" onClick={()=>setCounting('opening')}><WalletCards size={18}/> Ouvrir la caisse</button>:day===today?<p>Demande à l’administrateur d’ouvrir la caisse.</p>:null}
  </div>}
  {active&&active.status!=='absent'&&<>
   <div className="space-y-3 rounded-xl bg-white p-4">
    <p><strong>{active.status==='closed'?'Journée clôturée':'Caisse ouverte'}</strong></p>
    {active.is_admin&&<>
     <CashTotals day={active}/>
     <div className="flex flex-wrap gap-2">
      {active.status==='open'&&<button type="button" disabled={!ready} className="guided-button guided-button-primary" onClick={()=>setCounting('closing')}>Clôturer la journée</button>}
      <button type="button" className="guided-button guided-button-secondary" onClick={()=>setReport(v=>!v)}>{report?'Masquer le rapport':'Voir le rapport journalier'}</button>
     </div>
    </>}
   </div>
   {day===today&&active.status==='open'&&<CashEntryForm isAdmin={active.is_admin} disabled={!ready} onSaved={changed} suggestions={[...new Set(active.entries.filter(r=>r.kind==='sale'&&!r.voided).map(r=>r.label))]}/>}
   <section className="space-y-3 rounded-xl bg-white p-4">
    <h2 className="font-bold">{active.is_admin?'Journal des mouvements':'Mes mouvements'}</h2>
    {active.entries.length?<div className="overflow-x-auto"><EntryTable rows={active.entries} onVoid={active.is_admin&&active.status==='open'&&ready?setVoiding:undefined}/></div>:<p>Aucun mouvement enregistré.</p>}
   </section>
   {report&&active.is_admin&&ready&&<>
    <section className="space-y-3 rounded-xl bg-white p-4">
     <button type="button" className="guided-button guided-button-primary" onClick={()=>window.print()}><Printer size={18}/> Imprimer / PDF</button>
     <CashReport day={active}/>
    </section>
    {createPortal(<div className="cash-report-print"><CashReport day={active}/></div>,document.body)}
   </>}
  </>}
  {active?.is_admin&&counting&&<CountDialog mode={counting} day={active} close={()=>setCounting(null)} saved={()=>{setCounting(null);changed(counting==='opening'?'Fond de caisse enregistré.':'Journée clôturée.');if(counting==='closing')setReport(true)}} stale={()=>refresh(n=>n+1)}/>}
  {active?.is_admin&&voiding&&<VoidDialog entry={voiding} close={()=>setVoiding(null)} saved={()=>{setVoiding(null);changed('Mouvement annulé. Il reste dans le journal.')}}/>}
 </section>
}

function CashEntryForm({disabled,isAdmin,onSaved,suggestions}:{disabled:boolean;isAdmin:boolean;onSaved:(s:string)=>void;suggestions:string[]}){
 const [kind,setKind]=useState<CashKind>('sale'),[label,setLabel]=useState(''),[qty,setQty]=useState('1'),[price,setPrice]=useState(''),[payment,setPayment]=useState<Payment>('cash')
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const lock=useRef(false),attempt=useRef<{id:string;signature:string}|null>(null),labelField=useRef<HTMLInputElement>(null)
 const unit=unitCents(price),quantity=kind==='sale'?Number(qty):1
 const canTotal=unit!==null&&Number.isInteger(quantity)&&quantity>0
 async function submit(e:FormEvent){
  e.preventDefault()
  if(!supabase||lock.current||disabled)return
  const text=label.trim().replace(/\s+/g,' ')
  if(!text||text.length>180||unit===null||!Number.isInteger(quantity)||quantity<1||quantity>999){
   setError('Vérifie le libellé, la quantité et le prix.');return
  }
  const fields={p_kind:kind,p_label:text,p_qty:quantity,p_unit_cents:unit,p_payment:kind==='out'?'cash':payment}
  const signature=JSON.stringify(fields)
  if(attempt.current&&attempt.current.signature!==signature){setError('Un enregistrement reste à confirmer. Rétablis les valeurs précédentes et réessaie.');return}
  const id=attempt.current?.id??crypto.randomUUID()
  attempt.current={id,signature}
  lock.current=true;setBusy(true);setError('')
  try{
   const {data,error}=await supabase.rpc('cash_register_add',{p_id:id,...fields})
   if(error){
    if(['22023','42501','55000','23505'].includes(error.code))attempt.current=null
    throw Error(error.code==='55000'?'La caisse n’est plus ouverte. Actualise la journée.':error.code==='42501'?'Cette action est réservée à l’administrateur.':'Enregistrement non confirmé. Réessaie avec les mêmes valeurs.')
   }
   if(data!==true)throw Error('Enregistrement non confirmé. Réessaie avec les mêmes valeurs.')
   attempt.current=null
   setLabel('');setPrice('');setQty('1')
   onSaved('Mouvement enregistré.')
  }catch(e){setError(e instanceof Error?e.message:'Action indisponible.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <form className="space-y-3 rounded-xl bg-white p-4" onSubmit={e=>void submit(e)}>
  <h2 className="font-bold">Ajouter un mouvement</h2>
  <fieldset disabled={disabled||busy} className="grid gap-3 sm:grid-cols-2">
   <label>Type de mouvement<select aria-label="Type de mouvement" className="input" value={kind} onChange={e=>setKind(e.target.value as CashKind)}>
    <option value="sale">Divers · Vente librairie</option><option value="service">Encaissement d’un service</option>{isAdmin&&<option value="out">Sortie d’espèces</option>}
   </select></label>
   <label>{kind==='sale'?'Article':kind==='service'?'Service et référence (si disponible)':'Motif de la sortie'}
    <input ref={labelField} className="input" value={label} onChange={e=>setLabel(e.target.value)} list={kind==='sale'?'cash-articles':undefined} required maxLength={180}/></label>
   <datalist id="cash-articles">{suggestions.map(s=><option key={s} value={s}/>)}</datalist>
   {kind==='sale'&&<label>Quantité<input className="input" type="number" inputMode="numeric" min={1} max={999} step={1} required value={qty} onChange={e=>setQty(e.target.value)}/></label>}
   <label>{kind==='sale'?'Prix unitaire (DH)':'Montant (DH)'}<input className="input" inputMode="decimal" required maxLength={11} value={price} onChange={e=>setPrice(e.target.value)}/></label>
   {kind!=='out'&&<label>Moyen de paiement<select aria-label="Moyen de paiement" className="input" value={payment} onChange={e=>setPayment(e.target.value as Payment)}>{Object.entries(payments).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
  </fieldset>
  {kind==='service'&&<p className="text-sm text-slate-600">Note le paiement réellement reçu, une seule fois dans la caisse. Les montants de Finances ne sont pas ajoutés automatiquement.</p>}
  {canTotal&&<p className="font-semibold">Total : {cashMoney(unit*quantity)}</p>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <button disabled={disabled||busy} type="submit" className="guided-button guided-button-primary"><PlusCircle size={17}/> Enregistrer le mouvement</button>
 </form>
}

function CountDialog({mode,day,close,saved,stale}:{mode:'opening'|'closing';day:CashDay;close:()=>void;saved:()=>void;stale:()=>void}){
 const [counts,setCounts]=useState<Count>({}),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[review,setReview]=useState(false)
 const writing=useRef(false)
 const total=countTotal(counts),difference=total-(day.expected_cents??0)
 const closing=mode==='closing'
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase||writing.current)return
  if(closing&&!review){setReview(true);return}
  writing.current=true;setBusy(true);setError('')
  try{
   const {data,error}=closing
    ?await supabase.rpc('cash_register_close',{p_day:day.day,p_counts:counts,p_revision:day.revision,p_note:note.trim()||null})
    :await supabase.rpc('cash_register_open',{p_counts:counts})
   if(error)throw Error(error.code==='55000'?'La caisse a été modifiée ou clôturée. Actualise puis vérifie le comptage.':'Enregistrement impossible. Vérifie le comptage.')
   if(data!==true){setReview(false);setError('Un mouvement a changé depuis le comptage. Vérifie le nouvel écart avant de confirmer.');stale();return}
   saved()
  }catch(e){setError(e instanceof Error?e.message:'Action impossible.')}
  finally{writing.current=false;setBusy(false)}
 }
 return <GuidedDialog title={closing?'Clôture de la journée':'Fond de caisse à l’ouverture'} onCancel={()=>{if(!busy)close()}}>
  <form className="space-y-3" onSubmit={e=>void submit(e)}>
   {!review&&<>
    <p>Indique le nombre de billets et de pièces. Les cases vides valent zéro.</p>
    <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3" disabled={busy}>
     {denominations.map(([value,label])=><label key={value}>{label}<input className="input" type="number" inputMode="numeric" min={0} max={9999} step={1}
       value={counts[value]||''} placeholder="0" onChange={e=>setCounts(old=>({...old,[value]:Number(e.target.value)||0}))}/></label>)}
    </fieldset>
   </>}
   <p><strong>Espèces comptées : {cashMoney(total)}</strong></p>
   {closing&&<><p>Attendu : {cashMoney(day.expected_cents??0)} · Écart : <strong>{cashMoney(difference)}</strong></p>
    {review?<p>Confirme la fermeture. Aucune saisie ni annulation ne sera possible ensuite.</p>:<label>Note de clôture (facultative)<input className="input" maxLength={250} value={note} onChange={e=>setNote(e.target.value)}/></label>}</>}
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   <div className="guided-dialog-actions">
    <button type="button" className="guided-button guided-button-secondary" disabled={busy} onClick={()=>review?setReview(false):close()}>{review?'Revenir au comptage':'Annuler'}</button>
    <button type="submit" className="guided-button guided-button-primary" disabled={busy}>{closing?(review?'Confirmer la clôture':'Vérifier la clôture'):'Enregistrer le fond de caisse'}</button>
   </div>
  </form>
 </GuidedDialog>
}

function VoidDialog({entry,close,saved}:{entry:CashEntry;close:()=>void;saved:()=>void}){
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const lock=useRef(false)
 return <GuidedDialog title="Annuler ce mouvement ?" onCancel={()=>{if(!busy)close()}}>
  <form className="space-y-3" onSubmit={async e=>{
   e.preventDefault();if(!supabase||lock.current||!reason.trim())return
   lock.current=true;setBusy(true);setError('')
   try{const {data,error}=await supabase.rpc('cash_register_void',{p_id:entry.id,p_reason:reason.trim()});if(error||data!==true)throw Error('Annulation impossible. Vérifie que la caisse est ouverte.');saved()}
   catch(e){setError(e instanceof Error?e.message:'Annulation impossible.')}
   finally{lock.current=false;setBusy(false)}
  }}>
   <p>{entry.label} · {cashMoney(entryTotal(entry))}</p>
   <label>Motif de l’annulation<input className="input" required maxLength={180} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></label>
   {error&&<p role="alert">{error}</p>}
   <div className="guided-dialog-actions"><button type="button" className="guided-button guided-button-secondary" disabled={busy} onClick={close}>Retour</button>
    <button className="guided-button guided-button-primary" type="submit" disabled={busy}>Confirmer l’annulation</button></div>
  </form>
 </GuidedDialog>
}

function CashTotals({day}:{day:CashDay}){
 const items=[
  ['Fond d’ouverture',day.opening_cents??0],['Entrées espèces',day.cash_in??0],['Sorties espèces',day.cash_out??0],['Espèces attendues',day.expected_cents??0],
  ...(day.status==='closed'?[['Espèces comptées',day.closing_cents??0],['Écart',day.difference_cents??0]] as [string,number][]:[]),
 ] as [string,number][]
 return <dl className="cash-totals">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{cashMoney(value)}</dd></div>)}</dl>
}
function EntryTable({rows,onVoid}:{rows:CashEntry[];onVoid?:(row:CashEntry)=>void}){
 return <table className="cash-table"><thead><tr><th>Heure</th><th>Article ou mouvement</th><th>Qté</th><th>Prix unitaire</th><th>Mode</th><th>Montant</th>{onVoid&&<th>Action</th>}</tr></thead>
  <tbody>{rows.map(r=><tr key={r.id}>
   <td>{cashTime.format(new Date(r.created_at))}</td>
   <td><strong dir="auto">{r.label}</strong><br/><small>{cashKinds[r.kind]}{r.operator?' · '+r.operator:''}</small>{r.voided&&<><br/><small>Annulé : {r.void_reason}</small></>}</td>
   <td>{r.qty}</td><td>{cashMoney(r.unit_cents)}</td><td>{payments[r.payment]}</td><td>{r.voided?'Annulé':cashMoney((r.kind==='out'?-1:1)*entryTotal(r))}</td>
   {onVoid&&<td>{!r.voided&&<button type="button" className="underline text-red-700" onClick={()=>onVoid(r)}>Annuler</button>}</td>}
  </tr>)}</tbody></table>
}
function CashReport({day}:{day:CashDay}){
 const sales=new Map<string,{name:string;qty:number;sum:number}>()
 for(const r of day.entries.filter(row=>row.kind==='sale'&&!row.voided)){
  const key=r.label.toLocaleLowerCase('fr-MA'),old=sales.get(key)??{name:r.label,qty:0,sum:0}
  sales.set(key,{name:old.name,qty:old.qty+r.qty,sum:old.sum+entryTotal(r)})
 }
 return <article className="cash-report">
  <header><h2>STE IGL · Rapport journalier de caisse</h2><p>{day.day} · {day.status==='closed'?'Clôturé':'Provisoire'}</p>
   <p>Ouverture : {day.opened_by??'—'}{day.opened_at?' à '+cashTime.format(new Date(day.opened_at)):''}
    {day.closed_at?' · Clôture : '+(day.closed_by??'—')+' à '+cashTime.format(new Date(day.closed_at)):''}</p>
  </header>
  <CashTotals day={day}/>
  {day.close_note&&<p><strong>Note :</strong> {day.close_note}</p>}
  <h3>Encaissements par mode de paiement</h3>
  <table className="cash-table"><thead><tr><th>Mode</th><th>Encaissé</th></tr></thead><tbody>
   {Object.entries(payments).map(([k,v])=><tr key={k}><td>{v}</td><td>{cashMoney(day.totals?.[k as Payment]??0)}</td></tr>)}
  </tbody></table>
  <h3>Billets et pièces</h3>
  <table className="cash-table"><thead><tr><th>Coupure</th><th>Qté ouverture</th><th>Qté clôture</th></tr></thead>
   <tbody>{denominations.map(([v,label])=><tr key={v}><td>{label}</td><td>{day.opening?.[v]??0}</td><td>{day.closing?(day.closing[v]??0):'—'}</td></tr>)}</tbody>
  </table>
  <h3>Ventes Divers par article</h3>
  {sales.size?<table className="cash-table"><thead><tr><th>Article</th><th>Quantité</th><th>Montant</th></tr></thead><tbody>
   {[...sales.values()].sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(s=><tr key={s.name}><td dir="auto">{s.name}</td><td>{s.qty}</td><td>{cashMoney(s.sum)}</td></tr>)}
  </tbody></table>:<p>Aucune vente Divers.</p>}
  <h3>Journal détaillé</h3>
  {day.entries.length?<EntryTable rows={day.entries}/>:<p>Aucun mouvement.</p>}
 </article>
}
