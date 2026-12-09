import {normalizePhone} from './ancfccServices'
import {parseRcFee} from './rcPortalFee'

export const portalServices={
 urbanisme:{label:'Géoportail urbanisme',history:'Opérations urbanisme',url:'https://taamir.gov.ma/karazal/index.jsp',
  question:'As-tu effectué un service sur le Géoportail urbanisme ?',
  options:{consultation:'Consultation du Géoportail',note_indicative:'Note urbanistique indicative',note_renseignement:'Note de renseignement urbanistique',other:'Autre opération d’urbanisme'}},
 ziara:{label:'منصة زيارة',history:'Opérations Ziara',url:'https://ziara.dgapr.gov.ma/login',
  question:'As-tu déposé une demande de visite sur Ziara ?',
  options:{visit:'Demande de visite (Ziara)'}},
} as const
export type PortalService=keyof typeof portalServices
export type PortalForm={firstName:string;lastName:string;phone:string;kind:string;price:string}
export type PortalRow={visit_id:string;business_date:string;first_name:string;last_name:string;phone:string;operation_kind:string}
export type PortalAdminRow=PortalRow&{owner_id:string;operator_name:string;service_fee:number;version:number}
export function portalKind(portal:PortalService,kind:string):string{
 return (portalServices[portal].options as Record<string,string>)[kind]??portalServices[portal].label
}
export function emptyPortalForm(portal:PortalService):PortalForm{
 return {firstName:'',lastName:'',phone:'',kind:Object.keys(portalServices[portal].options)[0],price:''}
}
export function portalPayload(portal:PortalService,form:PortalForm){
 const first=form.firstName.trim(),last=form.lastName.trim(),phone=normalizePhone(form.phone),price=parseRcFee(form.price)
 if(!first||!last||first.length>120||last.length>120)throw new Error('Indique le nom et le prénom du client.')
 if(!/^\+?[0-9]{8,15}$/.test(phone))throw new Error('Vérifie le numéro de téléphone.')
 if(!Object.hasOwn(portalServices[portal].options,form.kind))throw new Error('Vérifie le type de service.')
 if(price===null)throw new Error('Indique les frais de service en DH, avec au plus deux décimales.')
 return {first_name:first,last_name:last,phone,operation_kind:form.kind,service_fee:price}
}
