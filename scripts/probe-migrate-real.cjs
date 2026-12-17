/**
 * 用真实皮肤数据的副本验证 baseColor 迁移
 * 只复制 skins.json + textures 到 /tmp，原目录不动
 */
const { _electron: electron } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')

const ROOT = path.join(__dirname, '..')
const REAL = path.join(os.homedir(), 'Library/Application Support/skindrop')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')

;(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-realcopy-'))
  fs.copyFileSync(path.join(REAL, 'skins.json'), path.join(data, 'skins.json'))
  fs.mkdirSync(path.join(data, 'textures'))
  for (const f of fs.readdirSync(path.join(REAL, 'textures'))) {
    if (f.endsWith('.png')) fs.copyFileSync(path.join(REAL, 'textures', f), path.join(data, 'textures', f))
  }
  const before = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  const hashes = Object.fromEntries(before.skins.map((s) => [s.id, sha(path.join(data, 'textures', `${s.id}.png`))]))

  const env = { ...process.env, SKINDROP_USER_DATA: data }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [ROOT], env })
  const page = await app.firstWindow()
  await page.waitForSelector('.skin-tile.new')

  const cards = page.locator('.skin-tile:not(.new)')
  for (let i = 0; i < before.skins.length; i++) {
    const s = before.skins[i]
    const card = cards.nth(i)
    if ((await card.locator('.meta strong').innerText()) !== s.name) throw new Error(`卡片顺序对不上: ${s.name}`)
    await card.hover()
    await sleep(200)
    await card.click({ force: true })
    await page.waitForSelector('.base-row input[type=color]', { timeout: 10000 })
    await sleep(400)
    const base = await page.locator('.base-row input[type=color]').inputValue()
    const after = sha(path.join(data, 'textures', `${s.id}.png`))
    console.log(`${s.name}: baseColor=${base} textureUnchanged=${after === hashes[s.id]}`)
    if (after !== hashes[s.id]) throw new Error(`贴图被改动了: ${s.name}`)
    await page.getByRole('button', { name: '← 返回' }).click()
    await page.waitForSelector('.skin-tile.new')
  }

  await app.close()
  const final = JSON.parse(fs.readFileSync(path.join(data, 'skins.json'), 'utf8'))
  console.log('迁移后:', final.skins.map((s) => `${s.name}=${s.baseColor}`).join(' / '))
  console.log('数据副本:', data)
  process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
