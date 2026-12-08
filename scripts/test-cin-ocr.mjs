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
  return {front:front.fields,back:back.fields,frontPhoto,backPhoto:c.toDataURL('image/png')}
 })
 console.log(JSON.stringify({front:result.front,back:result.back}))
 assert.equal(result.front.last,'EXEMPLE')
 assert.equal(result.front.first,'AMINE')
 assert.equal(result.front.cin,'AB123456')
 assert.equal(result.front.lastAr,'مثال')
 assert.equal(result.front.firstAr,'أمين')
 assert.match(result.back.address,/12 RUE TEST.*QUARTIER EXEMPLE.*FES/)
 await page.goto('http://127.0.0.1:5198/ocr-ui-test.html')
 const scanner=page.getByRole('dialog',{name:'Scanner la carte d’identité'})
 const accept=scanner.getByRole('button',{name:'Utiliser cette photo',exact:true})
 const retake=scanner.getByRole('button',{name:'Reprendre la photo',exact:true})
 const name=page.getByRole('textbox',{name:/Nom en français/})
 await page.evaluate(async ({frontPhoto,backPhoto})=>{
  const {cardFrame}=await import('/src/captureQuality.ts')
  const photos=await Promise.all([frontPhoto,backPhoto].map(async url=>{const img=new Image();img.src=url;await img.decode();return img}))
  window.testCameraStreams=[]
  window.testFace=0
  navigator.mediaDevices.getUserMedia=async()=>{
   const img=photos[window.testFace]
   const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1009
   const context=canvas.getContext('2d')
   const box=cardFrame(canvas.width,canvas.height)
   function paint(){
    context.fillStyle='#383838';context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(img,box.x*canvas.width,box.y*canvas.height,box.w*canvas.width,box.h*canvas.height)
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
 await accept.waitFor({timeout:10000})
 assert.equal(await name.inputValue(),'ANCIEN')
 if(process.env.CIN_TEST_SCREENSHOT)await page.screenshot({path:process.env.CIN_TEST_SCREENSHOT})
 await retake.click()
 await accept.waitFor({timeout:10000})
 assert.equal(await name.inputValue(),'ANCIEN')
 await page.evaluate(()=>{window.testFace=1})
 await accept.click()
 await scanner.getByText('Verso de la carte d’identité',{exact:true}).waitFor({timeout:10000})
 await accept.waitFor({timeout:10000})
 assert.equal(await name.inputValue(),'ANCIEN')
 await accept.click()
 await scanner.waitFor({state:'hidden',timeout:10000})
 await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('champ(s) rempli(s)'),{},{timeout:90000})
 assert.equal(await name.inputValue(),'EXEMPLE')
 assert.equal(await page.getByRole('textbox',{name:/Prénom en français/}).inputValue(),'AMINE')
 assert.equal(await page.getByRole('textbox',{name:/Nom en arabe/}).inputValue(),'مثال')
 assert.equal(await page.getByRole('textbox',{name:/Prénom en arabe/}).inputValue(),'أمين')
 assert.equal(await page.getByRole('textbox',{name:/Numéro de CIN/}).inputValue(),'AB123456')
 assert.match(await page.getByRole('textbox',{name:/Adresse du verso/}).inputValue(),/12 RUE TEST.*FES/)
 assert.equal(await page.evaluate(()=>window.testCameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),true)
 await name.fill('CORRECTION')
 await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}})
 await page.getByRole('button',{name:'Scanner la CIN',exact:true}).click()
 const path={mimeType:'image/png'}
 await scanner.getByLabel('Choisir le recto').setInputFiles({...path,name:'recto-test.png',buffer:Buffer.from(result.frontPhoto.split(',')[1],'base64')})
 await accept.click()
 await scanner.getByLabel('Choisir le verso').setInputFiles({...path,name:'verso-test.png',buffer:Buffer.from(result.backPhoto.split(',')[1],'base64')})
 await accept.click()
 await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.includes('champ(s) rempli(s)'),{},{timeout:90000})
 assert.equal(await name.inputValue(),'CORRECTION')
 console.log('PASS: modal mobile, captures automatiques recto et verso, reprise, double validation avant saisie, six champs, retouche manuelle, galerie et arrêt caméra')
} finally {await browser?.close();server.kill();unlinkSync(fixture)}
