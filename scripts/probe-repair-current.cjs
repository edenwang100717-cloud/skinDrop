/**
 * 用当前真实皮肤的副本验证外层修复（不碰原目录）
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const REAL = path.join(os.homedir(), 'Library/Application Support/skindrop')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-repair-real-'))
  fs.copyFileSync(path.join(REAL, 'skins.json'), path.join(data, 'skins.json'))
  fs.mkdirSync(path.join(data, 'textures'))
  for (const f of fs.readdirSync(path.join(REAL, 'textures'))) {
    if (f.endsWith('.png')) fs.copyFileSync(path.join(REAL, 'textures', f), path.join(data, 'textures', f))
  }

  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')

  const store = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  const skin = store.skins[0]
  const card = page.locator('.skin-tile:not(.new)').first()
  await card.hover()
  await sleep(200)
  await card.click({ force: true })
  await page.waitForSelector('.editor .face-canvas')
  await sleep(800)

  const stats = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas')
    cv.width = 64
    cv.height = 64
    const ctx = cv.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    // 里层面 UV
    const uv = [[8,8,8,8],[24,8,8,8],[16,8,8,8],[0,8,8,8],[8,0,8,8],[16,0,8,8],
      [20,20,8,12],[32,20,8,12],[28,20,4,12],[16,20,4,12],[20,16,8,4],[28,16,8,4],
      [36,52,4,12],[40,52,4,12],[44,52,4,12],[32,52,4,12],[36,48,4,4],[40,48,4,4],
      [44,20,4,12],[48,20,4,12],[52,20,4,12],[40,20,4,12],[44,16,4,4],[48,16,4,4],
      [20,52,4,12],[24,52,4,12],[28,52,4,12],[16,52,4,12],[20,48,4,4],[24,48,4,4],
      [4,20,4,12],[8,20,4,12],[12,20,4,12],[0,20,4,12],[4,16,4,4],[8,16,4,4]]
    const inBase = new Set()
    for (const [u,v,w,h] of uv) for (let y=v;y<v+h;y++) for (let x=u;x<u+w;x++) inBase.add(y*64+x)
    let baseOpaque = 0, outerOpaque = 0
    for (let p=0;p<4096;p++) {
      if (d[p*4+3] === 0) continue
      if (inBase.has(p)) baseOpaque++; else outerOpaque++
    }
    return { baseOpaque, outerOpaque }
  }, skin.id)

  console.log('修复后：里层不透明', stats.baseOpaque, '外层不透明', stats.outerOpaque)
  assert.strictEqual(stats.baseOpaque, 1632)
  assert.strictEqual(stats.outerOpaque, 0)
  console.log('✓ 真实皮肤的副本：外层已清成透明，里层 1632 个像素保留')
  console.log('副本目录:', data)
  await app.close()
  process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
