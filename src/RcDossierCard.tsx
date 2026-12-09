import type {ReactNode} from 'react'
import {Building2, Hash} from 'lucide-react'

export default function RcDossierCard({title,operator,subtitle,reference,showReference=true,details,badges,actions}:{
 title:string;operator?:string;subtitle:string;reference:string|null;showReference?:boolean;details:ReactNode;badges?:ReactNode;actions:ReactNode
}){
 return <li className="dossier-card">
  <article aria-label={title}>
   <header className="dossier-card-header">
    <span className="dossier-avatar" aria-hidden="true"><Building2 size={21}/></span>
    <div className="min-w-0">
     {operator&&<p className="mb-1 break-words text-xs text-slate-700">Enregistré par : <strong>{operator}</strong></p>}
     <h3 className="dossier-name">{title}</h3>
     <p className="dossier-service">{subtitle}</p>
    </div>
   </header>
   {showReference&&<div className="dossier-cpp">
    <Hash size={19} aria-hidden="true"/>
    <div className="min-w-0"><span>Numéro RC</span><strong>{reference?'RC '+reference:'Non renseigné'}</strong></div>
   </div>}
   <dl className="dossier-data">{details}</dl>
   {badges}
   <footer className="dossier-actions">{actions}</footer>
  </article>
 </li>
}
