/**
 * 底色层：铺过底色 → 画笔画 → 关闭重开 → 橡皮擦出底色
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function pixel(page, id, x, y) {
  return page.evaluate(async ({ id, x, y }) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(x, y, 1, 1).data
    return [d[0], d[1], d[2], d[3]]
  }, { id, x, y })
}

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-mask-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')
  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('Base Mask')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(300)
  const skinId = fs.readFileSync(path.join(data, 'skins.json'), 'utf8')
  const id = JSON.parse(skinId).skins[0].id

  // 铺当前部位底色
  await page.locator('.repaint-btn').click()
  await page.locator('.dialog').waitFor()
  await page.getByRole('button', { name: '只铺当前部位' }).click()
  await sleep(500)
  assert.deepStrictEqual(await pixel(page, id, 12, 12), [214, 76, 134, 255], '铺底色后应可见底色')

  // 在底色上盖一笔红
  await page.keyboard.press('g')
  await page.locator('.pen-row:not(.base-row) input[type=color]').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, '#ff0000')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  const face = page.locator('.part-stage .face[data-part="head"][data-face="front"]')
  const b = await face.boundingBox()
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  await sleep(400)
  assert.deepStrictEqual(await pixel(page, id, 12, 12), [255, 0, 0, 255], '红笔应盖住底色')

  // 关闭编辑器，再打开
  await page.getByRole('button', { name: '← 返回' }).click()
  await page.waitForSelector('.skin-tile.new')
  await page.locator('.skin-tile:not(.new)').first().click({ force: true })
  await page.waitForSelector('.part-stage')
  await sleep(500)

  // 重开后橡皮仍应露出底色
  await page.locator('.tool-rail button').filter({ hasText: '橡皮' }).click()
  const b2 = await page.locator('.part-stage .face[data-part="head"][data-face="front"]').boundingBox()
  await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2)
  await sleep(400)
  const head = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(8, 8, 8, 8).data
    let base = 0
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] === 214 && d[i + 1] === 76 && d[i + 2] === 134 && d[i + 3] === 255) base++
    }
    return base
  }, id)
  assert.ok(head > 0, '重开后擦笔划应仍露出底色')
  assert.match(await page.locator('.lead').last().innerText(), /已露出底色/)
  const saved = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8')).skins[0]
  assert.ok(saved.baseMask, 'baseMask 应持久化')
  console.log('✓ 底色层跨保存/重开保持，擦笔划露出底色')
  await app.close()
  console.log('全部通过')
})().catch((e) => { console.error('失败:', e); process.exit(1) })
