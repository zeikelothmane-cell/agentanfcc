import {emptyFollowUp,type CustomerFollowUp as Values,type PaymentStatus,type DeliveryChannel} from './customerDelivery'
export default function CustomerFollowUp({value=emptyFollowUp,update,disabled=false}:{value?:Values;update:(value:Values)=>void;disabled?:boolean}){
 return <fieldset disabled={disabled} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
  <legend className="px-2 font-semibold">Encaissement et remise au client</legend>
  <label>Paiement du client<select className="input" value={value.payment} onChange={e=>update({...value,payment:e.target.value as PaymentStatus|''})}>
   <option value="">Non renseigné</option><option value="paid">Encaissé</option><option value="on_account">En compte · à encaisser</option>
  </select></label>
  <label>Remise du document<select className="input" value={value.delivery} onChange={e=>update({...value,delivery:e.target.value as DeliveryChannel|''})}>
   <option value="">Non renseignée</option><option value="pickup">Retrait sur place</option><option value="whatsapp">À envoyer par WhatsApp</option>
  </select></label>
  {value.payment==='on_account'&&<label>Reste à encaisser (DH)<input className="input" inputMode="decimal" maxLength={11} value={value.due} onChange={e=>update({...value,due:e.target.value})} required/></label>}
 </fieldset>
}
