/**
 * skinDrop — 皮肤编辑器
 * 现在只有骨架：窗口、设置、皮肤清单的读写。
 * 画布和导出后面再加。
 */
const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const crypto = require('node:crypto')

// 底色是皮肤的一等属性：新建时就定下来，橡皮和「重新铺底色」都只认它
const DEFAULT_BASE_COLOR = '#d64c86'
const HEX_COLOR = /^#[0-9a-f]{6}$/i

// 测试用：把数据目录指到临时位置，绝不碰用户真实的皮肤
if (process.env.SKINDROP_USER_DATA) {
  app.setPath('userData', process.env.SKINDROP_USER_DATA)
}

let win = null

function dataDir() {
  return app.getPath('userData')
}
function file(name) {
  return path.join(dataDir(), name)
}

async function readJson(name, fallback) {
  try { return JSON.parse(await fs.readFile(file(name), 'utf8')) } catch { return fallback }
}
async function writeJson(name, value) {
  await fs.mkdir(dataDir(), { recursive: true })
  const target = file(name)
  // 先写临时文件再改名，避免进程中途退出留下半截 json
  const tmp = `${target}.${process.pid}.tmp`
  await fs.writeFile(tmp, JSON.stringify(value, null, 2))
  await fs.rename(tmp, target)
}

async function readSkins() {
  const s = await readJson('skins.json', { skins: [] })
  return Array.isArray(s.skins) ? s : { skins: [] }
}
async function writeSkins(store) {
  await writeJson('skins.json', store)
}

async function readSettings() {
  return readJson('settings.json', {})
}
async function writeSettings(next) {
  await writeJson('settings.json', next)
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hiddenInset',
    // 和 worlDrop 用同一个红绿灯位置，两个应用的标题栏才对得齐
    trafficLightPosition: { x: 18, y: 22 },
    backgroundColor: '#fbf7f9',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: false,
    },
  })
  win.once('ready-to-show', () => win.show())
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  win.on('closed', () => { win = null })
}

ipcMain.handle('sd:skins:list', async () => {
  const store = await readSkins()
  return store.skins
})

ipcMain.handle('sd:skins:create', async (_e, { name, model }) => {
  const store = await readSkins()
  const norm = (v) => String(v || '').trim().toLowerCase()
  const taken = new Set(store.skins.map((s) => norm(s.name)))

  // 和 worlDrop 一致：留空就自动挑一个没被占用的默认名；自己填了重名才报错
  let finalName = String(name || '').trim()
  if (!finalName) {
    const base = '未命名皮肤'
    finalName = base
    for (let i = 2; taken.has(norm(finalName)); i++) finalName = `${base} ${i}`
  } else if (taken.has(norm(finalName))) {
    throw new Error('这个名字已经被别的皮肤用了')
  }

  const skin = {
    id: crypto.randomUUID(),
    name: finalName,
    model: model === 'slim' ? 'slim' : 'classic',
    createdAt: new Date().toISOString(),
    // 底色：新皮肤一创建就有确定值，不再等到「重新铺底色」时才猜
    baseColor: DEFAULT_BASE_COLOR,
    // 卡片底色：按黄金角递推，相邻两张皮肤的色相差得够开，不会糊在一起
    hue: Math.round((store.skins.length * 137.5) % 360),
  }
  store.skins.unshift(skin)
  await writeSkins(store)
  return skin
})

ipcMain.handle('sd:skins:rename', async (_e, { id, name }) => {
  const store = await readSkins()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('名字不能为空')
  if (store.skins.some((s) => s.id !== id && s.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error('这个名字已经被别的皮肤用了')
  }
  const skin = store.skins.find((s) => s.id === id)
  if (!skin) throw new Error('找不到这张皮肤')
  skin.name = clean
  await writeSkins(store)
  return skin
})

/** #rrggbb → 色相角度 */
function hueOf(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return null
  let h
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return Math.round(((h * 60) % 360 + 360) % 360)
}

ipcMain.handle('sd:skins:update', async (_e, { id, patch }) => {
  const store = await readSkins()
  const skin = store.skins.find((s) => s.id === id)
  if (!skin) throw new Error('找不到这张皮肤')
  const next = { ...(patch || {}) }
  if ('baseColor' in next) {
    const hex = String(next.baseColor || '').trim()
    if (!HEX_COLOR.test(hex)) throw new Error('底色格式不对')
    next.baseColor = hex.toLowerCase()
  }
  Object.assign(skin, next)
  // 选了主色调就让卡片底色跟着走
  if (next.baseColor) {
    const h = hueOf(next.baseColor)
    if (h !== null) skin.hue = h
  }
  await writeSkins(store)
  return skin
})

// 皮肤贴图：64×64 PNG，存成独立文件，不塞进 json
const texDir = () => path.join(dataDir(), 'textures')

ipcMain.handle('sd:skins:texture', async (_e, id) => {
  try {
    const buf = await fs.readFile(path.join(texDir(), `${id}.png`))
    return `data:image/png;base64,${buf.toString('base64')}`
  } catch {
    return null
  }
})

ipcMain.handle('sd:skins:saveTexture', async (_e, { id, dataUrl }) => {
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ''))
  if (!m) throw new Error('贴图格式不对')
  await fs.mkdir(texDir(), { recursive: true })
  const target = path.join(texDir(), `${id}.png`)
  // 和 json 一样先写临时文件再改名：任何时刻磁盘上的 png 都是完整的
  const tmp = `${target}.${process.pid}.tmp`
  await fs.writeFile(tmp, Buffer.from(m[1], 'base64'))
  await fs.rename(tmp, target)
  return true
})

// 导出：把 64×64 PNG 存到用户选的位置
ipcMain.handle('sd:skins:exportPng', async (_e, { dataUrl, defaultName }) => {
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ''))
  if (!m) throw new Error('贴图格式不对')
  const res = await dialog.showSaveDialog({
    title: '导出皮肤',
    defaultPath: defaultName || 'skin.png',
    filters: [{ name: 'PNG 图片', extensions: ['png'] }],
  })
  if (res.canceled || !res.filePath) return { canceled: true }
  await fs.writeFile(res.filePath, Buffer.from(m[1], 'base64'))
  return { path: res.filePath }
})

// 导入：读一张现成皮肤，尺寸必须是 64×64（或 64×32）
ipcMain.handle('sd:skins:importPng', async () => {
  const res = await dialog.showOpenDialog({
    title: '导入皮肤',
    properties: ['openFile'],
    filters: [{ name: 'PNG 图片', extensions: ['png'] }],
  })
  if (res.canceled || !res.filePaths?.length) return { canceled: true }
  const file = res.filePaths[0]
  const buf = await fs.readFile(file)
  if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50) throw new Error('这不是一张 PNG')
  return { path: file, dataUrl: `data:image/png;base64,${buf.toString('base64')}` }
})

ipcMain.handle('sd:skins:remove', async (_e, id) => {
  const store = await readSkins()
  store.skins = store.skins.filter((s) => s.id !== id)
  await writeSkins(store)
  return true
})

ipcMain.handle('sd:settings:get', async () => {
  const s = await readSettings()
  return { theme: s.theme === 'dark' ? 'dark' : 'light' }
})

ipcMain.handle('sd:settings:set', async (_e, patch) => {
  const s = await readSettings()
  const next = { ...s, ...patch }
  await writeSettings(next)
  return { theme: next.theme === 'dark' ? 'dark' : 'light' }
})

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
