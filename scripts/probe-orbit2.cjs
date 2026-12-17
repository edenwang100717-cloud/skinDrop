const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-orb2-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('orb2')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 await page.getByRole('button',{name:'转动',exact:true}).click()
 const b=await page.locator('.part-stage').boundingBox(); const cx=b.x+b.width/2,cy=b.y+b.height/2
 await page.mouse.move(cx,cy); await page.mouse.down(); await page.mouse.move(cx,cy-220,{steps:12}); await page.mouse.up(); await page.waitForTimeout(500)
 console.log(await page.evaluate(({x,y})=>{
  const m=document.querySelector('.part-model'); const f=document.elementFromPoint(x,y)?.closest('.face')
  return {tr:getComputedStyle(m).transform, face:f?.dataset.face, cls:f?.className, btn:document.querySelector('.part-orbit')?.innerText}
 },{x:cx,y:cy}))
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
