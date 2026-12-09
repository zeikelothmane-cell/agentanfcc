import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'

const url='http://127.0.0.1:5207'
const html=new URL('../finance-admin-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import '/src/premium.css';import App from '/src/App.tsx';
createRoot(document.getElementById('root')).render(React.createElement(App,{role:location.search?'admin':'operator',accountId:'tester',onSignOut(){}}));
</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5207'],{stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:url}})
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 const dossier={owner_id:'operator1',entry_id:'dos1',source:'ancfcc',service:'property',business_date:'2026-12-08',created_at:'2026-12-08T17:28:00Z',creator_email:'operator@example.test',client_name:'Client fictif',reference:'TEST-123',title_keys:['["Fès","123","00"]'],service_fee:20,payment_status:'on_account',customer_due:30,received:null,receipt_revision:null}
 const rc={...dossier,entry_id:'rc1',source:'rc',service:'commercial_register',client_name:null,reference:'00042',title_keys:null,service_fee:35,payment_status:null,customer_due:null,rc_court:'Fès',rc_operation:'Extrait'}
 let reads=0,writes=0
 await page.route('**/rest/v1/rpc/ancfcc_service_summary',r=>r.fulfill({json:[{period:dossier.business_date,service:'property',dossiers:1,fees:20},{period:rc.business_date,service:'commercial_register',dossiers:1,fees:35}]}))
 await page.route('**/rest/v1/rpc/admin_finance_details',r=>{
  reads++;const p=r.request().postDataJSON();return r.fulfill({json:[dossier,rc].filter(e=>!p.p_service||p.p_service===e.service)})
 })
 await page.route('**/rest/v1/rpc/admin_finance_record_receipt',r=>{
  writes++;const p=r.request().postDataJSON();assert.equal(p.p_source,'ancfcc');assert.equal(p.p_entry_id,'dos1');assert.equal(p.p_received,17.50);
  dossier.received=p.p_received;dossier.receipt_revision='rev1';return r.fulfill({json:true})
 })
 await page.goto(url+'/finance-admin-test.html')
 await page.getByRole('button',{name:'Menu'}).click()
 assert.equal(await page.getByRole('button',{name:'Finances'}).count(),0)
 assert.equal(reads,0)
 await page.goto(url+'/finance-admin-test.html?admin')
 await page.getByRole('button',{name:'Finances',exact:true}).click()
 await page.getByText('Client fictif',{exact:true}).waitFor()
 await page.getByRole('button',{name:'Voir le détail : Certificat de propriété'}).click()
 await page.getByRole('heading',{name:'Détail des frais · Certificat de propriété'}).waitFor()
 await page.getByRole('button',{name:/Client fictif/}).click()
 const dialog=page.getByRole('dialog',{name:'Dossier ANCFCC'})
 await dialog.getByText('CPP TEST-123',{exact:true}).waitFor()
 assert.equal(await dialog.getByText('operator@example.test',{exact:true}).count(),1)
 await dialog.getByText('Montant non renseigné',{exact:true}).waitFor()
 await dialog.getByLabel('Montant réellement encaissé (DH)').fill('17,50')
 await dialog.getByRole('button',{name:'Enregistrer l’encaissement'}).click()
 await page.getByRole('button',{name:/Client fictif.*Facturé.*20.*Encaissé.*17,50/}).waitFor()
 assert.equal(dossier.service_fee,20)
 assert.equal(dossier.customer_due,30)
 assert.equal(writes,1)
 await page.getByRole('button',{name:'Tous les services'}).click()
 await page.getByRole('button',{name:/RC 00042/}).click()
 await page.getByRole('dialog',{name:'Opération du registre du commerce'}).getByText('Extrait · Fès').waitFor()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 console.log('PASS: mobile Finances to original dossier and RC, operator isolation, fee unchanged, actual amount persisted.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
