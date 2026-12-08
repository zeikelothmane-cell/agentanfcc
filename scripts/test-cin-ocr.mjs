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
  ctx.fillText('AMINE',600,336);ctx.fillText('EXEMPLE',600,438)
  ctx.fillText('Né le 01.01.1980',600,515);ctx.fillText('AB123456',125,877)
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillText('أمين',1581,302);ctx.fillText('مثال',1581,411);ctx.direction='ltr';ctx.textAlign='left'
  const frontJpeg=c.toDataURL('image/jpeg').split(',')[1]
  const guidedFrontPhoto=c.toDataURL('image/png')
  const guided=await recognizeCard(c,'front','auto',()=>{},{framed:true})
  ctx.fillStyle='#f1f6f7';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black'
  ctx.fillText('Autre rubrique 87654321',80,328)
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillText('العنوان: حي النور فاس',1485,592);ctx.direction='ltr';ctx.textAlign='left'
  ctx.fillText('IDMAR<<<<<<<<<<<<',80,720)
  const backJpeg=c.toDataURL('image/jpeg').split(',')[1]
  const guidedBackPhoto=c.toDataURL('image/png')
  const guidedBack=await recognizeCard(c,'back','auto',()=>{},{framed:true})
  return {front:front.fields,back:back.fields,frontJpeg,backJpeg,frontPhoto,backPhoto,guided:guided.fields,guidedBack:guidedBack.fields,guidedFrontPhoto,guidedBackPhoto}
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
 const name=page.getByRole('textbox',{name:/Nom en français/}).and(page.locator('input.input'))
 await page.evaluate(async ({guidedFrontPhoto,guidedBackPhoto})=>{
  const {cardFrame}=await import('/src/captureQuality.ts')
  const photos=await Promise.all([guidedFrontPhoto,guidedBackPhoto].map(async url=>{const img=new Image();img.src=url;await img.decode();return img}))
  window.testCameraStreams=[]
  window.testFace=0
  navigator.mediaDevices.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1920
   const context=canvas.getContext('2d')
   const viewHeight=canvas.width/1.586;const box=cardFrame(canvas.width,viewHeight)
   function paint(){
    const img=photos[window.testFace]
    context.fillStyle='#383838';context.fillRect(0,0,canvas.width,canvas.height)
    const shift=window.testFace===0?canvas.width*.027:0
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
 const recto=scanner.getByRole('button',{name:'Photographier le recto'})
 const verso=scanner.getByRole('button',{name:'Photographier le verso'})
 await recto.click()
 await verso.waitFor()
 assert.equal(await name.inputValue(),'ANCIEN')
 assert.equal(await scanner.getByText('Lecture automatique en cours…').count(),0)
 await page.evaluate(()=>{window.testFace=1})
 await page.waitForTimeout(240)
 const started=Date.now()
 await verso.click()
 const apply=scanner.getByRole('button',{name:'Remplir le formulaire'})
 await apply.waitFor({timeout:45000})
 console.log('Lecture après le deuxième déclenchement : '+(Date.now()-started)+' ms')
 assert.equal(await name.inputValue(),'ANCIEN')
 await scanner.getByRole('textbox',{name:'Prénom en français',exact:true}).fill('À CORRIGER')
 await scanner.getByRole('button',{name:'Relire : Prénom en français',exact:true}).click()
 const selection=scanner.getByTestId('scan-selection')
 await selection.scrollIntoViewIfNeeded()
 const box=await selection.boundingBox()
 await page.mouse.move(box.x+box.width*.39,box.y+box.height*.335)
 await page.mouse.down()
 await page.mouse.move(box.x+box.width*.64,box.y+box.height*.395)
 await page.mouse.up()
 await scanner.getByRole('button',{name:'Lire cette zone'}).click()
 await scanner.getByText('Champ mis à jour. Vérifiez le texte ci-dessous.').waitFor({timeout:30000})
 assert.equal(await scanner.getByRole('textbox',{name:'Prénom en français',exact:true}).inputValue(),'AMINE')
 await apply.click()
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
 await scanner.getByRole('alert').filter({hasText:'Caméra indisponible'}).waitFor()
 await scanner.getByLabel('Choisir le verso').setInputFiles({...path,name:'verso-test.png',buffer:Buffer.from(result.backPhoto.split(',')[1],'base64')})
 await apply.click({timeout:45000})
 await scanner.waitFor({state:'hidden',timeout:10000})
 await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('champ(s) rempli(s)'),{},{timeout:90000})
 assert.equal(await name.inputValue(),'CORRECTION')
 // Emulates the Swift bridge, not Apple OCR. Missing Arabic is supplied by the local reader.
 await page.evaluate(({frontJpeg,backJpeg})=>{
  Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{iglCnie:{postMessage:ticket=>{
   const fields={first:'AMINE',last:'EXEMPLE',cin:'AB123456'}
   window.dispatchEvent(new CustomEvent('igl:cnie:result',{detail:{ticket,fields,arabic:false,front:frontJpeg,back:backJpeg}}))
  }}}}})
 }, result)
 await page.getByRole('button',{name:'Scanner la CIN',exact:true}).click()
 await scanner.getByRole('button',{name:'Ouvrir le scanner iPhone'}).click()
 await apply.waitFor({timeout:45000})
 assert.equal(await scanner.getByRole('textbox',{name:'Nom en français',exact:true}).inputValue(),'EXEMPLE')
 assert.equal(await scanner.getByRole('textbox',{name:'Prénom en arabe',exact:true}).inputValue(),'أمين')
 assert.match(await scanner.getByRole('textbox',{name:'Adresse du verso',exact:true}).inputValue(),/حي النور فاس/)
 await apply.click()
 await scanner.waitFor({state:'hidden',timeout:10000})
 assert.equal(await name.inputValue(),'CORRECTION')
 console.log('PASS: transfert iPhone simulé, lecture locale des champs manquants, confirmation et respect des corrections')
 console.log('PASS: deux déclenchements sans écran intermédiaire, sélection et relecture d’une ligne sur la photo, six champs aux bons emplacements, galerie et correction manuelle préservée')
} finally {await browser?.close();server.kill();unlinkSync(fixture)}
