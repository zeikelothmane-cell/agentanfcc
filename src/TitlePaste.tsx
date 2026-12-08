import { useState, type Dispatch, type SetStateAction } from 'react'
import type { AncfccService } from './ancfccServices'
import { importTitles, type LandTitle } from './titleImport'

export default function TitlePaste({service,titles,setTitles}:{service:AncfccService;titles:LandTitle[];setTitles:Dispatch<SetStateAction<LandTitle[]>>}){
  const [text,setText]=useState('')
  const [notice,setNotice]=useState('')
  return <details className="rounded-xl border p-3"><summary>Coller une liste de titres / Excel</summary>
    <p className="my-2 text-sm">Un titre par ligne. Format accepté : numéro / indice / indice spécial, ou colonnes Excel. Pour une colonne de numéros seule, choisissez d’abord l’indice du premier titre. La conservation du premier titre sera utilisée.</p>
    <label>Liste de titres<textarea className="input" rows={5} value={text} onChange={e=>setText(e.target.value)} placeholder={'12345/07\n67890/07/BIS'}/></label>
    <button type="button" className="rounded-lg border p-2" onClick={()=>{
      try{
        const result=importTitles(text,titles[0],titles,service)
        setTitles(old=>{
          const merged=[...old.filter(t=>t.number.trim()),...result.added]
          return merged.length ? merged : old
        })
        setText('')
        setNotice(`${result.added.length} titre(s) ajouté(s), ${result.duplicates} doublon(s) écarté(s).`)
      }catch(error){setNotice((error as Error).message)}
    }}>Ajouter la liste</button>
    <p role="status">{notice}</p>
  </details>
}
