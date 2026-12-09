import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const url='http://127.0.0.1:5223'
const html=new URL('../portal-services-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import App from '/src/App.tsx';import '/src/index.css';import '/src/premium.css';import '/src/softly.css';
createRoot(document.getElementById('root')).render(React.createElement(App,{accountId:location.search?'admin':'operator',role:location.search?'admin':'operator',onSignOut(){}}));
</script>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5223'],{env:{...process.env,VITE_SUPABASE_URL:url},stdio:'ignore'})
const entries=[]
let managed=0
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(12000)
 for(const domain of ['taamir.gov.ma','ziara.dgapr.gov.ma']){
  await page.context().route('https://'+domain+'/**',r=>{
   assert.equal(r.request().method(),'GET');assert.equal(new URL(r.request().url()).search,'')
   return r.fulfill({contentType:'text/html; charset=utf-8',body:'<title>Portail simulé</title><h1>Portail simulé</h1>'})
  })
 }
 await page.route('**/rest/v1/**',r=>{
  const path=new URL(r.request().url())
  if(path.pathname.endsWith('/portal_service_operations')){
   if(r.request().method()==='POST'){
    entries.push({...r.request().postDataJSON(),owner_id:'operator',business_date:'2026-12-09',version:0,operator_name:'Opératrice Exemple'})
    return r.fulfill({status:201})
   }
   const portal=path.searchParams.get('portal')?.replace('eq.','')
   return r.fulfill({json:entries.filter(e=>e.portal===portal).map(({owner_id,service_fee,version,operator_name,...e})=>e)})
  }
  if(path.pathname.endsWith('/admin_portal_operations')){
   return r.fulfill({json:entries.filter(e=>e.portal===r.request().postDataJSON().p_portal)})
  }
  if(path.pathname.endsWith('/admin_manage_portal_operation')){
   managed++;const arg=r.request().postDataJSON()
   assert.equal(arg.p_portal,'ziara')
   const index=entries.findIndex(e=>e.visit_id===arg.p_visit_id)
   if(arg.p_delete)entries.splice(index,1)
   else Object.assign(entries[index],{service_fee:arg.p_fee,version:1})
   return r.fulfill({json:true})
  }
  return r.fulfill({json:[]})
 })
 await page.goto(url+'/portal-services-test.html')
 async function launch(label,target){
  const link=page.getByRole('link',{name:label,exact:true})
  const menu=page.getByRole('button',{name:'Menu',exact:true})
  if(!await link.isVisible())await menu.click()
  const [popup]=await Promise.all([page.waitForEvent('popup'),link.click()])
  await popup.getByRole('heading',{name:'Portail simulé'}).waitFor({timeout:5000})
  assert.equal(popup.url(),target)
  await popup.close()
  await page.bringToFront()
  await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))})
  return page.getByRole('dialog')
 }
 const urban='https://taamir.gov.ma/karazal/index.jsp',ziara='https://ziara.dgapr.gov.ma/login'
 let dialog=await launch('Géoportail urbanisme',urban)
 await dialog.getByRole('button',{name:'Non, rien à enregistrer'}).click()
 assert.equal(entries.length,0)
 for(const [label,target,first] of [['Géoportail urbanisme',urban,'Amina'],['منصة زيارة',ziara,'Ali']]){
  dialog=await launch(label,target)
  await dialog.getByRole('button',{name:'Oui, enregistrer'}).click()
  await dialog.getByLabel('Nom du client',{exact:true}).fill('Exemple')
  await dialog.getByLabel('Prénom du client',{exact:true}).fill(first)
  await dialog.getByLabel('Téléphone du client').fill('06 00 00 00 42')
  await dialog.getByLabel('Frais de service (DH)').fill('25,50')
  if(label==='Géoportail urbanisme')await dialog.getByLabel('Type de service').selectOption('note_renseignement')
  await dialog.getByRole('button',{name:'Enregistrer l’opération',exact:true}).click()
  const card=page.getByRole('article',{name:first+' Exemple'})
  await card.getByRole('link',{name:'0600000042'}).waitFor()
  assert.equal(await card.getByRole('button',{name:/Modifier|Supprimer/}).count(),0)
  await card.getByRole('button',{name:'Ticket de dépôt'}).click()
  await page.getByRole('dialog').getByText(first,{exact:true}).waitFor()
  await page.getByRole('button',{name:'Fermer',exact:true}).click()
 }
 assert.deepEqual(entries.map(e=>[e.portal,e.operation_kind,e.service_fee]),[['urbanisme','note_renseignement',25.5],['ziara','visit',25.5]])
 await page.goto(url+'/portal-services-test.html?admin')
 await page.getByRole('button',{name:'Voir les dossiers'}).click()
 await page.getByRole('button',{name:'Opérations Ziara',exact:true}).click()
 const card=page.getByRole('article',{name:'Ali Exemple'})
 await card.getByText('Opératrice Exemple',{exact:true}).waitFor()
 assert.equal(await page.getByRole('article',{name:'Amina Exemple'}).count(),0)
 await card.getByRole('button',{name:'Modifier',exact:true}).click()
 await page.getByRole('dialog').getByLabel('Frais de service (DH)').fill('30')
 await page.getByRole('dialog').getByRole('button',{name:'Enregistrer les modifications'}).click()
 await page.getByText('Opération modifiée.').waitFor()
 assert.equal(entries[1].service_fee,30)
 await card.getByRole('button',{name:/Supprimer le dossier/}).click()
 await page.getByRole('dialog').getByRole('button',{name:'Confirmer la suppression'}).click()
 await card.waitFor({state:'detached'})
 assert.equal(managed,2)
 assert.deepEqual(entries.map(e=>e.portal),['urbanisme'])
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 console.log('PASS: mobile links, return prompt, No does not record, both forms, cards, tickets and admin controls.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
