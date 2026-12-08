import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { mergeScan } from './identity'
import type {IdentityFields} from './identity'
import CardCapture from './CardCapture'
import { suggestArabic } from './arabicName'

export type Identity = {last:string; first:string; lastAr:string|null; firstAr:string|null; cin:string; address:string}
export const emptyIdentity: Identity = { last:'',first:'',lastAr:null,firstAr:null,cin:'',address:'' }
export function arabicValues(value:Identity) {
  return { lastAr:value.lastAr ?? suggestArabic(value.last), firstAr:value.firstAr ?? suggestArabic(value.first) }
}
const fieldLabels={first:'prénom en français',last:'nom en français',firstAr:'prénom en arabe',lastAr:'nom en arabe',cin:'numéro de CIN',address:'adresse du verso'} satisfies Record<keyof IdentityFields,string>
type Props = {value:Identity; update:Dispatch<SetStateAction<Identity>>; busy:boolean; onScan:(active:boolean)=>void}
export default function IdentityEntry({value,update,busy}:Props){
  const [showScanner,setShowScanner]=useState(false)
  const [notice,setNotice]=useState('')
  const edited=useRef(new Set<string>())
  const [readFields,setReadFields]=useState<string[]>([])
  const [hasScanned,setHasScanned]=useState(false)
  const arabic=arabicValues(value)
  const edit=(key:keyof Identity,text:string)=>{edited.current.add(key);update(old=>({...old,[key]:text}))}
  function applyReading(fields:Partial<IdentityFields>){
    setShowScanner(false)
    const keys=Object.keys(fields).filter(k=>!edited.current.has(k))
    update(old=>mergeScan(old,fields,edited.current,new Set(readFields)))
    setHasScanned(true)
    setReadFields(keys)
    const missing=(Object.keys(fieldLabels) as (keyof IdentityFields)[])
      .filter(k=>!fields[k]&&!edited.current.has(k)).map(k=>fieldLabels[k])
    setNotice(keys.length
      ? keys.length+' champ(s) rempli(s). Vérifiez les valeurs.'+(missing.length?' Non lu : '+missing.join(', ')+'.':'')
      : 'Aucune nouvelle valeur à remplir. Vous pouvez refaire le scan ou compléter le formulaire au clavier.')
  }
  return <fieldset disabled={busy} className="space-y-3"><legend className="font-semibold">Identité du client</legend>
    <div className="flex flex-wrap gap-2">
      <button type="button" aria-haspopup="dialog" onClick={()=>setShowScanner(true)} className="rounded-lg bg-forest px-4 py-2 text-white">Scanner la CIN</button>
    </div>
    {showScanner&&<CardCapture onClose={()=>setShowScanner(false)} onRead={applyReading}/>}
    <p role="status" className="text-sm">{notice}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {(['last','first'] as const).map(key=>{
        const ar=key==='last'?'lastAr':'firstAr'
        const label=key==='last'?'Nom':'Prénom'
        return <div key={key} className="space-y-2"><label className="block">{label} en français {readFields.includes(key)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input className="input" value={value[key]} onChange={e=>edit(key,e.target.value)}/></label>
          <label className="block">{label} en arabe {readFields.includes(ar)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input dir="rtl" lang="ar" className="input" value={arabic[ar]} onChange={e=>edit(ar,e.target.value)}/></label>
          {value[ar]===null && arabic[ar]&&<small>Suggestion à vérifier sur la CIN</small>}
          {!hasScanned && value[ar]!==null && value[key]&&<button className="block text-xs underline" type="button" onClick={()=>update(old=>({...old,[ar]:null}))}>Reproposer en arabe</button>}
        </div>
      })}
      <label>Numéro de CIN {readFields.includes('cin')&&<small className="text-amber-700">· À vérifier</small>}<input className="input" value={value.cin} onChange={e=>edit('cin',e.target.value)}/></label>
      <label>Adresse du verso (obligatoire) {readFields.includes('address')&&<small className="text-amber-700">· À vérifier</small>}<textarea rows={3} className="input" dir="auto" value={value.address} onChange={e=>edit('address',e.target.value)}/></label>
    </div>
  </fieldset>
}
