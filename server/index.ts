import { randomUUID } from 'node:crypto'
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { authenticate } from './security.js'
import { createAutomationAdapter } from './automation.js'

const app = express()
const port = Number(process.env.PORT || 3001)

const automation = createAutomationAdapter('simulation')

app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" } }))
app.use(cors({origin:false}))
app.use(express.json({ limit: '2mb' }))

app.get('/portal-assistant.js', (_req,res) => {
  res.set('Cache-Control','no-store')
  res.set('Cross-Origin-Resource-Policy','cross-origin')
  res.type('application/javascript').sendFile(fileURLToPath(new URL('../src/portal-assistant.js',import.meta.url)))
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: automation.mode })
})

app.use('/api', authenticate, (_req,res,next)=>{res.set('Cache-Control','no-store');next()})
const clientSchema = z.object({firstName:z.string().trim().min(1).max(100),lastName:z.string().trim().min(1).max(100),firstAr:z.string().trim().max(150).default(''),lastAr:z.string().trim().max(150).default(''),address:z.string().trim().max(1000).default(''),cin:z.string().trim().max(30).default(''),phone:z.string().trim().max(30).default(''),landTitle:z.string().trim().max(100).default('')})
const demandSchema=z.object({clientId:z.string().uuid(),landTitle:z.string().trim().min(1).max(100),ancfccFee:z.number().nonnegative().max(100000),serviceFee:z.number().nonnegative().max(100000)})
const clientView=(c:any)=>({id:c.id,firstName:c.first_name,lastName:c.last_name,firstAr:c.first_ar||'',lastAr:c.last_ar||'',address:c.address||'',cin:c.cin||'',phone:c.phone||'',landTitle:c.land_title||'',createdAt:c.created_at,requests:0})
const demandView=(d:any)=>({id:d.id,clientId:d.client_id,clientName:[d.clients?.first_name,d.clients?.last_name].filter(Boolean).join(' '),landTitle:d.land_title,status:({draft:'brouillon',in_progress:'en_cours',sms_required:'code_sms',payment_confirmation:'confirmation_paiement',completed:'terminee',error:'erreur'} as Record<string,string>)[d.status],ancfccFee:Number(d.ancfcc_fee),serviceFee:Number(d.service_fee),createdAt:d.created_at,updatedAt:d.updated_at,history:[],paymentConfirmed:false})
app.get('/api/clients',async(_req,res)=>{try{const {data,error}=await res.locals.db.from('clients').select('*').order('created_at',{ascending:false});if(error)throw error;res.json({clients:data.map(clientView)})}catch{res.status(500).json({error:'Lecture impossible'})}})
app.post('/api/clients',async(req,res)=>{const p=clientSchema.safeParse(req.body);if(!p.success){res.status(400).json({error:'Données invalides'});return}try{const c=p.data;const {data,error}=await res.locals.db.from('clients').insert({owner_id:res.locals.owner,first_name:c.firstName,last_name:c.lastName,first_ar:c.firstAr,last_ar:c.lastAr,address:c.address,cin:c.cin,phone:c.phone,land_title:c.landTitle}).select().single();if(error)throw error;res.status(201).json({client:clientView(data)})}catch{res.status(500).json({error:'Création impossible'})}})
app.patch('/api/clients/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id)
  const parsed = clientSchema.safeParse(req.body)
  if (!id.success || !parsed.success) { res.status(400).json({ error: 'Données invalides' }); return }
  const c = parsed.data
  const { data, error } = await res.locals.db.from('clients').update({
    first_name: c.firstName, last_name: c.lastName, first_ar: c.firstAr, last_ar: c.lastAr,
    address: c.address, cin: c.cin, phone: c.phone, land_title: c.landTitle, updated_at: new Date().toISOString(),
  }).eq('id', id.data).eq('owner_id', res.locals.owner).select().maybeSingle()
  if (error) { res.status(500).json({ error: 'Modification impossible' }); return }
  if (!data) { res.status(404).json({ error: 'Client introuvable' }); return }
  res.json({ client: clientView(data) })
})
app.delete('/api/clients/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id)
  if (!id.success) { res.status(400).json({ error: 'Identifiant invalide' }); return }
  const { data, error } = await res.locals.db.from('clients').delete()
    .eq('id', id.data).eq('owner_id', res.locals.owner).select('id').maybeSingle()
  if (error) { res.status(500).json({ error: 'Suppression impossible' }); return }
  if (!data) { res.status(404).json({ error: 'Client introuvable' }); return }
  res.sendStatus(204)
})
app.get('/api/demands',async(_req,res)=>{try{const {data,error}=await res.locals.db.from('demands').select('*,clients!demands_client_owner_fk(first_name,last_name)').order('created_at',{ascending:false});if(error)throw error;res.json({demands:data.map(demandView)})}catch{res.status(500).json({error:'Lecture impossible'})}})
app.post('/api/demands',async(req,res)=>{const p=demandSchema.safeParse(req.body);if(!p.success){res.status(400).json({error:'Données invalides'});return}try{const d=p.data;const {data,error}=await res.locals.db.from('demands').insert({id:randomUUID(),owner_id:res.locals.owner,client_id:d.clientId,land_title:d.landTitle,status:'draft',ancfcc_fee:d.ancfccFee,service_fee:d.serviceFee}).select('*,clients!demands_client_owner_fk(first_name,last_name)').single();if(error){res.status(error.code==='23505'?409:400).json({error:'Demande refusée'});return}res.status(201).json({demand:demandView(data)})}catch{res.status(500).json({error:'Création impossible'})}})
app.post('/api/demands/:id/sms',(_req,res)=>{res.status(409).json({error:'Validation désactivée pendant la sécurisation V2. Ne saisissez aucun code réel.'})})
app.post('/api/demands/:id/payment',(_req,res)=>{res.status(409).json({error:'Paiement désactivé pendant la sécurisation V2.'})})

if (process.env.NODE_ENV === 'production') {
  const dirname = path.dirname(fileURLToPath(import.meta.url))
  const dist = path.resolve(dirname, '../dist')
  app.use(express.static(dist, {setHeaders(res,filePath){
    if (['index.html','sw.js','registerSW.js'].includes(path.basename(filePath))) {
      res.setHeader('Cache-Control','no-cache, must-revalidate')
    }
  }}))
  app.get('*', (_req, res) => {
    res.set('Cache-Control','no-cache, must-revalidate')
    res.sendFile(path.join(dist, 'index.html'))
  })
}

app.listen(port, '0.0.0.0', () => {
  console.log(`ANCFCC Agent Pro API on http://0.0.0.0:${port} (${automation.mode})`)
})
