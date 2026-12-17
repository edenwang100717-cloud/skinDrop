/**
 * 修旧版「重新铺底色」把外层灌满的事故
 * 造一张整张 64×64 都是底色的贴图，重开编辑器后外层应被清成透明
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-outer-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')

  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('外层修复测试')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(300)

  const store = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  const skin = store.skins[0]

  // 模拟旧版事故：整张 64×64 都灌成底色
  await page.evaluate(async ({ id }) => {
    const cv = document.createElement('canvas')
    cv.width = 64
    cv.height = 64
    const ctx = cv.getContext('2d')
    ctx.fillStyle = '#1663df'
    ctx.fillRect(0, 0, 64, 64)
    const dataUrl = cv.toDataURL('image/png')
    await window.sd.skins.saveTexture({ id, dataUrl })
    await window.sd.skins.update({ id, patch: { baseColor: '#1663df' } })
  }, { id: skin.id })

  // 重开编辑器，触发自动修复
  await page.getByRole('button', { name: '← 返回' }).click()
  await page.waitForSelector('.skin-tile.new')
  const card = page.locator('.skin-tile').filter({ hasText: '外层修复测试' })
  await card.hover()
  await sleep(200)
  await card.click({ force: true })
  await page.waitForSelector('.part-stage')
  await sleep(700)

  const px = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas')
    cv.width = 64
    cv.height = 64
    const ctx = cv.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    const get = (x, y) => { const i = (y * 64 + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]] }
    return { base: get(12, 12), outerHead: get(40, 4), outerEnd: get(63, 63) }
  }, skin.id)

  assert.deepStrictEqual(px.base, [22, 99, 223, 255], '里层面要保留底色')
  assert.strictEqual(px.outerHead[3], 0, '外层帽子区域应清成透明')
  assert.strictEqual(px.outerEnd[3], 0, '最外层区域应清成透明')
  assert.match(await page.locator('.inspector').innerText(), /已清掉外层被灌满的底色/)
  console.log('✓ 旧版外层灌底色已自动清成透明，里层保留')

  await app.close()
  console.log('通过')
  process.exit(0)
})().catch((e) => { console.error('失败:', e); process.exit(1) })
