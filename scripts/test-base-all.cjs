/**
 * 空白皮肤第一次铺底色：询问只铺当前部位 / 全身都铺
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function launch() {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-baseall-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')
  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('铺底色')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(300)
  const skin = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8')).skins[0]
  return { app, page, data, skin }
}

async function stats(page, id) {
  return page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    const uv = {
      head: [[8,8,8,8],[24,8,8,8],[16,8,8,8],[0,8,8,8],[8,0,8,8],[16,0,8,8]],
      body: [[20,20,8,12],[32,20,8,12],[28,20,4,12],[16,20,4,12],[20,16,8,4],[28,16,8,4]],
    }
    const count = (faces) => {
      let n = 0
      for (const [u, v, w, h] of faces) for (let y = v; y < v + h; y++) for (let x = u; x < u + w; x++) {
        const i = (y * 64 + x) * 4
        if (d[i + 3] === 255 && d[i] === 214 && d[i + 1] === 76 && d[i + 2] === 134) n++
      }
      return n
    }
    const outer = (40 * 64 + 4) * 4
    return { head: count(uv.head), body: count(uv.body), outerAlpha: d[outer + 3] }
  }, id)
}

;(async () => {
  // A. 只铺当前部位
  let { app, page, skin } = await launch()
  await page.getByRole('button', { name: '铺满这个部位的底色' }).click()
  await page.waitForSelector('.dialog')
  assert.match(await page.locator('.dialog').innerText(), /要给全身都铺上底色吗/)
  await page.getByRole('button', { name: '只铺当前部位' }).click()
  await sleep(700)
  let s = await stats(page, skin.id)
  assert.strictEqual(s.head, 384, '头 6 个面应铺满')
  assert.strictEqual(s.body, 0, '躯干不应被铺')
  assert.strictEqual(s.outerAlpha, 0, '外层应透明')
  console.log('✓ 空白皮肤铺底色：可只铺当前部位')
  await app.close()

  // B. 全身都铺
  ;({ app, page, skin } = await launch())
  await page.getByRole('button', { name: '铺满这个部位的底色' }).click()
  await page.waitForSelector('.dialog')
  await page.getByRole('button', { name: '全身都铺' }).click()
  await sleep(800)
  s = await stats(page, skin.id)
  assert.strictEqual(s.head, 384, '头应铺满')
  assert.strictEqual(s.body, 352, '躯干 6 个面应铺满')
  assert.strictEqual(s.outerAlpha, 0, '外层应透明')
  console.log('✓ 空白皮肤铺底色：可全身都铺，外层仍透明')
  await app.close()
  console.log('\n全部通过')
  process.exit(0)
})().catch((e) => { console.error('失败:', e); process.exit(1) })
