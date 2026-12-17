const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-shape-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('shape')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 const info=async()=>page.evaluate(()=>{
  const m=document.querySelector('.part-model'); const cs=getComputedStyle(m)
  const faces=[...document.querySelectorAll('.part-stage .face')].map(f=>({face:f.dataset.face,ow:f.offsetWidth,oh:f.offsetHeight,w:f.getBoundingClientRect().width,h:f.getBoundingClientRect().height,style:f.getAttribute('style')?.slice(0,160)}))
  return {mw:cs.width,mh:cs.height,tr:cs.transform,faces}
 })
 console.log('default',JSON.stringify(await info(),null,1))
 await page.getByRole('button',{name:'转动',exact:true}).click()
 const b=await page.locator('.part-stage').boundingBox(); const cx=b.x+b.width/2,cy=b.y+b.height/2
 await page.mouse.move(cx,cy); await page.mouse.down(); await page.mouse.move(cx+240,cy,{steps:10}); await page.mouse.up(); await page.waitForTimeout(400)
 console.log('rotated',JSON.stringify(await info(),null,1))
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
