const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-hl-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('hl')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 // rotate part y ~90 via orbit drag right
 await page.getByRole('button',{name:'转动',exact:true}).click()
 const st=page.locator('.part-stage'); const b=await st.boundingBox(); const cx=b.x+b.width/2,cy=b.y+b.height/2
 await page.mouse.move(cx,cy); await page.mouse.down(); await page.mouse.move(cx+180,cy,{steps:10}); await page.mouse.up()
 await page.getByRole('button',{name:'画图',exact:true}).click()
 await page.waitForTimeout(300)
 // click visible left face center
 const lf=page.locator('.part-stage .face[data-part="head"][data-face="left"]')
 const lb=await lf.boundingBox()
 console.log('leftBox',lb)
 await page.mouse.click(lb.x+lb.width/2,lb.y+lb.height/2)
 await page.waitForTimeout(400)
 console.log(await page.evaluate(()=>{
  const f=document.querySelector('.part-stage .face[data-part="head"][data-face="left"]'); const r=f.getBoundingClientRect(); const m=document.querySelector('.part-model')
  return {sel:document.querySelector('.part-selected')?.innerText,ow:f.offsetWidth,oh:f.offsetHeight,w:r.width,h:r.height,tr:getComputedStyle(m).transform}
 }))
 await page.screenshot({path:'/tmp/head-left.png'})
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
