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
 await page.route('**/rest/v1/rc_service_fees**',async r=>{
  if(r.request().method()==='GET'){
   const search=new URL(r.request().url()).searchParams.get('rc_number')
   const selected=fees.filter(x=>!search||search==='eq.'+x.rc_number)
     .map(x=>({visit_id:x.visit_id,rc_number:x.rc_number,rc_court:x.rc_court,operation_kind:x.operation_kind,business_date:'2026-12-08'}))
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
 await price.getByRole('button',{name:'Enregistrer les frais RC'}).click()
 await page.getByText(/Opération RC 00042 enregistrée/).waitFor()
 assert.equal(fees.length,1)
 assert.equal(fees[0].service_fee,150.5)
 assert.equal(fees[0].rc_number,'00042')
 await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))})
 assert.equal(await question.count(),0)
 await returnFromPortal()
 await question.getByRole('button',{name:'Oui, demande envoyée'}).click()
 await price.getByLabel('Numéro RC',{exact:true}).fill('00042')
 await price.getByLabel('Opération',{exact:true}).fill('Copie des inscriptions')
 await price.getByLabel('Prix du service (DH)').fill('50')
 await price.getByRole('button',{name:'Enregistrer les frais RC'}).click()
 await page.getByText(/Opération RC 00042 enregistrée/).waitFor()
 assert.equal(fees.length,2)
 assert.notEqual(fees[0].visit_id,fees[1].visit_id)
 await page.getByRole('button',{name:'Demandes',exact:true}).click()
 await page.getByRole('button',{name:'Opérations RC',exact:true}).click()
 const history=page.getByRole('region',{name:'Opérations du registre du commerce'})
 await history.getByLabel('Rechercher par numéro RC').fill('00042')
 await history.getByRole('button',{name:'Rechercher',exact:true}).click()
 await history.getByText('Copie des inscriptions',{exact:true}).waitFor()
 assert.equal(await history.getByText('RC 00042',{exact:true}).count(),2)
 await page.goto('http://127.0.0.1:5204/rc-fee-ui-test-standalone.html?admin')
 await page.getByRole('button',{name:'Finances',exact:true}).first().click()
 await page.getByRole('heading',{name:'Finances',exact:true}).waitFor()
 const total=page.locator('.studio-breakdown li').filter({hasText:'Registre du commerce'})
 assert.match(await total.innerText(),/200[,.]50/)
 console.log('PASS : retour du portail, refus sans écriture, montant validé, Finance administrateur et pas de double invite.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
