const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-ps2-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('ps2')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 console.log(await page.evaluate(()=>{
  const m=document.querySelector('.part-model'); const cs=getComputedStyle(m)
  const faces=[...document.querySelectorAll('.part-stage .face')].map(f=>{
    const b=f.getBoundingClientRect()
    return {face:f.dataset.face,ow:f.offsetWidth,oh:f.offsetHeight,w:+b.width.toFixed(1),h:+b.height.toFixed(1),x:+b.x.toFixed(0),y:+b.y.toFixed(0)}
  })
  return {mw:cs.width,mh:cs.height,tr:cs.transform,faces}
 }))
 await page.screenshot({path:'/tmp/ps2.png'})
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
