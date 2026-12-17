const { _electron: electron } = require('playwright')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
;(async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'sd-shot-'))
 const env={...process.env,SKINDROP_USER_DATA:data}; delete env.ELECTRON_RUN_AS_NODE
 const app=await electron.launch({args:[path.join(__dirname,'..')],env})
 const page=await app.firstWindow(); await page.waitForSelector('.skin-tile.new')
 await page.locator('.skin-tile.new').click(); await page.locator('.dialog input').fill('部位测试')
 await page.locator('.dialog .primary').click(); await page.waitForSelector('.part-stage')
 await page.waitForTimeout(600)
 await page.screenshot({path:'/Users/eden/Documents/deepseek-harness/default-workspace/worlddrop/shots/skindrop-part-editor.png'})
 await app.close();process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
