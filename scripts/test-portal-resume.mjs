import {firefox} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await firefox.launch({headless:true})
try {
 const page=await browser.newPage()
 await page.route('https://www.ancfcc.gov.ma/**',r=>r.fulfill({contentType:'text/html',body:`<input name="typeDemandeur" value="persPhysique" type="radio"><input id="TextBoxNom"><select id="DropDownTypeIdentite"><option>CIN</option></select><select id="DropDownConservation"><option>FES</option></select><input id="TextBoxReference"><select id="DLLIndice"><option>07</option></select><select id="DLLIndiceSpecial"><option value=""></option><option>BIS</option></select><a id="add">Enregistrer et ajouter un titre foncier</a><table id="documentTable"><tbody></tbody></table><input id="TextBoxCapchaCode"><input type="checkbox" id="chkTerms"><button id="SWitchToNext">Suivant</button>`}))
 await page.goto('https://www.ancfcc.gov.ma/certificatspage/')
 await page.evaluate(()=>{
  window.failSecond=true;window.clicks=[];window.nextClicks=0
  window.opener={postMessage:(_m,_o,ports)=>ports[0].postMessage({fields:{TextBoxNom:'TEST'},titles:[{office:'FES',number:'123',index:'07',special:'BIS'},{office:'FES',number:'456',index:'07',special:''},{office:'FES',number:'789',index:'07',special:''}]})}
  document.getElementById('add').onclick=()=>{
   const n=document.getElementById('TextBoxReference').value
   window.clicks.push(n)
   if(n==='456'&&window.failSecond)return
   const special=document.getElementById('DLLIndiceSpecial').value
   setTimeout(()=>{
    const row=document.querySelector('tbody').insertRow()
    row.insertCell().textContent=n+'/07 '+special
    row.insertCell().textContent='FES'
    document.getElementById('DropDownConservation').disabled=true
   },120)
  }
  document.getElementById('SWitchToNext').onclick=()=>window.nextClicks++
 })
 const source=readFileSync(new URL('../src/portal-assistant.js',import.meta.url),'utf8')
 await page.evaluate(source)
 assert.match(await page.locator('[role=status]').textContent(),/Titre 2 non ajouté/)
 assert.equal(await page.locator('tbody tr').count(),1)
 await page.evaluate(()=>{window.failSecond=false;document.getElementById('TextBoxNom').value='CORRECTION';window.__ancfccAssistant.resume();window.__ancfccAssistant.resume()})
 await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('3 / 3'))
 assert.deepEqual(await page.evaluate(()=>window.clicks),['123','456','456','789'])
 assert.equal(await page.locator('#TextBoxNom').inputValue(),'CORRECTION')
 assert.equal(await page.evaluate(()=>window.nextClicks),0)
 await page.evaluate(()=>window.__ancfccAssistant.resume())
 assert.equal(await page.locator('tbody tr').count(),3)
 await page.evaluate(()=>{
  document.querySelector('tbody tr:last-child').remove()
  window.__ancfccAssistant.resume()
  Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Pause').click()
 })
 await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('En pause'))
 assert.equal(await page.locator('tbody tr').count(),2)
 await page.evaluate(()=>window.__ancfccAssistant.resume())
 assert.equal(await page.locator('tbody tr').count(),3)
 await page.locator('#TextBoxCapchaCode').fill('manual')
 await page.locator('#chkTerms').check()
 assert.equal(await page.evaluate(()=>window.nextClicks),1)
 console.log('PASS: multi-title, special reset, retry, concurrent retry, manual edits, CAPTCHA handoff')
} finally {await browser.close()}
