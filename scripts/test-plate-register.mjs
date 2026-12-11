import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const url='http://127.0.0.1:5227'
const html=new URL('../plate-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import App from '/src/App.tsx';import '/src/index.css';import '/src/premium.css';import '/src/softly.css';
createRoot(document.getElementById('root')).render(React.createElement(App,{accountId:location.search?'admin':'operator',role:location.search?'admin':'operator',onSignOut(){}}));
</script>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5227'],{env:{...process.env,VITE_SUPABASE_URL:url},stdio:'ignore'})
const entries=[]
const attempts=[]
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(12000)
 await page.route('**/rest/v1/**',r=>{
  const path=new URL(r.request().url()).pathname
  const p=r.request().method()==='POST'?r.request().postDataJSON():{}
  if(path.endsWith('/plate_register_day')){
   const plates=p.p_day==='2020-01-01'?[]:entries
   return r.fulfill({json:{count:plates.length,total:plates.reduce((n,x)=>n+x.price,0),plates,
    clients:plates.length?[{key:'1',name:plates[0].client_name,count:plates.length,amount:plates.reduce((n,x)=>n+x.price,0)}]:[]}})
  }
  if(path.endsWith('/plate_register_add_vehicle')){
   attempts.push(p.p_id)
   if(!entries.some(x=>x.id===p.p_id))entries.push({id:p.p_id,client_name:p.p_registration,registration:p.p_registration,price:p.p_price,created_at:'2026-12-11T12:00:00Z',operator_name:'Exemple opérateur',version:0})
   if(attempts.length===1)return r.abort()
   return r.fulfill({json:'2026-12-11'})
  }
  if(path.endsWith('/admin_plate_register_change')){
   const index=entries.findIndex(x=>x.id===p.p_id)
   if(p.p_remove)entries.splice(index,1)
   else Object.assign(entries[index],{price:p.p_price,version:1})
   return r.fulfill({json:true})
  }
  return r.fulfill({json:[]})
 })
 await page.goto(url+'/plate-test.html')
 const tab=page.getByRole('button',{name:'Immatriculations',exact:true}).filter({visible:true})
 await tab.click()
 const name=page.getByLabel('Numéro d’immatriculation')
 await name.fill('12345 أ 6')
 await page.getByLabel('Prix par plaque (DH)').fill('25,50')
 const add=page.getByRole('button',{name:'+1 plaque',exact:true})
 await add.click()
 await page.getByRole('alert').filter({hasText:'Enregistrement non confirmé'}).waitFor()
 await add.click()
 await page.getByText('Plaque enregistrée (+1).',{exact:true}).waitFor()
 assert.equal(attempts[0],attempts[1])
 await page.getByLabel('Prix par plaque (DH)').fill('30')
 await add.click()
 const count=page.getByRole('list',{name:'Totaux par immatriculation'})
 await count.getByText(/2 plaques.*55,50/).waitFor()
 assert.equal(await page.getByRole('button',{name:/Modifier le prix|Supprimer la plaque/}).count(),0)
 await page.getByLabel('Jour à consulter').fill('2020-01-01')
 await page.getByText('Aucune plaque enregistrée ce jour.').waitFor()
 await page.goto(url+'/plate-test.html?admin')
 await tab.click()
 const cards=page.getByRole('article',{name:'12345 أ 6'})
 await cards.first().getByText('Exemple opérateur',{exact:true}).waitFor()
 await cards.first().getByRole('button',{name:'Modifier le prix'}).click()
 const dialog=page.getByRole('dialog')
 await dialog.getByLabel('Prix par plaque (DH)').fill('31')
 await dialog.getByRole('button',{name:'Enregistrer le prix'}).click()
 await page.getByText('Prix de la plaque modifié.',{exact:true}).waitFor()
 await cards.first().getByRole('button',{name:/Supprimer la plaque/}).click()
 await dialog.getByRole('button',{name:'Confirmer la suppression'}).click()
 await count.getByText(/1 plaque.*30,00/).waitFor()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 console.log('PASS: menu and mobile form, +1 per click, retry deduplication, registration totals, date filter and admin correction.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
