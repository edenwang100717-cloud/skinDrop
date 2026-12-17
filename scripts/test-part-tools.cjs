/**
 * 部位编辑器：画笔/填充/吸管/橡皮/撤销/导出
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')

const ROOT = path.join(__dirname, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')

async function setColor(page, selector, hex) {
  await page.locator(selector).evaluate((el, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, hex)
}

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

async function clickHeadFront(page) {
  const f = page.locator('.part-stage .face[data-part="head"][data-face="front"]')
  const b = await f.boundingBox()
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  await sleep(350)
}

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-parttools-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')
  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('工具测试')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(300)
  const store = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  const skin = store.skins[0]

  // 空白状态：先试橡皮，不能凭空擦出底色
  await page.keyboard.press('e')
  await clickHeadFront(page)
  await sleep(200)
  assert.strictEqual((await pixel(page, skin.id, 12, 12))[3], 0, '空白皮肤用橡皮仍应透明')

  // 填充：整张头正面变成红色
  await page.keyboard.press('g')
  assert.match(await page.locator('.tool-rail button.on').innerText(), /填充/)
  await setColor(page, '.pen-row:not(.base-row) input[type=color]', '#ff0000')
  await clickHeadFront(page)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [255, 0, 0, 255])
  assert.strictEqual(await page.locator('.part-stage .face-grid').count(), 6, '6 个面都应有网格')
  await page.screenshot({ path: path.join(ROOT, '..', 'shots', 'skindrop-part-grid.png') })
  console.log('✓ 填充：头正面整面变红，网格仍然可见')

  // 撤销 / 重做
  await page.keyboard.press('Meta+z')
  await sleep(500)
  assert.strictEqual((await pixel(page, skin.id, 12, 12))[3], 0, '撤销后应恢复透明')
  await page.keyboard.press('Meta+Shift+z')
  await sleep(500)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [255, 0, 0, 255], '重做后应恢复红色')
  console.log('✓ 撤销 / 重做')

  // 吸管：吸红色后笔色变红
  await page.keyboard.press('i')
  assert.match(await page.locator('.tool-rail button.on').innerText(), /吸管/)
  await clickHeadFront(page)
  assert.strictEqual(await page.locator('.pen-row:not(.base-row) input[type=color]').inputValue(), '#ff0000')
  console.log('✓ 吸管取色')

  // 橡皮：红色笔划 → 透明；没铺底色时不能凭空擦出底色
  await page.keyboard.press('e')
  assert.match(await page.locator('.tool-rail button.on').innerText(), /橡皮/)
  await clickHeadFront(page)
  await sleep(300)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [0, 0, 0, 0], '橡皮应擦成透明，不能擦出底色')
  await clickHeadFront(page)
  await sleep(200)
  assert.strictEqual((await pixel(page, skin.id, 12, 12))[3], 0, '空白像素再擦仍是透明')
  console.log('✓ 橡皮擦成透明；空白状态不会擦出底色')

  // 先把刚才的红色填充和擦除撤销回空白，再测试铺底色
  await page.keyboard.press('Meta+z')
  await sleep(300)
  await page.keyboard.press('Meta+z')
  await sleep(300)

  // 铺过底色的地方：擦笔划应露出底色；没铺过的地方：透明
  await page.locator('.repaint-btn').click()
  await page.waitForSelector('.dialog')
  await page.getByRole('button', { name: '只铺当前部位' }).click()
  await sleep(500)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [214, 76, 134, 255], '铺底色后应是底色')
  await page.locator('.tool-rail button').filter({ hasText: '填充' }).click()
  await setColor(page, '.pen-row:not(.base-row) input[type=color]', '#ff0000')
  await clickHeadFront(page)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [255, 0, 0, 255], '底色上应能盖红色笔划')
  await page.locator('.tool-rail button').filter({ hasText: '橡皮' }).click()
  await clickHeadFront(page)
  await sleep(300)
  assert.deepStrictEqual(await pixel(page, skin.id, 12, 12), [214, 76, 134, 255], '擦笔划应露出底色')
  const saved = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8')).skins[0]
  assert.ok(saved.baseMask, '底色层应持久化到 skins.json')

  // 另一个没铺底色的部位：擦笔划应透明
  await page.locator('.part-tabs button').filter({ hasText: '躯干' }).click()
  await sleep(400)
  await page.locator('.tool-rail button').filter({ hasText: '填充' }).click()
  await setColor(page, '.pen-row:not(.base-row) input[type=color]', '#ff0000')
  const bodyFace = page.locator('.part-stage .face[data-part="body"][data-face="front"]')
  const bb = await bodyFace.boundingBox()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await sleep(300)
  await page.locator('.tool-rail button').filter({ hasText: '橡皮' }).click()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await sleep(300)
  const bodyState = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(20, 20, 8, 12).data
    let transparent = 0
    let basePixels = 0
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) transparent++
      if (d[i] === 214 && d[i + 1] === 76 && d[i + 2] === 134 && d[i + 3] === 255) basePixels++
    }
    return { transparent, basePixels }
  }, skin.id)
  assert.ok(bodyState.transparent > 0, '没铺底色的部位擦笔划应出现透明像素')
  assert.strictEqual(bodyState.basePixels, 0, '没铺底色的部位不能擦出底色')
  console.log('✓ 有底色露底色，没底色擦透明')

  // 导出：和磁盘 PNG 逐字节一致
  const exportPath = path.join(data, 'export.png')
  await app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
  }, exportPath)
  await page.getByRole('button', { name: '导出 PNG', exact: true }).click()
  await page.waitForSelector('.export-preview')
  assert.match(await page.locator('.export-preview').innerText(), /站立/)
  assert.match(await page.locator('.export-preview').innerText(), /跑动/)
  assert.strictEqual(await page.locator('.pose-stage').count(), 2, '应有站立和跑动两个预览')
  await sleep(400)
  await page.screenshot({ path: path.join(ROOT, '..', 'shots', 'skindrop-export-preview.png') })
  await page.getByRole('button', { name: '继续导出' }).click()
  await sleep(700)
  assert.ok(fs.existsSync(exportPath), '导出文件应存在')
  const disk = path.join(data, 'textures', `${skin.id}.png`)
  assert.strictEqual(sha(exportPath), sha(disk), '导出 PNG 应和磁盘一致')
  console.log('✓ 导出：先看站立/跑动预览，导出 SHA256 与磁盘一致')

  // 画笔「底色」选项跟随底色
  await page.locator('.pen-presets .base-dot').click()
  await setColor(page, '.base-row input[type=color]', '#3366cc')
  await sleep(200)
  assert.strictEqual(await page.locator('.pen-row:not(.base-row) input[type=color]').inputValue(), '#3366cc')
  console.log('✓ 画笔「底色」选项跟随底色')

  await app.close()
  console.log('\n全部通过')
  process.exit(0)
})().catch((e) => { console.error('失败:', e); process.exit(1) })
