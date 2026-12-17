const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-pv-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('pv')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 await page.locator('.export-btn').click(); await page.waitForSelector('.export-preview'); await page.waitForTimeout(500)
 console.log(await page.evaluate(()=>[...document.querySelectorAll('.pose-stage')].map(s=>{
   const r=s.getBoundingClientRect(), m=s.querySelector('.pose-model').getBoundingClientRect()
   return {stage:[r.width,r.height], model:[m.width,m.height], stageCss:[getComputedStyle(s).width,getComputedStyle(s).height]}
 })))
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
