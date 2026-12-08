import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium,firefox} from 'playwright'
const fixture=new URL('../delivery-ui-test.html',import.meta.url)
writeFileSync(fixture,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import FollowUp from '/src/CustomerFollowUp.tsx';import WhatsAppDelivery from '/src/WhatsAppDelivery.tsx';import {emptyFollowUp} from '/src/customerDelivery.ts';
function Test(){const [value,update]=React.useState(emptyFollowUp);const [open,setOpen]=React.useState(false);const [sent,setSent]=React.useState(false);return React.createElement(React.Fragment,null,React.createElement(FollowUp,{value,update}), React.createElement('pre',{id:'output'},JSON.stringify(value)),React.createElement('button',{onClick:()=>setOpen(true)},'Préparer WhatsApp'),open&&React.createElement(WhatsAppDelivery,{name:'Client Fictif',phone:'0600000000',service:'plan',sent,onClose:()=>setOpen(false),onConfirmSent:async()=>{setSent(true);return true}}))}createRoot(document.getElementById('root')).render(React.createElement(Test));
</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5199'],{stdio:'ignore'})
let browser
try{
 for(let i=0;i<60;i++){try{await fetch('http://127.0.0.1:5199');break}catch{await new Promise(r=>setTimeout(r,200))}}
 const executablePath=process.env.TEST_CHROMIUM
 browser=executablePath?await chromium.launch({headless:true,executablePath,args:['--disable-dev-shm-usage','--disable-gpu']}):await firefox.launch()
 const page=await browser.newPage({viewport:{width:390,height:844}})
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'canShare',{value:({files})=>files.length===1,configurable:true})
  Object.defineProperty(navigator,'share',{value:async({files,text})=>{window.testShare={file:files[0].name,text}},configurable:true})
 })
 await page.goto('http://127.0.0.1:5199/delivery-ui-test.html')
 await page.getByLabel('Paiement du client').selectOption('on_account')
 await page.getByLabel('Reste à encaisser (DH)').fill('175,50')
 await page.getByLabel('Remise du document').selectOption('whatsapp')
 assert.deepEqual(JSON.parse(await page.locator('#output').innerText()),{payment:'on_account',due:'175,50',delivery:'whatsapp'})
 await page.getByRole('button',{name:'Préparer WhatsApp'}).click()
 const dialog=page.getByRole('dialog',{name:'Préparer la remise WhatsApp'})
 await dialog.waitFor()
 assert.equal(await dialog.getByRole('link',{name:'Ouvrir le chat avec le message'}).count(),0)
 await dialog.getByLabel('PDF du dossier', {exact:false}).setInputFiles({name:'plan-fictif.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\n')})
 await dialog.getByRole('checkbox',{name:/vérifié le numéro/}).check()
 const href=await dialog.getByRole('link',{name:'Ouvrir le chat avec le message'}).getAttribute('href')
 assert.match(href,/^https:\/\/wa\.me\/212600000000\?text=/)
 assert.match(decodeURIComponent(href),/plan cadastral/)
 await dialog.getByRole('button',{name:'Partager le PDF et le message'}).click()
 const shared=await page.evaluate(()=>window.testShare)
 assert.equal(shared.file,'plan-fictif.pdf')
 assert.match(shared.text,/plan cadastral/)
 assert.equal(await dialog.getByRole('button',{name:'Marquer envoyé'}).isDisabled(),true)
 await dialog.getByRole('checkbox',{name:/été envoyés/}).check()
 await dialog.getByRole('button',{name:'Marquer envoyé'}).click()
 await dialog.getByText('Envoi marqué effectué dans le dossier.').waitFor()
 console.log('PASS : saisie du solde, validation du PDF, partage simulé et confirmation manuelle. Aucun message réel envoyé.')
} finally{
 await browser?.close()
 server.kill()
 rmSync(fixture,{force:true})
}
