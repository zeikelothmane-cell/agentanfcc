import {useEffect,useState} from 'react'
import {supabase} from './session'
import {parseRcNumber} from './rcPortalFee'

type Row={visit_id:string;rc_number:string|null;rc_court:string|null;operation_kind:string|null;business_date:string}
const pageSize=20
const businessDate=new Intl.DateTimeFormat('fr-MA',{dateStyle:'medium',timeZone:'UTC'})
export default function RcOperations({revision}:{revision:number}){
 const [filter,setFilter]=useState('')
 const [search,setSearch]=useState('')
 const [page,setPage]=useState(0)
 const [total,setTotal]=useState(0)
 const [rows,setRows]=useState<Row[]>([])
 const [loading,setLoading]=useState(true)
 const [loadError,setLoadError]=useState(false)
 const [error,setError]=useState(false)
 useEffect(()=>{
  if(!supabase){setLoadError(true);setLoading(false);return}
  let live=true
  setLoading(true);setLoadError(false)
  let query=supabase.from('rc_service_fees').select('visit_id,rc_number,rc_court,operation_kind,business_date',{count:'exact'})
  if(search)query=query.eq('rc_number',search)
  void query.order('created_at',{ascending:false}).order('visit_id').range(page*pageSize,(page+1)*pageSize-1)
   .then(({data,error,count})=>{
    if(!live)return
    if(error){setLoadError(true);setRows([])}
    else{setRows((data||[]) as Row[]);setTotal(count||0)}
    setLoading(false)
   })
  return()=>{live=false}
 },[search,page,revision])
 function submit(event:React.FormEvent){
  event.preventDefault()
  const rc=parseRcNumber(filter)
  if(filter.trim()&&!rc){setError(true);return}
  setError(false);setSearch(rc||'');setPage(0)
 }
 return <section className="space-y-3 rounded-xl bg-white p-4" aria-label="Opérations du registre du commerce">
  <h2 className="font-bold">Opérations RC</h2>
  <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
   <label>Rechercher par numéro RC<input className="input" inputMode="numeric" value={filter} maxLength={20} onChange={e=>setFilter(e.target.value)}/></label>
   <button type="submit" className="guided-button guided-button-secondary">Rechercher</button>
   {search&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>{setFilter('');setSearch('');setPage(0);setError(false)}}>Voir toutes les opérations</button>}
  </form>
  {error&&<p role="alert">Saisissez un numéro RC en chiffres.</p>}
  {loading?<p role="status">Chargement…</p>:loadError?<p role="alert">Historique RC indisponible.</p>:rows.length?
   <ul className="divide-y divide-slate-200">
    {rows.map(row=><li key={row.visit_id} className="py-3">
      <div className="flex flex-wrap gap-2"><strong>{row.rc_number?'RC '+row.rc_number:'Numéro RC non renseigné'}</strong><span>{businessDate.format(new Date(row.business_date+'T00:00:00Z'))}</span></div>
      <div>{row.operation_kind||'Opération RC enregistrée avant la mise à jour'}{row.rc_court?' · '+row.rc_court:''}</div>
    </li>)}
   </ul>:<p>Aucune opération RC trouvée.</p>}
   {!loading&&!loadError&&(total>pageSize||page>0)&&<div className="flex gap-3">
    <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Précédent</button>
    <button type="button" disabled={(page+1)*pageSize>=total} onClick={()=>setPage(page+1)}>Suivant</button>
   </div>}
 </section>
}
