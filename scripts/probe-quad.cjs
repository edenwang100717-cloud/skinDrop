const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-quad-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('quad')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 console.log(await page.evaluate(()=>{
  const f=document.querySelector('.part-stage .face[data-face="left"]')
  const out={hasGetBoxQuads:typeof f.getBoxQuads==='function'}
  if(out.hasGetBoxQuads){out.quads=f.getBoxQuads({box:'border'}).map(q=>({p1:q.p1,p2:q.p2,p3:q.p3,p4:q.p4}))}
  out.style=f.getAttribute('style')
  return out
 }))
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
