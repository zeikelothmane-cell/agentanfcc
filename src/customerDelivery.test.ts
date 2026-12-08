import {expect,it} from 'vitest'
import {customerFollowUpFields,deliveryMessage,isPdf,whatsappDraft,whatsappNumber} from './customerDelivery'
it('separates customer balance from delivery and does not assume old dossiers were paid',()=>{
 expect(customerFollowUpFields({payment:'',due:'',delivery:''})).toEqual({customer_payment_status:null,customer_due:null,delivery_channel:null})
 expect(customerFollowUpFields({payment:'on_account',due:'150,50',delivery:'whatsapp'})).toEqual({customer_payment_status:'on_account',customer_due:150.5,delivery_channel:'whatsapp'})
 expect(customerFollowUpFields({payment:'paid',due:'1',delivery:'pickup'}).customer_due).toBeNull()
 expect(()=>customerFollowUpFields({payment:'on_account',due:'0',delivery:'pickup'})).toThrow()
})
it('normalizes Morocco and international WhatsApp numbers without guessing malformed ones',()=>{
 expect(whatsappNumber('06 00 00 00 00')).toBe('212600000000')
 expect(whatsappNumber('+212 600 00 00 00')).toBe('212600000000')
 expect(whatsappNumber('00212 600 00 00 00')).toBe('212600000000')
 expect(whatsappNumber('+21260000')).toBe('')
 expect(whatsappNumber('60000')).toBe('')
 expect(whatsappDraft('06 00 00 00 00','Bonjour & merci')).toBe('https://wa.me/212600000000?text=Bonjour%20%26%20merci')
})
it('prepares the correct service label and rejects files that merely end in .pdf',async()=>{
 expect(deliveryMessage('property')).toContain('certificat de propriété')
 expect(deliveryMessage('plan')).toContain('plan cadastral')
 expect(deliveryMessage('area')).toContain('calcul de contenance')
 expect(await isPdf(new File(['%PDF-1.7'],'test.pdf'))).toBe(true)
 expect(await isPdf(new File(['hello'],'test.pdf'))).toBe(false)
})
