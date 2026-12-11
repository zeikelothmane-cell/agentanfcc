import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {writeFileSync,rmSync} from 'node:fs'
import {chromium} from 'playwright'
const url='http://127.0.0.1:5229'
const html=new URL('../cash-ui-test.html',import.meta.url)
writeFileSync(html,`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import App from '/src/App.tsx';import '/src/index.css';import '/src/premium.css';import '/src/softly.css';
createRoot(document.getElementById('root')).render(React.createElement(App,{accountId:location.search?'admin':'operator',role:location.search?'admin':'operator',onSignOut(){}}));
</script>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5229'],{env:{...process.env,VITE_SUPABASE_URL:url},stdio:'ignore'})
let browser
let opening=null,closing=null,note=null,closed=false,revision=0,submitted=0
const entries=[]
const sumCounts=c=>Object.entries(c??{}).reduce((n,[k,v])=>n+Number(k)*v,0)
const sum=e=>e.reduce((n,x)=>n+x.qty*x.unit_cents,0)
const pdf='/tmp/igl-cash-test-report.pdf'
try{
 for(let i=0;i<50;i++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,150))}}
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:390,height:850}})
 page.setDefaultTimeout(10000)
 let admin=false
 await page.route('**/rest/v1/**',r=>{
  const path=new URL(r.request().url()).pathname,p=r.request().method()==='POST'?r.request().postDataJSON():{}
  if(path.endsWith('/cash_register_read')){
   const active=entries.filter(e=>!e.voided),inflow=sum(active.filter(e=>e.payment==='cash'&&e.kind!=='out')),outflow=sum(active.filter(e=>e.kind==='out'))
   const expected=sumCounts(opening)+inflow-outflow
   const base={day:p.p_day,is_admin:admin,status:!opening?'absent':closed?'closed':'open',entries}
   return r.fulfill({json:admin?{...base,opening,closing,revision,opening_cents:sumCounts(opening),closing_cents:closing?sumCounts(closing):null,
    cash_in:inflow,cash_out:outflow,expected_cents:expected,difference_cents:closing?sumCounts(closing)-expected:null,
    totals:{cash:inflow,card:sum(active.filter(e=>e.payment==='card'))},opened_by:'Admin Exemple',closed_by:closed?'Admin Exemple':null,close_note:note}:base})
  }
  if(path.endsWith('/cash_register_open')){assert.equal(admin,true);opening=p.p_counts;return r.fulfill({json:true})}
  if(path.endsWith('/cash_register_add')){
   assert.equal(closed,false);submitted++;revision++
   entries.push({id:p.p_id,kind:p.p_kind,label:p.p_label,qty:p.p_qty,unit_cents:p.p_unit_cents,payment:p.p_payment,
    created_at:'2026-12-11T14:00:00Z',operator:admin?'Admin Exemple':'Opérateur Exemple'})
   return r.fulfill({json:true})
  }
  if(path.endsWith('/cash_register_close')){
   assert.equal(admin,true);assert.equal(p.p_revision,revision);closing=p.p_counts;note=p.p_note;closed=true
   return r.fulfill({json:true})
  }
  return r.fulfill({json:[]})
 })
 const app=url+'/cash-ui-test.html'
 async function enter(role){
  admin=role==='admin'
  await page.goto(app+(admin?'?admin':''))
  await page.getByRole('button',{name:'Caisse',exact:true}).filter({visible:true}).click()
  await page.getByRole('heading',{name:'Caisse',exact:true}).waitFor()
 }
 await enter('operator')
 await page.getByText('Demande à l’administrateur d’ouvrir la caisse.',{exact:true}).waitFor()
 assert.equal(await page.getByRole('button',{name:'Ouvrir la caisse'}).count(),0)
 await enter('admin')
 await page.getByRole('button',{name:'Ouvrir la caisse'}).click()
 let dialog=page.getByRole('dialog')
 await dialog.getByLabel('Billet de 20 DH',{exact:true}).fill('5')
 await dialog.getByLabel('Pièce de 5 DH',{exact:true}).fill('1')
 await dialog.getByRole('button',{name:'Enregistrer le fond de caisse'}).click()
 await page.getByText('Fond de caisse enregistré.',{exact:true}).waitFor()
 assert.deepEqual(opening,{2000:5,500:1})
 await enter('operator')
 await page.getByLabel('Article',{exact:true}).fill('Cahier A4')
 await page.getByLabel('Quantité',{exact:true}).fill('2')
 await page.getByLabel('Prix unitaire (DH)',{exact:true}).fill('12,50')
 await page.getByRole('button',{name:'Enregistrer le mouvement'}).click()
 await page.getByText('Cahier A4',{exact:true}).waitFor()
 assert.equal(submitted,1);assert.equal(entries[0].unit_cents,1250)
 await page.getByLabel('Article',{exact:true}).fill('Feutre')
 await page.getByLabel('Prix unitaire (DH)',{exact:true}).fill('7,50')
 await page.getByLabel('Moyen de paiement',{exact:true}).selectOption('card')
 await page.getByRole('button',{name:'Enregistrer le mouvement'}).click()
 await page.getByText('Feutre',{exact:true}).waitFor()
 assert.equal(await page.getByText('Fond d’ouverture',{exact:true}).count(),0)
 assert.equal(await page.getByRole('button',{name:'Clôturer la journée'}).count(),0)
 await enter('admin')
 await page.getByRole('button',{name:'Clôturer la journée'}).click()
 dialog=page.getByRole('dialog')
 await dialog.getByLabel('Billet de 100 DH',{exact:true}).fill('1')
 await dialog.getByLabel('Billet de 20 DH',{exact:true}).fill('1')
 await dialog.getByLabel('Pièce de 10 DH',{exact:true}).fill('1')
 await dialog.getByLabel('Note de clôture (facultative)').fill('Comptage vérifié')
 await dialog.getByRole('button',{name:'Vérifier la clôture'}).click()
 await dialog.getByText('Aucune saisie ni annulation', {exact:false}).waitFor()
 assert.equal(closed,false)
 await dialog.getByRole('button',{name:'Confirmer la clôture'}).click()
 await page.getByRole('button',{name:'Imprimer / PDF'}).waitFor()
 assert.equal(closed,true)
 assert.equal(await page.getByRole('button',{name:'Enregistrer le mouvement'}).count(),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)
 await page.emulateMedia({media:'print'})
 assert.ok(await page.locator('.cash-report-print').isVisible())
 assert.ok(!await page.locator('#root').isVisible())
 await page.pdf({path:pdf,format:'A4'})
 const printed=execFileSync('pdftotext',[pdf,'-'],{encoding:'utf8'})
 for(const match of ['Rapport journalier de caisse','Cahier A4','Feutre','Comptage vérifié','Espèces attendues','Clôturé'])assert.ok(printed.includes(match),match)
 console.log('PASS : ouverture et clôture, ventes cash et carte, rôles, rendu PDF sur mobile.')
}finally{await browser?.close();server.kill();rmSync(html,{force:true});rmSync(pdf,{force:true})}
