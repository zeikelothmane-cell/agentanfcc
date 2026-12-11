import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const html=new URL('../rc-fee-ui-test-standalone.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import App from '/src/App.tsx';
createRoot(document.getElementById('root')).render(React.createElement(App,{role:location.search?'admin':'operator',accountId:'fictif',onSignOut:()=>{}}));</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5204'],{stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:5204'}})
let browser
try{
 for(let i=0;i<50;i++){try{await fetch('http://127.0.0.1:5204');break}catch{await new Promise(r=>setTimeout(r,200))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage','--disable-gpu']})
 const page=await browser.newPage({viewport:{width:1280,height:850}})
 const fees=[]
 await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.lastCopied=value}}})})
 await page.route('**/rest/v1/rpc/rc_tracking_default_email',r=>r.fulfill({json:'suivi@example.test'}))
 await page.context().route('https://servicesenligne.justice.gov.ma/**',r=>{
  assert.equal(r.request().method(),'GET')
  assert.equal(new URL(r.request().url()).search,'')
  return r.fulfill({contentType:'text/html; charset=utf-8',body:'<h1>Suivi simulé</h1>'})
 })
 await page.route('**/rest/v1/rc_service_fees**',async r=>{
  if(r.request().method()==='GET'){
   const search=new URL(r.request().url()).searchParams.get('rc_number')
   const selected=fees.filter(x=>!search||search==='eq.'+x.rc_number)
     .map(x=>({visit_id:x.visit_id,rc_number:x.rc_number,rc_court:x.rc_court,operation_kind:x.operation_kind,tracking_code:x.tracking_code,tracking_email:x.tracking_email,business_date:'2026-12-08'}))
   await r.fulfill({json:selected,headers:{'content-range':selected.length?'0-'+(selected.length-1)+'/'+selected.length:'*/0'}})
   return
  }
  assert.equal(r.request().method(),'POST')
  const data=r.request().postDataJSON()
  const headers={'access-control-allow-origin':'*'}
  if(fees.some(x=>x.visit_id===data.visit_id))await r.fulfill({status:409,json:{code:'23505'},headers})
  else {fees.push(data);await r.fulfill({status:201,body:'',headers})}
 })
 await page.route('**/rest/v1/rpc/ancfcc_service_summary',r=>r.fulfill({json:[{period:'2026-12-08',service:'commercial_register',dossiers:fees.length,fees:fees.reduce((sum,f)=>sum+f.service_fee,0)}],headers:{'access-control-allow-origin':'*'}}))
 await page.goto('http://127.0.0.1:5204/rc-fee-ui-test-standalone.html')
 assert.equal(await page.getByRole('button',{name:'Finances',exact:true}).count(),0)
 const link=page.getByRole('link',{name:'Registre du commerce',exact:true})
 const question=page.getByRole('dialog',{name:'As-tu envoyé une demande de RC ?'})
 async function returnFromPortal(){
  assert.equal(await link.getAttribute('href'),'https://servicesenligne.justice.gov.ma/#/home')
  assert.equal(await link.getAttribute('target'),'_blank')
  // Keep the actual navigation outside this fixture. The previous portal test
  // covers the link; this test simulates switching out and back.
  await link.evaluate(anchor=>anchor.addEventListener('click',e=>e.preventDefault(),{once:true}))
  await link.click()
  await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))})
  await question.waitFor()
 }
 await returnFromPortal()
 await question.getByRole('button',{name:'Non, pas de demande envoyée'}).click()
 assert.equal(fees.length,0)
 await returnFromPortal()
 await question.getByRole('button',{name:'Oui, demande envoyée'}).click()
 const price=page.getByRole('dialog',{name:'Enregistrer l’opération RC'})
 await price.getByLabel('Numéro RC', {exact:true}).fill('00042')
 await price.getByLabel('Tribunal d’immatriculation (facultatif)').fill('Tribunal Test')
 await price.getByLabel('Prix du service (DH)').fill('150,50')
 assert.equal(await price.getByLabel('Adresse e-mail du dépôt').inputValue(),'suivi@example.test')
 await price.getByLabel('Code de demande').fill('000-TEST-42')
 await price.getByRole('button',{name:'Enregistrer les frais RC'}).click()
 await page.getByText(/Opération RC 00042 enregistrée/).waitFor()
 assert.equal(fees.length,1)
 assert.equal(fees[0].service_fee,150.5)
 assert.equal(fees[0].rc_number,'00042')
 assert.equal(fees[0].tracking_code,'000-TEST-42')
 assert.equal(fees[0].tracking_email,'suivi@example.test')
 const follow=page.getByRole('link',{name:'Suivre la demande'})
 const [popup]=await Promise.all([page.waitForEvent('popup'),follow.click()])
 await popup.getByRole('heading',{name:'Suivi simulé'}).waitFor()
 assert.equal(popup.url(),'https://servicesenligne.justice.gov.ma/#/suiviDemande')
 await popup.close()
 assert.equal(await page.evaluate(()=>window.lastCopied),'000-TEST-42')
 await page.getByRole('button',{name:'Copier l’e-mail'}).click()
 assert.equal(await page.evaluate(()=>window.lastCopied),'suivi@example.test')
 await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))})
 assert.equal(await question.count(),0)
 await returnFromPortal()
 await question.getByRole('button',{name:'Oui, demande envoyée'}).click()
 await price.getByLabel('Numéro RC',{exact:true}).fill('00042')
 await price.getByLabel('Opération',{exact:true}).fill('Copie des inscriptions')
 await price.getByLabel('Prix du service (DH)').fill('50')
 await price.getByLabel('Code de demande').fill('TEST-43')
 await price.getByLabel('Adresse e-mail du dépôt').fill('autre@example.test')
 await price.getByRole('button',{name:'Enregistrer les frais RC'}).click()
 await page.getByText(/Opération RC 00042 enregistrée/).waitFor()
 assert.equal(fees.length,2)
 assert.notEqual(fees[0].visit_id,fees[1].visit_id)
 assert.equal(fees[1].tracking_email,'autre@example.test')
 await page.getByRole('button',{name:'Demandes',exact:true}).click()
 await page.getByRole('button',{name:'Opérations RC',exact:true}).click()
 const history=page.getByRole('region',{name:'Opérations du registre du commerce'})
 await history.getByLabel('Rechercher par numéro RC').fill('00042')
 await history.getByRole('button',{name:'Rechercher',exact:true}).click()
 await history.getByText('Copie des inscriptions',{exact:true}).waitFor()
 assert.equal(await history.getByText('RC 00042',{exact:true}).count(),2)
 const second=history.getByRole('article',{name:'Copie des inscriptions'})
 await second.getByRole('button',{name:'Code et e-mail'}).click()
 const tracking=page.getByRole('dialog',{name:'Suivre la demande RC'})
 assert.equal(await tracking.getByLabel('Code de demande').inputValue(),'TEST-43')
 assert.equal(await tracking.getByLabel('Adresse e-mail du dépôt').inputValue(),'autre@example.test')
 await tracking.getByRole('button',{name:'Fermer'}).click()
 await page.goto('http://127.0.0.1:5204/rc-fee-ui-test-standalone.html?admin')
 await page.getByRole('button',{name:'Finances',exact:true}).first().click()
 await page.getByRole('heading',{name:'Finances',exact:true}).waitFor()
 const total=page.locator('.studio-breakdown li').filter({hasText:'Registre du commerce'})
 assert.match(await total.innerText(),/200[,.]50/)
 console.log('PASS : retour du portail, refus sans écriture, montant validé, Finance administrateur et pas de double invite.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
