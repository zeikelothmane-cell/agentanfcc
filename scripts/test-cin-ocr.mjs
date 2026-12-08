import {chromium,firefox} from 'playwright'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
import {writeFileSync,unlinkSync} from 'node:fs'
const fixture=new URL('../ocr-ui-test.html',import.meta.url)
writeFileSync(fixture,`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">
import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';import IdentityEntry,{emptyIdentity} from '/src/IdentityEntry.tsx';
function Test(){const [value,update]=React.useState({...emptyIdentity,last:'ANCIEN'});const [busy,onScan]=React.useState(false);return React.createElement(IdentityEntry,{value,update,busy,onScan})}createRoot(document.getElementById('root')).render(React.createElement(Test));
</script></body></html>`)
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5198'],{stdio:'ignore'})
let browser
try {
 for(let i=0;i<60;i++){try{await fetch('http://127.0.0.1:5198');break}catch{await new Promise(r=>setTimeout(r,200))}}
 const executablePath=process.env.CIN_TEST_CHROMIUM
 browser=executablePath?await chromium.launch({headless:true,executablePath,args:['--disable-dev-shm-usage','--disable-gpu']}):await firefox.launch({headless:true})
 const page=await browser.newPage({viewport:{width:390,height:844},...(executablePath?{isMobile:true,hasTouch:true}:{})})
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message))
 await page.route('**/ocr-test',r=>r.fulfill({contentType:'text/html',body:'<html><body>OCR test</body></html>'}))
 await page.goto('http://127.0.0.1:5198/ocr-test')
 const result=await page.evaluate(async()=>{
  const {recognizeCard}=await import('/src/cinOcr.ts')
  const c=document.createElement('canvas');c.width=1600;c.height=1000
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black';ctx.font='48px Arial'
  const lines=['ROYAUME DU MAROC','Nom : EXEMPLE','Prénom : AMINE','AB123456']
  lines.forEach((t,i)=>ctx.fillText(t,80,100+i*170))
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillText('الاسم العائلي: مثال',1500,800);ctx.fillText('الاسم الشخصي: أمين',1500,930);ctx.direction='ltr';ctx.textAlign='left'
  const frontPhoto=c.toDataURL('image/png')
  const front=await recognizeCard(c,'front','auto',()=>{})
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black'
  ;['Adresse : 12 RUE TEST','QUARTIER EXEMPLE','FES'].forEach((t,i)=>ctx.fillText(t,80,100+i*100))
  const back=await recognizeCard(c,'back','auto',()=>{})
  const backPhoto=c.toDataURL('image/png')
  // Synthetic CNIE layout: no name labels, given name above family name.
  ctx.fillStyle='#faf2e8';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black';ctx.font='bold 44px Arial'
  ctx.fillText('ROYAUME DU MAROC',50,91);ctx.fillText('CARTE NATIONALE',50,145)
  ctx.fillText('AMINE',600,285);ctx.fillText('EXEMPLE',600,411)
  ctx.fillText('Né le 01.01.1980',600,478);ctx.fillText('AB123456',125,934)
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillText('أمين',1581,265);ctx.fillText('مثال',1581,382);ctx.direction='ltr';ctx.textAlign='left'
  const guidedFrontPhoto=c.toDataURL('image/png')
  const guided=await recognizeCard(c,'front','auto',()=>{},{framed:true})
  ctx.fillStyle='#f1f6f7';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black'
  ctx.fillText('Autre rubrique 87654321',80,328)
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillText('العنوان: حي النور فاس',1485,526);ctx.direction='ltr';ctx.textAlign='left'
  ctx.fillText('IDMAR<<<<<<<<<<<<',80,720)
  const guidedBackPhoto=c.toDataURL('image/png')
  const guidedBack=await recognizeCard(c,'back','auto',()=>{},{framed:true,frontModel:guided.model})
  return {front:front.fields,back:back.fields,frontPhoto,backPhoto,guided:guided.fields,guidedBack:guidedBack.fields,guidedFrontPhoto,guidedBackPhoto}
 })
 console.log(JSON.stringify({front:result.front,back:result.back}))
 assert.equal(result.front.last,'EXEMPLE')
 assert.equal(result.front.first,'AMINE')
 assert.equal(result.front.cin,'AB123456')
 assert.equal(result.front.lastAr,'مثال')
 assert.equal(result.front.firstAr,'أمين')
 assert.match(result.back.address,/12 RUE TEST.*QUARTIER EXEMPLE.*FES/)
 console.log(JSON.stringify({guided:result.guided,guidedBack:result.guidedBack}))
 assert.equal(result.guided.first,'AMINE')
 assert.equal(result.guided.last,'EXEMPLE')
 assert.equal(result.guided.firstAr,'أمين')
 assert.equal(result.guided.lastAr,'مثال')
 assert.equal(result.guided.cin,'AB123456')
 assert.match(result.guidedBack.address,/حي النور فاس/)
 assert.doesNotMatch(result.guidedBack.address,/87654321|MAR/)
 await page.goto('http://127.0.0.1:5198/ocr-ui-test.html')
 const scanner=page.getByRole('dialog',{name:'Scanner la carte d’identité'})
 const next=scanner.getByRole('button',{name:'Passer au verso',exact:true})
 const accept=scanner.getByRole('button',{name:'Remplir le formulaire',exact:true})
 const canReadFront=scanner.getByRole('region',{name:'Données lues au recto'})
 const canReadBack=scanner.getByRole('region',{name:'Données lues au verso'})
 const retake=scanner.getByRole('button',{name:'Relire cette face',exact:true})
 const name=page.getByRole('textbox',{name:/Nom en français/})
 await page.evaluate(async ({guidedFrontPhoto,guidedBackPhoto})=>{
  const {cardFrame}=await import('/src/captureQuality.ts')
  const photos=await Promise.all([guidedFrontPhoto,guidedBackPhoto].map(async url=>{const img=new Image();img.src=url;await img.decode();return img}))
  window.testCameraStreams=[]
  window.testFace=0
  window.testClipped=true
  navigator.mediaDevices.getUserMedia=async()=>{
   const img=photos[window.testFace]
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1920
   const context=canvas.getContext('2d')
   const viewHeight=canvas.width/1.586;const box=cardFrame(canvas.width,viewHeight)
   function paint(){
    context.fillStyle='#383838';context.fillRect(0,0,canvas.width,canvas.height)
    const shift=window.testFace===0?canvas.width*(window.testClipped ? .105 : .027):0
    context.drawImage(img,box.x*canvas.width+shift,(canvas.height-viewHeight)/2+box.y*viewHeight,box.w*canvas.width,box.h*viewHeight)
   }
   paint()
   const stream=canvas.captureStream(10)
   window.testCameraStreams.push(stream)
   const timer=setInterval(()=>{paint();if(stream.getTracks().every(t=>t.readyState==='ended'))clearInterval(timer)},100)
   return stream
  }
 },result)
 await page.getByRole('button',{name:'Scanner la CIN',exact:true}).click()
 await scanner.waitFor({timeout:10000})
 assert.equal(Math.round((await scanner.boundingBox()).width),390)
 assert.equal(await scanner.getByRole('button',{name:'Prendre la photo manuellement'}).count(),0)
 await scanner.getByRole('status').filter({hasText:'Placez les quatre bords'}).waitFor()
 await page.waitForTimeout(1400)
 assert.equal(await canReadFront.count(),0)
 assert.equal(await scanner.locator('video').count(),1)
 await page.evaluate(()=>{window.testClipped=false})
 await canReadFront.waitFor({timeout:45000})
 assert.match(await canReadFront.innerText(),/AMINE/)
 assert.match(await canReadFront.innerText(),/مثال/)
 assert.equal(await name.inputValue(),'ANCIEN')
 if(process.env.CIN_TEST_SCREENSHOT)await page.screenshot({path:process.env.CIN_TEST_SCREENSHOT})
 await retake.click()
 await canReadFront.waitFor({timeout:45000})
 assert.equal(await name.inputValue(),'ANCIEN')
 await page.evaluate(()=>{window.testFace=1})
 await next.click()
 await scanner.getByText('Verso de la carte d’identité',{exact:true}).waitFor({timeout:10000})
 await canReadBack.waitFor({timeout:45000})
 assert.match(await canReadBack.innerText(),/حي النور فاس/)
 assert.equal(await name.inputValue(),'ANCIEN')
 await accept.click()
 await scanner.waitFor({state:'hidden',timeout:10000})
 await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('champ(s) rempli(s)'),{},{timeout:90000})
 assert.equal(await name.inputValue(),'EXEMPLE')
 assert.equal(await page.getByRole('textbox',{name:/Prénom en français/}).inputValue(),'AMINE')
 assert.equal(await page.getByRole('textbox',{name:/Nom en arabe/}).inputValue(),'مثال')
 assert.equal(await page.getByRole('textbox',{name:/Prénom en arabe/}).inputValue(),'أمين')
 assert.equal(await page.getByRole('textbox',{name:/Numéro de CIN/}).inputValue(),'AB123456')
 assert.match(await page.getByRole('textbox',{name:/Adresse du verso/}).inputValue(),/حي النور فاس/)
 assert.equal(await page.evaluate(()=>window.testCameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),true)
 await name.fill('CORRECTION')
 await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}})
 await page.getByRole('button',{name:'Scanner la CIN',exact:true}).click()
 await scanner.getByRole('alert').filter({hasText:'Caméra indisponible'}).waitFor()
 const path={mimeType:'image/png'}
 await scanner.getByLabel('Choisir le recto').setInputFiles({...path,name:'recto-test.png',buffer:Buffer.from(result.frontPhoto.split(',')[1],'base64')})
 await next.click()
 await scanner.getByLabel('Choisir le verso').setInputFiles({...path,name:'verso-test.png',buffer:Buffer.from(result.backPhoto.split(',')[1],'base64')})
 await accept.click()
 await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('champ(s) rempli(s)'),{},{timeout:90000})
 assert.equal(await name.inputValue(),'CORRECTION')
 console.log('PASS: pas de capture si le bord droit est coupé, lecture sans déclencheur, régions de résultats par face, ordre CNIE, adresse isolée, champs écrits après revue, reprise et galerie')
} finally {await browser?.close();server.kill();unlinkSync(fixture)}
