import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { mergeScan } from './identity'
import type {IdentityFields} from './identity'
import CardCapture from './CardCapture'
import {arabicSpellingOptions} from './arabicName'
import {arabicValues,editIdentity,type Identity} from './identityEntryState'
export {emptyIdentity,arabicValues,type Identity} from './identityEntryState'

const fieldLabels={first:'prénom en français',last:'nom en français',firstAr:'prénom en arabe',lastAr:'nom en arabe',cin:'numéro de CIN',address:'adresse du verso'} satisfies Record<keyof IdentityFields,string>
type Props = {value:Identity; update:Dispatch<SetStateAction<Identity>>; busy:boolean; onScan:(active:boolean)=>void}
export default function IdentityEntry({value,update,busy}:Props){
  const [showScanner,setShowScanner]=useState(false)
  const [notice,setNotice]=useState('')
  const edited=useRef(new Set<string>())
  const [readFields,setReadFields]=useState<string[]>([])
  const arabic=arabicValues(value)
  const edit=(key:keyof Identity,text:string)=>{
    edited.current.add(key)
    setReadFields(old=>old.filter(x=>x!==key))
    update(old=>editIdentity(old,key,text))
  }
  const suggest=(key:'firstAr'|'lastAr')=>{
    edited.current.delete(key)
    setReadFields(old=>old.filter(x=>x!==key))
    update(old=>({...old,[key]:null}))
  }
  function applyReading(fields:Partial<IdentityFields>){
    setShowScanner(false)
    const keys=Object.keys(fields).filter(k=>!edited.current.has(k))
    update(old=>mergeScan(old,fields,edited.current,new Set(readFields)))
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
        const options=value[ar]===''?[]:arabicSpellingOptions(value[key])
        return <div key={key} className="space-y-2"><label className="block">{label} en français {readFields.includes(key)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input className="input" value={value[key]} onChange={e=>edit(key,e.target.value)}/></label>
          <label className="block">{label} en arabe {readFields.includes(ar)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input dir="rtl" lang="ar" className="input" value={arabic[ar]} onChange={e=>edit(ar,e.target.value)}/></label>
          {value[ar]===null && arabic[ar]&&<small>Suggestion automatique, à vérifier sur la CIN</small>}
          {options.length>1&&<div role="group" aria-label={'Orthographes proposées : '+label.toLowerCase()} className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600">Autres écritures :</span>
            {options.map(option=><button type="button" key={option} dir="rtl" lang="ar" aria-pressed={arabic[ar]===option}
              className={'min-h-11 rounded-lg border px-3 py-1 text-sm '+(arabic[ar]===option?'border-forest bg-forest text-white':'border-slate-300 bg-white text-slate-900')}
              onClick={()=>edit(ar,option)}>{option}</button>)}
          </div>}
          {value[ar]!==null && value[key].trim()&&<button className="block text-xs underline" type="button" onClick={()=>suggest(ar)}>{value[ar]?'Reproposer en arabe':'Proposer en arabe'}</button>}
        </div>
      })}
      <label>Numéro de CIN {readFields.includes('cin')&&<small className="text-amber-700">· À vérifier</small>}<input className="input" value={value.cin} onChange={e=>edit('cin',e.target.value)}/></label>
      <label>Adresse du verso (obligatoire) {readFields.includes('address')&&<small className="text-amber-700">· À vérifier</small>}<textarea rows={3} className="input" dir="auto" value={value.address} onChange={e=>edit('address',e.target.value)}/></label>
    </div>
  </fieldset>
}
