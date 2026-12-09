import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const url='http://127.0.0.1:5209'
const html=new URL('../deposit-ticket-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import '/src/premium.css';import GuidedRequest from '/src/GuidedRequest.tsx';import ServiceRegister from '/src/ServiceRegister.tsx';import RcOperations from '/src/RcOperations.tsx';
const query=new URLSearchParams(location.search);
const T=query.has('rc')?RcOperations:query.has('history')?ServiceRegister:GuidedRequest;
createRoot(document.getElementById('root')).render(React.createElement(T,{clients:[],onClientSaved(){},showSummary:false,revision:0,mode:'manage',defaultPeriod:'all',onChanged(){}}));
</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5209'],{stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:url}})
const pdf=process.env.TEST_TICKET_PDF||join(tmpdir(),'igl-test-deposit-ticket.pdf')
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(12000)
 await page.addInitScript(()=>{window.print=()=>{window.printRequested=true}})
 let row
 const d={id:'test-dossier',business_date:'2026-12-09',delivery_channel:null,whatsapp_sent_at:null}
 await page.route('**/rest/v1/guided_cases*',r=>r.fulfill({json:[]}))
 await page.route('**/rest/v1/ancfcc_daily_titles*',r=>r.fulfill({json:[]}))
 await page.route('**/rest/v1/ancfcc_service_register*',r=>{
  if(r.request().method()==='POST'){
   row={...d,...r.request().postDataJSON()};return r.fulfill({status:201})
  }
  return r.fulfill({json:[row],headers:{'content-range':'0-0/1'}})
 })
 await page.route('**/rest/v1/rc_service_fees*',r=>r.fulfill({json:[{visit_id:'test-rc',rc_number:'00042',rc_court:'Fès',operation_kind:'Demande d’extrait RC',business_date:'2026-12-09'}]}))
 await page.goto(url+'/deposit-ticket-test.html')
 await page.getByRole('button',{name:/Certificat de propriété/}).click()
 await page.getByLabel('Nom en français',{exact:true}).fill('Martin')
 await page.getByLabel('Prénom en français',{exact:true}).fill('Élodie')
 await page.getByLabel('Téléphone du client').fill('0600012345')
 await page.getByLabel('Conservation foncière').selectOption('FES ZOUAGHA')
 await page.getByLabel('Numéro',{exact:true}).fill('00123')
 await page.locator('.guided-title-row').first().locator('select').nth(1).selectOption('07')
 await page.locator('.guided-title-row').first().locator('select').nth(2).selectOption('BIS')
 await page.getByRole('button',{name:'Ajouter un titre'}).click()
 await page.getByLabel('Conservation foncière').nth(1).selectOption('IFRANE')
 await page.getByLabel('Numéro',{exact:true}).nth(1).fill('789')
 await page.locator('.guided-title-row').nth(1).locator('select').nth(1).selectOption('05')
 await page.getByLabel('Code de suivi CPP',{exact:true}).fill('test-cpp-372')
 await page.getByLabel(/frais de service/).fill('20')
 await page.getByRole('button',{name:'Enregistrer le dossier',exact:true}).click()
 await page.getByRole('button',{name:'Ticket de dépôt',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'Aperçu du ticket de dépôt'})
 await dialog.getByText('TEST-CPP-372',{exact:true}).waitFor()
 assert.equal(await dialog.getByText('Élodie',{exact:true}).count(),1)
 assert.equal(await dialog.getByText('Martin',{exact:true}).count(),1)
 assert.equal(await dialog.getByText('123 / 07 / BIS',{exact:true}).count(),1)
 assert.equal(await dialog.getByText('789 / 05',{exact:true}).count(),1)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 await dialog.getByRole('button',{name:'Imprimer / PDF'}).click()
 assert.equal(await page.evaluate(()=>window.printRequested),true)
 await page.pdf({path:pdf,preferCSSPageSize:true})
 const pdfText=execFileSync('pdftotext',[pdf,'-'],{encoding:'utf-8'})
 for(const text of ['Ticket de dépôt','Martin','Élodie','Certificat de propriété','FES ZOUAGHA','IFRANE','123 / 07 / BIS','789 / 05','TEST-CPP-372'])assert.ok(pdfText.includes(text),text)
 for(const text of ['0600012345','Dossier enregistré','Scanner la CIN','Imprimer / PDF'])assert.ok(!pdfText.includes(text),text)
 assert.equal(pdfText.split('Ticket de dépôt').length,2)
 await dialog.getByRole('button',{name:'Fermer'}).click()
 assert.equal(await page.locator('.deposit-ticket-print').count(),0)
 await page.goto(url+'/deposit-ticket-test.html?history')
 await page.getByRole('button',{name:'Ticket de dépôt',exact:true}).click()
 await dialog.getByText('TEST-CPP-372',{exact:true}).waitFor()
 await page.goto(url+'/deposit-ticket-test.html?rc')
 await page.getByRole('button',{name:'Ticket de dépôt',exact:true}).click()
 assert.equal(await dialog.getByRole('button',{name:'Imprimer / PDF'}).isDisabled(),true)
 await dialog.getByLabel('Nom du client',{exact:true}).fill('Amrani')
 await dialog.getByLabel('Prénom du client').fill('Ali')
 await dialog.getByText('00042',{exact:true}).waitFor()
 assert.equal(await dialog.getByRole('button',{name:'Imprimer / PDF'}).isEnabled(),true)
 assert.equal(await dialog.getByText('Code de suivi CPP du dossier').count(),0)
 console.log('PASS: mobile submission then ticket, proper PDF isolation, reprint from history, and RC identity.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
