import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { mergeScan } from './identity'
import { recognizeCard, type ScanTarget } from './cinOcr'
import CardCapture from './CardCapture'
import { suggestArabic } from './arabicName'

export type Identity = {last:string; first:string; lastAr:string|null; firstAr:string|null; cin:string; address:string}
export const emptyIdentity: Identity = { last:'',first:'',lastAr:null,firstAr:null,cin:'',address:'' }
export function arabicValues(value:Identity) {
  return { lastAr:value.lastAr ?? suggestArabic(value.last), firstAr:value.firstAr ?? suggestArabic(value.first) }
}
type Props = {value:Identity; update:Dispatch<SetStateAction<Identity>>; busy:boolean; onScan:(active:boolean)=>void}
export default function IdentityEntry({value,update,busy,onScan}:Props){
  const [mode,setMode]=useState<'keyboard'|'scan'>('keyboard')
  const [notice,setNotice]=useState('')
  const [raw,setRaw]=useState('')
  const scanning=useRef(false)
  const edited=useRef(new Set<string>())
  const [readFields,setReadFields]=useState<string[]>([])
  const arabic=arabicValues(value)
  const edit=(key:keyof Identity,text:string)=>{edited.current.add(key);update(old=>({...old,[key]:text}))}
  async function scan(canvas:HTMLCanvasElement,side:'front'|'back',target:ScanTarget){
    if(scanning.current)return
    scanning.current=true;onScan(true)
    setNotice('Chargement du lecteur de CIN… La première lecture peut prendre un moment.')
    try {
      const result=await recognizeCard(canvas,side,target,setNotice)
      setRaw(result.raw)
      if(target!=='auto')edited.current.delete(target)
      const keys=Object.keys(result.fields).filter(k=>!edited.current.has(k))
      update(old=>mergeScan(old,result.fields,edited.current))
      setReadFields(old=>[...new Set([...old,...keys])])
      const protectedCount=Object.keys(result.fields).length-keys.length
      setNotice(keys.length
        ? `${keys.length} champ(s) rempli(s) depuis le ${side==='front'?'recto':'verso'}. Comparez les valeurs à la photo. ${protectedCount?'Vos corrections manuelles ont été conservées.':''}`
        : 'Aucune nouvelle valeur suffisamment lisible. Recadrez un champ avec « Relire un champ » ou corrigez-le au clavier.')
    } catch {setNotice('Lecture impossible. Vérifiez la connexion pour charger le lecteur, puis réessayez avec une photo nette au format JPG ou PNG.')}
    finally {scanning.current=false;onScan(false)}
  }
  return <fieldset disabled={busy} className="space-y-3"><legend className="font-semibold">Identité du client</legend>
    <div className="flex flex-wrap gap-2">{(['keyboard','scan'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>setMode(m)} className={'rounded-lg border px-4 py-2 '+(mode===m?'bg-forest text-white':'bg-white')}>{m==='keyboard'?'Saisir au clavier':'Scanner la CIN'}</button>)}</div>
    {mode==='scan'&&<div className="space-y-3">
      <p className="text-sm text-slate-600">Photographiez les deux faces à plat, sans reflet. Les champs reconnus se remplissent automatiquement. Les photos restent dans ce navigateur et ne sont pas enregistrées dans le dossier.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <CardCapture side="front" busy={busy} onRead={scan}/>
        <CardCapture side="back" busy={busy} onRead={scan}/>
      </div>
    </div>}
    <p role="status" className="text-sm">{notice}</p>
    {raw&&<details><summary>Texte lu sur la CIN</summary><pre dir="auto" className="whitespace-pre-wrap">{raw}</pre></details>}
    <div className="grid gap-3 sm:grid-cols-2">
      {(['last','first'] as const).map(key=>{
        const ar=key==='last'?'lastAr':'firstAr'
        const label=key==='last'?'Nom':'Prénom'
        return <div key={key} className="space-y-2"><label className="block">{label} en français {readFields.includes(key)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input className="input" value={value[key]} onChange={e=>edit(key,e.target.value)}/></label>
          <label className="block">{label} en arabe {readFields.includes(ar)&&<small className="text-amber-700">· Lu sur la carte, à vérifier</small>}<input dir="rtl" lang="ar" className="input" value={arabic[ar]} onChange={e=>edit(ar,e.target.value)}/></label>
          {value[ar]===null && arabic[ar]&&<small>Suggestion à vérifier sur la CIN</small>}
          {value[ar]!==null && value[key]&&<button className="block text-xs underline" type="button" onClick={()=>update(old=>({...old,[ar]:null}))}>Reproposer en arabe</button>}
        </div>
      })}
      <label>Numéro de CIN<input className="input" value={value.cin} onChange={e=>edit('cin',e.target.value)}/></label>
      <label>Adresse du verso (obligatoire) {readFields.includes('address')&&<small className="text-amber-700">· À vérifier</small>}<textarea rows={3} className="input" dir="auto" value={value.address} onChange={e=>edit('address',e.target.value)}/></label>
    </div>
  </fieldset>
}
