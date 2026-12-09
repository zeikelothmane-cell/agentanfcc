import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const origin='http://127.0.0.1:5211',html=new URL('../team-dossiers-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import '/src/premium.css';import App from '/src/App.tsx';
createRoot(document.getElementById('root')).render(React.createElement(App,{onSignOut(){},role:location.search?'admin':'operator',accountId:location.search?'admin':'op'}));
</script>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5211'],{stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:origin}})
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(origin);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(12000)
 const op={id:'a',business_date:'2026-12-08',first_name:'Client',last_name:'Exemple',phone:'0600012345',cpp:'CPP-OP',service:'property',title_keys:['["FES","123","07"]'],service_fee:20,customer_payment_status:'on_account',customer_due:10,delivery_channel:'whatsapp',whatsapp_sent_at:null}
 const mine={...op,id:'b',cpp:'CPP-ADMIN',first_name:'Autre',last_name:'Client',customer_payment_status:null,customer_due:null,delivery_channel:null}
 let requests=0, deletions=0, deleted=false
 await page.route('**/rest/v1/rpc/ancfcc_service_summary',r=>r.fulfill({json:[]}))
 await page.route('**/rest/v1/ancfcc_service_register*',r=>r.fulfill({json:[op],headers:{'content-range':'0-0/1'}}))
 await page.route('**/rest/v1/rpc/admin_team_dossiers',r=>{
  requests++;const p=r.request().postDataJSON();const rows=[{...op,owner_id:'op',operator_name:'Ghizlane'},{...mine,owner_id:'admin',operator_name:'Admin'}].filter(x=>(!deleted||x.id!==op.id)&&(p.p_filter==='all'||x.customer_payment_status==='on_account'))
  return r.fulfill({json:rows.map(x=>({...x,total_count:rows.length}))})
 })
 await page.route('**/rest/v1/rpc/admin_delete_ancfcc_dossier',async r=>{
  deletions++;assert.deepEqual(r.request().postDataJSON(),{p_id:'a',p_owner_id:'op',p_cpp:'CPP-OP'})
  deleted=true;await r.fulfill({json:true})
 })
 await page.goto(origin+'/team-dossiers-test.html')
 await page.getByRole('button',{name:'Voir les dossiers'}).click()
 await page.getByText('CPP-OP',{exact:true}).waitFor()
 assert.equal(requests,0)
 assert.equal(await page.getByRole('button',{name:/Supprimer le dossier/}).count(),0)
 await page.getByText('Pour supprimer un dossier, transmets son CPP à l’administrateur.').waitFor()
 assert.equal(await page.getByText('CPP-ADMIN',{exact:true}).count(),0)
 await page.goto(origin+'/team-dossiers-test.html?admin')
 await page.getByRole('button',{name:'Voir les dossiers'}).click()
 const other=page.getByRole('article',{name:'Client Exemple'})
 await other.locator('header').getByText('Ghizlane',{exact:true}).waitFor()
 await other.getByText('CPP-OP',{exact:true}).waitFor()
 assert.equal(await other.getByText('FES / 123 / 07',{exact:true}).count(),1)
 assert.equal(await other.getByRole('button',{name:'Modifier',exact:true}).count(),0)
 assert.equal(await other.getByRole('button',{name:/Préparer WhatsApp/}).count(),0)
 const remove=other.getByRole('button',{name:/Supprimer le dossier/})
 await remove.waitFor()
 const own=page.getByRole('article',{name:'Autre Client'})
 await own.getByRole('button',{name:'Modifier',exact:true}).waitFor()
 await page.getByLabel('Suivi client').selectOption('due')
 await page.getByText('1 dossier',{exact:true}).waitFor()
 assert.equal(await own.count(),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 page.once('dialog',d=>d.dismiss());await remove.click()
 assert.equal(deletions,0)
 page.once('dialog',d=>d.accept());await remove.click()
 await page.getByText('Dossier supprimé de l’agent.').waitFor()
 await other.waitFor({state:'detached'})
 assert.equal(deletions,1)
 console.log('PASS: admin and operator paths, named author in header, dossier details, filters and existing write boundaries.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
