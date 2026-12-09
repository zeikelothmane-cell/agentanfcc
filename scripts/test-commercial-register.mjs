import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const html=new URL('../rc-ui-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import App from '/src/App.tsx';
createRoot(document.getElementById('root')).render(React.createElement(App,{role:'operator',onSignOut:()=>{}}));</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5199'],{stdio:'ignore'})
let browser
try{
 for(let i=0;i<50;i++){try{await fetch('http://127.0.0.1:5199');break}catch{await new Promise(r=>setTimeout(r,200))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage','--disable-gpu']})
 const page=await browser.newPage({viewport:{width:1280,height:850}})
 const rows=[]
 await page.route('**/rest/v1/commercial_register_cases**',async r=>{
  const req=r.request()
  const reply=(value,headers={})=>r.fulfill({json:value,headers:{'access-control-allow-origin':'*',...headers}})
  if(req.method()==='POST'){
   const saved={...req.postDataJSON(),id:'rc-fictif',created_at:'2026-12-09T10:00:00Z',whatsapp_sent_at:null}
   rows.push(saved);await reply({id:saved.id})
  }else if(req.method()==='PATCH'){
   Object.assign(rows[0],req.postDataJSON());await reply({id:rows[0].id})
  }else{
   const url=new URL(req.url())
   const match=rows.filter(x=>url.searchParams.get('delivery_channel')!=='eq.whatsapp'||x.stage==='ready'&&!x.whatsapp_sent_at&&x.delivery_channel==='whatsapp')
   await reply(match,{'content-range':match.length?'0-0/1':'*/0','access-control-expose-headers':'Content-Range'})
  }
 })
 await page.context().route('https://servicesenligne.justice.gov.ma/**',r=>r.fulfill({contentType:'text/html',body:'<h1>Portail officiel (simulation)</h1>'}));
 await page.goto('http://127.0.0.1:5199/rc-ui-test.html')
 const official=page.getByRole('link',{name:'Registre du commerce',exact:true})
 assert.equal(await official.getAttribute('href'),'https://servicesenligne.justice.gov.ma/#/home')
 assert.equal(await official.getAttribute('target'),'_blank')
 const [portal]=await Promise.all([page.waitForEvent('popup'),official.click()]);
 await portal.getByRole('heading',{name:'Portail officiel (simulation)'}).waitFor();
 assert.equal(portal.url(),'https://servicesenligne.justice.gov.ma/#/home');
 await portal.close();
 assert.equal(await page.getByLabel('Numéro RC').count(),0)
 await page.getByRole('button',{name:'Demandes',exact:true}).click()
 await page.getByRole('button',{name:'Dossiers RC déjà enregistrés'}).click()
 await page.getByRole('heading',{name:'Registre du commerce',exact:true}).waitFor()
 await page.getByLabel('Dénomination / nom du commerçant').fill('Société Fictive')
 await page.getByLabel('Tribunal d’immatriculation').fill('Tribunal test')
 await page.getByLabel('Numéro RC').fill('00042')
 await page.getByLabel('Prénom du client').fill('Amina')
 await page.getByLabel('Nom du client',{exact:true}).fill('Exemple')
 await page.getByLabel('Téléphone du client').fill('0600000000')
 await page.getByLabel('Paiement du client').selectOption('on_account')
 await page.getByLabel('Reste à encaisser (DH)').fill('180')
 await page.getByLabel('Remise du document').selectOption('whatsapp')
 await page.getByRole('button',{name:'Enregistrer dans l’agent'}).click()
 await page.getByRole('heading',{name:'Société Fictive'}).waitFor()
 assert.equal(await page.locator('.dossier-card').getByText('RC 00042',{exact:true}).count(),1)
 assert.equal(rows[0].rc_number,'00042')
 assert.equal(rows[0].customer_due,180)
 assert.equal(await page.getByRole('button',{name:'Préparer WhatsApp'}).count(),0)
 await page.getByRole('button',{name:'Modifier',exact:true}).click()
 await page.getByLabel('État du dossier').selectOption('ready')
 await page.getByLabel('Code de demande Justice').fill('DEMO-001')
 await page.getByRole('button',{name:'Enregistrer dans l’agent'}).click()
 await page.getByRole('button',{name:'Préparer WhatsApp'}).click()
 const dialog=page.getByRole('dialog',{name:'Préparer la remise WhatsApp'})
 assert.match(await dialog.getByLabel('Message à envoyer').inputValue(),/extrait du registre du commerce/)
 assert.equal(await page.getByRole('link',{name:'Ouvrir la délivrance'}).getAttribute('href'),'https://servicesenligne.justice.gov.ma/#/delivranceDemande')
 console.log('PASS : onglet opérateur, fiche RC fictive, solde, code, suivi et message PDF sans dépôt ni envoi')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
