import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'

const url='http://127.0.0.1:5206'
const html=new URL('../rc-admin-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import '/src/index.css';import RcOperations from '/src/RcOperations.tsx';
function Test(){const [revision,update]=React.useState(0);return React.createElement(RcOperations,{revision,isAdmin:!!location.search,onChanged:()=>update(n=>n+1)})}
createRoot(document.getElementById('root')).render(React.createElement(Test));
</script></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5206'],{stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:url}})
let browser
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage','--disable-gpu']})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 const entries=[
  {owner_id:'op1',visit_id:'visit1',version:0,rc_number:'00042',operation_kind:'Extrait',business_date:'2026-12-08',service_fee:50},
  {owner_id:'op2',visit_id:'visit2',version:0,rc_number:'00077',operator_name:'Ghizlane',rc_court:'Commerce de Fès',operation_kind:'Copie',business_date:'2026-12-08',service_fee:80}
 ]
 let calls=0
 await page.route('**/rest/v1/rc_service_fees*',r=>r.fulfill({json:entries.filter(e=>e.owner_id==='op1')
  .map(({owner_id,service_fee,version,...row})=>row)}))
 await page.route('**/rest/v1/rpc/admin_rc_tracking_cards',r=>r.fulfill({json:entries}))
 await page.route('**/rest/v1/rpc/admin_manage_rc_tracking_operation',async r=>{
  calls++
  const p=r.request().postDataJSON()
  const index=entries.findIndex(e=>e.owner_id===p.p_owner_id&&e.visit_id===p.p_visit_id&&e.version===p.p_version)
  if(index<0){await r.fulfill({json:false});return}
  if(p.p_delete)entries.splice(index,1)
  else Object.assign(entries[index],{rc_number:p.p_rc_number,operation_kind:p.p_operation_kind,service_fee:p.p_service_fee,version:p.p_version+1})
  await r.fulfill({json:true})
 })
 await page.goto(url+'/rc-admin-test.html')
 await page.getByText('RC 00042',{exact:true}).waitFor()
 assert.equal(await page.getByText('RC 00077',{exact:true}).count(),0)
 assert.equal(await page.getByRole('button',{name:'Modifier',exact:true}).count(),0)
 assert.equal(await page.getByRole('button',{name:'Supprimer',exact:true}).count(),0)
 assert.equal(await page.getByText('Frais de service', {exact:false}).count(),0)
 await page.goto(url+'/rc-admin-test.html?admin')
 const toEdit=page.getByRole('listitem').filter({hasText:'RC 00077'})
 await toEdit.getByText('Ghizlane',{exact:true}).waitFor()
 assert.equal(await toEdit.getAttribute('class'),'dossier-card')
 await toEdit.getByText('Commerce de Fès',{exact:true}).waitFor()
 await toEdit.getByRole('button',{name:'Modifier'}).click()
 const edit=page.getByRole('dialog',{name:'Modifier l’opération RC'})
 await edit.getByLabel('Numéro RC',{exact:true}).fill('00123')
 await edit.getByLabel('Prix du service (DH)').fill('90,50')
 await edit.getByRole('button',{name:'Enregistrer les modifications'}).click()
 await page.getByText('RC 00123',{exact:true}).waitFor()
 assert.equal(entries[1].service_fee,90.5)
 const toDelete=page.getByRole('listitem').filter({hasText:'RC 00123'})
 await toDelete.getByRole('button',{name:'Supprimer'}).click()
 const confirm=page.getByRole('dialog',{name:'Supprimer l’opération RC ?'})
 await confirm.getByRole('button',{name:'Annuler'}).click()
 assert.equal(calls,1)
 await toDelete.getByRole('button',{name:'Supprimer'}).click()
 await confirm.getByRole('button',{name:'Confirmer la suppression'}).click()
 await page.getByText('Opération supprimée de la liste et des totaux.').waitFor()
 await page.getByText('RC 00123',{exact:true}).waitFor({state:'detached'})
 assert.equal(entries.length,1)
 assert.equal(entries[0].rc_number,'00042')
 assert.equal(calls,2)
 console.log('PASS : aucun bouton opérateur, édition admin, annulation sans écriture, suppression de la seule ligne choisie.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true})}
