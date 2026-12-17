const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-side-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('side')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 await page.getByRole('button',{name:'转动',exact:true}).click()
 const st=page.locator('.part-stage'); const b=await st.boundingBox(); const cx=b.x+b.width/2, cy=b.y+b.height/2
 // 横向拖 240 => y +120
 await page.mouse.move(cx,cy); await page.mouse.down(); await page.mouse.move(cx+240,cy,{steps:12}); await page.mouse.up(); await page.waitForTimeout(400)
 const info=await page.evaluate(({x,y})=>{
   const f=document.elementFromPoint(x,y)?.closest('.face'); const r=f?.getBoundingClientRect()
   const m=document.querySelector('.part-model'); const tr=m?getComputedStyle(m).transform:''
   return {part:f?.dataset.part,face:f?.dataset.face,cls:f?.className,rect:r?{w:r.width,h:r.height}:null,transform:tr}
 },{x:cx,y:cy})
 console.log(info)
 await page.screenshot({path:'/tmp/head-side.png'})
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
