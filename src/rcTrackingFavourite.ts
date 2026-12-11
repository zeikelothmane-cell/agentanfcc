export const rcTrackingOrigin='https://servicesenligne.justice.gov.ma'
export const rcTrackingUrl=rcTrackingOrigin+'/#/suiviDemande'
export const rcTrackingRequest='igl:rc-tracking:request-v1'
export const rcTrackingFilled='igl:rc-tracking:filled-v1'

/** Only runs on the operator's explicit click on their browser favourite. */
function fillOnOfficialPage(agentOrigin:string,portalOrigin:string,request:string,filled:string){
 if(location.origin!==portalOrigin||location.hash.split('?')[0]!=='#/suiviDemande'){
  alert('Ouvre le suivi officiel depuis le bouton « Suivre la demande » dans l’agent.');return
 }
 if(!window.opener){alert('Cet onglet doit être ouvert depuis l’agent.');return}
 const code=document.querySelector<HTMLInputElement>('input#suivi-code')
 if(!code||code.disabled||!code.getClientRects().length){alert('Choisis « Par code de demande », puis réactive le favori.');return}
 const email=document.querySelector<HTMLInputElement>('input#suivi-email')
 if(!email||email.disabled||!email.getClientRects().length||!code.form||code.form!==email.form){
  alert('Le champ e-mail n’a pas été trouvé. Utilise « Code et e-mail » dans l’agent.');return
 }
 const channel=new MessageChannel()
 const timeout=window.setTimeout(()=>{
  channel.port1.close()
  alert('Aucune opération disponible. Rouvre le suivi depuis l’agent et réactive le favori.')
 },3500)
 channel.port1.onmessage=({data})=>{
  clearTimeout(timeout)
  if(typeof data?.code!=='string'||typeof data?.email!=='string'||!data.code||!data.email||
     !code.isConnected||!email.isConnected||location.hash.split('?')[0]!=='#/suiviDemande'){
   channel.port1.close()
   alert('Impossible de remplir ce formulaire. Rouvre le suivi depuis l’agent.');return
  }
  function set(field:HTMLInputElement,value:string){
   const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set
   if(setter)setter.call(field,value)
   else field.value=value
   field.dispatchEvent(new Event('input',{bubbles:true}))
   field.dispatchEvent(new Event('change',{bubbles:true}))
  }
  set(code,data.code);set(email,data.email)
  if(code.value===data.code&&email.value===data.email)channel.port1.postMessage(filled)
  else alert('Le portail n’a pas accepté les champs. Tu peux les copier manuellement depuis l’agent.')
  channel.port1.close()
 }
 // The exact destination is fixed by the agent when copying the favourite.
 window.opener.postMessage(request,agentOrigin,[channel.port2])
}

export function rcTrackingFavourite(agentOrigin:string){
 const args=[agentOrigin,rcTrackingOrigin,rcTrackingRequest,rcTrackingFilled].map(x=>JSON.stringify(x)).join(',')
 return 'javascript:'+encodeURIComponent('void ('+fillOnOfficialPage.toString()+')('+args+')')
}
