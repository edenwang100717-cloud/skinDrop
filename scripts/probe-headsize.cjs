const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-hsize-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('size')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 console.log(await page.evaluate(()=>{
  const sel=(s)=>{const f=document.querySelector(s); if(!f)return null; const b=f.getBoundingClientRect(); return {ow:f.offsetWidth,oh:f.offsetHeight,w:b.width,h:b.height,style:f.getAttribute('style')?.slice(0,120)}}
  return {
   partHeadFront:sel('.part-stage .face[data-part="head"][data-face="front"]'),
   fullHeadFront:sel('.scene .face[data-part="head"][data-face="front"]'),
   fullHeadBack:sel('.scene .face[data-part="head"][data-face="back"]'),
   fullHeadTop:sel('.scene .face[data-part="head"][data-face="top"]'),
  }
 }))
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
