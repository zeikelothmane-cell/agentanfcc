import {expect,it} from 'vitest'
import {emptyRC,rcPayload,justiceRCPdf} from './commercialRegister'
import {deliveryMessage} from './customerDelivery'
const draft={...emptyRC,business:'Société Fictive',court:'Tribunal de commerce de Fès',rc:'00043',first:'Amine',last:'Exemple'}
it('preserves the RC number and separates the internal draft from the official code',()=>{
 expect(rcPayload(draft)).toMatchObject({business_name:'Société Fictive',rc_number:'00043',stage:'draft',request_code:null})
 expect(()=>rcPayload({...draft,stage:'submitted'})).toThrow(/code de demande/)
 expect(rcPayload({...draft,stage:'ready',code:' DEM-0001 '})).toMatchObject({request_code:'DEM-0001',stage:'ready'})
 expect(justiceRCPdf).toBe('https://servicesenligne.justice.gov.ma/#/delivranceDemande')
})
it('validates the optional delivery separately and uses the RC message',()=>{
 const customer={payment:'on_account',due:'130,50',delivery:'whatsapp'} as const
 expect(()=>rcPayload({...draft,customer})).toThrow(/WhatsApp/)
 expect(rcPayload({...draft,customer,phone:'06 00 00 00 00'})).toMatchObject({customer_due:130.5,delivery_channel:'whatsapp'})
 expect(deliveryMessage('commercial_register')).toContain('extrait du registre du commerce')
})
