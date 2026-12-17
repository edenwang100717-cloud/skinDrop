/**
 * 主页皮肤卡片悬停：弹出真实正面图
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const SHOTS = path.join(ROOT, '..', 'shots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-hover-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')

  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('悬停测试')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(300)

  // 在头正面画一笔，确认弹窗里用的是真实贴图而不是占位色
  const face = page.locator('.part-stage .face[data-part="head"][data-face="front"]')
  const b = await face.boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 + 50, b.y + b.height / 2, { steps: 6 })
  await page.mouse.up()
  await sleep(400)
  await page.getByRole('button', { name: '← 返回' }).click()
  await page.waitForSelector('.skin-tile:not(.new)')

  const card = page.locator('.skin-tile:not(.new)').first()
  await card.hover()
  await page.waitForSelector('.skin-hover')
  await sleep(500)
  assert.strictEqual(await page.locator('.skin-hover .front-sprite').count(), 6, '正面图应有 6 个部位')
  const bg = await page.locator('.skin-hover .front-sprite').first().evaluate((el) => getComputedStyle(el).backgroundImage)
  assert.match(bg, /data:image\/png/, '正面图应使用真实皮肤贴图')
  await page.screenshot({ path: path.join(SHOTS, 'skindrop-card-hover.png') })
  console.log('✓ 悬停卡片弹出真实正面图（6 个部位，贴图生效）')

  await page.mouse.move(10, 10)
  await sleep(300)
  assert.strictEqual(await page.locator('.skin-hover').count(), 0, '移开后应消失')
  console.log('✓ 移开鼠标后预览消失')

  await app.close()
  console.log('\n全部通过')
  process.exit(0)
})().catch((e) => { console.error('失败:', e); process.exit(1) })
