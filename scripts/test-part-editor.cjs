/**
 * 部位编辑器：3D 直接落笔、隐藏面斜线、全身定位、完成/跳过、镜像复制、铺满部位底色
 */
const { _electron: electron } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const SHOTS = path.join(ROOT, '..', 'shots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function readPixels(page, id, coords) {
  return page.evaluate(async ({ id, coords }) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas')
    cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    return coords.map(([x, y]) => { const i = (y * 64 + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]] })
  }, { id, coords })
}

async function facePoint(page, part, face) {
  const loc = page.locator(`.part-stage .face[data-part="${part}"][data-face="${face}"]`)
  const b = await loc.boundingBox()
  for (let iy = 1; iy <= 8; iy++) {
    for (let ix = 1; ix <= 8; ix++) {
      const x = b.x + (b.width * ix) / 9
      const y = b.y + (b.height * iy) / 9
      const hit = await page.evaluate(({ x, y }) => {
        const f = document.elementFromPoint(x, y)?.closest('.face')
        return f ? { part: f.dataset.part, face: f.dataset.face } : null
      }, { x, y })
      if (hit?.part === part && hit.face === face) return { x, y }
    }
  }
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function clickFace(page, part, face) {
  const p = await facePoint(page, part, face)
  // 画笔是拖动落笔，单击只选面
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(p.x + 50, p.y, { steps: 6 })
  await page.mouse.up()
  await sleep(400)
}

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-parteditor-'))
  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('.skin-tile.new')

  await page.locator('.skin-tile.new').click()
  await page.locator('.dialog input').fill('部位编辑测试')
  await page.locator('.dialog .primary').click()
  await page.waitForSelector('.part-stage')
  await sleep(400)

  const store = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  const skin = store.skins[0]
  assert.strictEqual(await page.locator('.canvas-tabs').count(), 0, '不应再有画布标签')
  assert.strictEqual(await page.locator('.part-tabs button').count(), 6, '部位标签只放 6 个部位')
  assert.strictEqual(await page.locator('.finish-part-bottom').count(), 1, '完成按钮移到底部')
  assert.match(await page.locator('.part-selected').innerText(), /头 · 正面/)
  assert.strictEqual(await page.locator('.part-stage .face.mark-active').count(), 1)
  assert.strictEqual(await page.locator('.scene .face.mark-active').count(), 1)
  assert.strictEqual(await page.locator('.tool-rail .rail-action').count(), 2, '撤销/重做在工具列')
  console.log('✓ 新建后直接进部位编辑器，左侧全身高亮当前面')

  // 3D 直接落笔：点正面中心，磁盘 (12,12) 应变成画笔色
  await clickFace(page, 'head', 'front')
  const headPixel = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
      const i = (y * 64 + x) * 4
      if (d[i + 3] && d[i] === 43 && d[i + 1] === 47 && d[i + 2] === 54) return [x, y]
    }
    return null
  }, skin.id)
  assert.ok(headPixel, '点头正面应在头正面留下一个像素')
  console.log(`✓ 部位模型上直接落笔：头正面 ${headPixel} 已上色`)

  // 按住拖动应连续画出一条线，而不是只点一个像素
  const hf = page.locator('.part-stage .face[data-part="head"][data-face="front"]')
  const hb = await hf.boundingBox()
  await page.mouse.move(hb.x + hb.width * 0.2, hb.y + hb.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(hb.x + hb.width * 0.8, hb.y + hb.height * 0.5, { steps: 12 })
  await page.mouse.up()
  await sleep(400)
  const paintedCount = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    let n = 0
    for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
      const i = (y * 64 + x) * 4
      if (d[i + 3] && d[i] === 43 && d[i + 1] === 47 && d[i + 2] === 54) n++
    }
    return n
  }, skin.id)
  assert.ok(paintedCount >= 4, `拖动应连续画出多个像素，实际 ${paintedCount}`)
  console.log(`✓ 按住拖动连续落笔（头正面 ${paintedCount} 个像素）`)

  // 单击只选面，不落笔：点一下已选中的正面，不能多出黑点
  const hfB = await page.locator('.part-stage .face[data-part="head"][data-face="front"]').boundingBox()
  await page.mouse.click(hfB.x + hfB.width / 2, hfB.y + hfB.height / 2)
  await sleep(350)
  const afterClick = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    let n = 0
    for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
      const i = (y * 64 + x) * 4
      if (d[i + 3] && d[i] === 43 && d[i + 1] === 47 && d[i + 2] === 54) n++
    }
    return n
  }, skin.id)
  assert.strictEqual(afterClick, paintedCount, '单击只选面，不应多出黑点')
  console.log('✓ 单击只选面不落笔，没有多余黑点')

  // 全身背面有斜线；部位模型里“全身视角被挡住的面”也有斜线
  const back = page.locator('.scene .face[data-part="body"][data-face="back"]')
  assert.strictEqual(await back.evaluate((el) => el.classList.contains('back-hatch')), true, '全身背面应有 back-hatch')
  const hatch = await back.evaluate((el) => getComputedStyle(el, '::after').backgroundImage)
  assert.match(hatch, /repeating-linear-gradient/, '全身背面应有斜线阴影')
  const partHidden = page.locator('.part-stage .face.hidden-face[data-part="head"][data-face="bottom"]')
  assert.strictEqual(await partHidden.count(), 1, '头底面在部位模型上应有 hidden-face')
  const partHatch = await partHidden.evaluate((el) => getComputedStyle(el, '::after').backgroundImage)
  assert.match(partHatch, /repeating-linear-gradient/, '部位模型上的隐藏面应有斜线')
  assert.strictEqual(await page.locator('.part-stage .face.back-hatch').count(), 0, '全身背面的 back-hatch 不应出现在部位模型')
  console.log('✓ 全身背面 + 部位隐藏面都有斜线，两套标记分开')

  // 转到全身背面截一张图
  const scene = page.locator('.scene')
  const scb = await scene.boundingBox()
  await page.mouse.move(scb.x + 30, scb.y + scb.height / 2)
  await page.mouse.down()
  await page.mouse.move(scb.x + 390, scb.y + scb.height / 2, { steps: 12 })
  await page.mouse.up()
  await sleep(500)
  const topBack = await page.evaluate(({ x, y }) => {
    const f = document.elementFromPoint(x, y)?.closest('.face')
    return { face: f?.dataset.face, hatch: f?.classList.contains('back-hatch') }
  }, { x: scb.x + scb.width / 2, y: scb.y + scb.height / 2 })
  assert.strictEqual(topBack.face, 'back', '全身转到背面后应看到 back 面')
  assert.strictEqual(topBack.hatch, true)
  await page.screenshot({ path: path.join(SHOTS, 'skindrop-full-back.png') })
  console.log('✓ 全身背面可见斜线')

  // 「转动」能改变部位模型角度，且部位模型上不出现斜线
  await page.getByRole('button', { name: '转动', exact: true }).click()
  const stage = page.locator('.part-stage')
  const sb = await stage.boundingBox()
  const beforeRot = await page.locator('.part-model').evaluate((el) => getComputedStyle(el).transform)
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2)
  await page.mouse.down()
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2 - 160, { steps: 8 })
  await page.mouse.up()
  await sleep(400)
  const afterRot = await page.locator('.part-model').evaluate((el) => getComputedStyle(el).transform)
  assert.notStrictEqual(afterRot, beforeRot, '转动模式应改变模型角度')
  assert.ok(await page.locator('.part-stage .face.hidden-face').count() > 0, '部位模型上被挡住的面应有斜线')
  assert.strictEqual(await page.locator('.part-stage .face.back-hatch').count(), 0, '全身背面的 back-hatch 不应出现在部位模型')
  await page.screenshot({ path: path.join(SHOTS, 'skindrop-part-rotated.png') })
  await page.getByRole('button', { name: '画图', exact: true }).click()
  console.log('✓ 部位模型可转动，隐藏面保留斜线')

  // 切到躯干：全身高亮跟随，部位模型换成躯干
  await page.getByRole('button', { name: '躯干', exact: true }).click()
  await sleep(300)
  assert.match(await page.locator('.part-selected').innerText(), /躯干 · 正面/)
  assert.strictEqual(await page.locator('.part-stage .face[data-part="body"]').count(), 6)
  assert.strictEqual(await page.locator('.scene .face.mark-active[data-part="body"][data-face="front"]').count(), 1)
  console.log('✓ 切部位：右侧模型和左侧全身高亮同步')

  // 没画过的部位点完成 → 弹「还没画过」→ 跳过 → 下一部位（左臂）
  await page.getByRole('button', { name: '完成这个部位' }).click()
  await page.waitForSelector('.dialog')
  assert.match(await page.locator('.dialog').innerText(), /躯干.*还没有任何内容/)
  await page.getByRole('button', { name: '跳过这个部位' }).click()
  await sleep(300)
  assert.match(await page.locator('.part-selected').innerText(), /左臂 · 正面/)
  console.log('✓ 未编辑部位完成时提示，可跳过到下一部位')

  // 左臂偏离中心画一个点（用于验证真的水平镜像），完成后提示复制到右臂
  const armPoint = await facePoint(page, 'armL', 'front')
  await page.mouse.move(armPoint.x, armPoint.y)
  await page.mouse.down()
  await page.mouse.move(armPoint.x + 40, armPoint.y, { steps: 6 })
  await page.mouse.up()
  await sleep(400)
  const srcLocal = await page.evaluate(async (id) => {
    const url = await window.sd.skins.texture(id)
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, 64, 64).data
    for (let y = 0; y < 12; y++) for (let x = 0; x < 4; x++) {
      const i = ((52 + y) * 64 + 36 + x) * 4
      if (d[i + 3] && d[i] === 43 && d[i + 1] === 47 && d[i + 2] === 54) return [x, y]
    }
    return null
  }, skin.id)
  assert.ok(srcLocal, '左臂正面应落下一个像素')
  await page.getByRole('button', { name: '完成这个部位' }).click()
  await page.waitForSelector('.dialog')
  assert.match(await page.locator('.dialog').innerText(), /镜像复制到右臂/)
  await page.getByRole('button', { name: '镜像复制' }).click()
  await sleep(600)
  assert.match(await page.locator('.part-selected').innerText(), /右臂 · 正面/)
  const expectX = 44 + (4 - 1 - srcLocal[0])
  const expectY = 20 + srcLocal[1]
  const [armDst] = await readPixels(page, skin.id, [[expectX, expectY]])
  assert.deepStrictEqual(armDst, [43, 47, 54, 255], `右臂 (${expectX},${expectY}) 应被水平镜像复制`)
  console.log(`✓ 左臂 (${srcLocal}) 完成时镜像复制到右臂 (${expectX},${expectY})`)

  // 铺满当前部位底色：只填左腿的里层面，外层保持透明
  await page.getByRole('button', { name: '左腿', exact: true }).click()
  await sleep(300)
  await page.getByRole('button', { name: '铺满这个部位的底色' }).click()
  await sleep(600)
  const [legPx, outerPx] = await readPixels(page, skin.id, [[21, 53], [40, 4]])
  assert.ok(legPx[3] === 255 && legPx[0] === 214 && legPx[1] === 76 && legPx[2] === 134, '左腿应铺上底色')
  assert.strictEqual(outerPx[3], 0, '外层必须保持透明')
  console.log('✓ 铺满部位底色：只填左腿里层，外层透明')

  // 点左侧全身上的面 → 切成对应部位/面
  await page.locator('.scene .face[data-part="head"][data-face="front"]').click({ force: true })
  await sleep(400)
  assert.match(await page.locator('.part-selected').innerText(), /头 · 正面/)
  console.log('✓ 点全身模型的面能定位到对应部位/面')

  assert.deepStrictEqual(errors, [])
  await app.close()
  console.log('\n全部通过')
  process.exit(0)
})().catch((e) => { console.error('失败:', e); process.exit(1) })
