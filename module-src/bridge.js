/* skinDrop 作为 worlDrop 模块时的宿主桥：数据存在这个模块自己的 localStorage 里 */
(function () {
  if (window.sd) return
  // 作为模块时去掉 skinDrop 自己的首页顶栏，把高度让给内容；编辑器里的返回栏保留
  try {
    const style = document.createElement('style')
    style.textContent = 'header.bar:has(.brand){display:none!important}'
    document.head.appendChild(style)
  } catch {}
  function applyLang(value) {
    const lang = value === 'en' ? 'en' : 'zh'
    window.__WD_LANG__ = lang
    document.documentElement.lang = lang
    try { window.dispatchEvent(new CustomEvent('wd:lang', { detail: lang })) } catch {}
  }
  const initialLang = new URLSearchParams(location.search).get('lang')
  applyLang(initialLang === 'en' ? 'en' : 'zh')
  window.addEventListener('message', (e) => {
    const d = e.data || {}
    if (d.type === 'worlDrop:init' || d.type === 'worlDrop:lang') applyLang(d.lang)
  })

  const KEY = 'skindrop.module.v1'
  const DEFAULT_BASE = '#d64c86'

  function read() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}')
      return { skins: Array.isArray(s.skins) ? s.skins : [], settings: s.settings || {} }
    } catch {
      return { skins: [], settings: {} }
    }
  }
  function write(v) {
    localStorage.setItem(KEY, JSON.stringify(v))
  }
  function hueOf(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
    if (!m) return 0
    const n = parseInt(m[1], 16)
    const r = ((n >> 16) & 255) / 255
    const g = ((n >> 8) & 255) / 255
    const b = (n & 255) / 255
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    const d = max - min
    if (!d) return 0
    let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return Math.round((h / 6) * 360)
  }
  function uuid() {
    return (crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  }
  function pickFile() {
    return new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'image/png'
      input.onchange = () => {
        const f = input.files && input.files[0]
        if (!f) return resolve({ canceled: true })
        const fr = new FileReader()
        fr.onload = () => resolve({ path: f.name, dataUrl: String(fr.result || '') })
        fr.onerror = () => resolve({ canceled: true })
        fr.readAsDataURL(f)
      }
      input.click()
    })
  }

  const api = {
    skins: {
      async list() {
        return read().skins
      },
      async create({ name, model }) {
        const store = read()
        const norm = (v) => String(v || '').trim().toLowerCase()
        const taken = new Set(store.skins.map((s) => norm(s.name)))
        let finalName = String(name || '').trim()
        if (!finalName) {
          finalName = '未命名皮肤'
          for (let i = 2; taken.has(norm(finalName)); i++) finalName = `未命名皮肤 ${i}`
        } else if (taken.has(norm(finalName))) {
          throw new Error('这个名字已经被别的皮肤用了')
        }
        const skin = {
          id: uuid(),
          name: finalName,
          model: model === 'slim' ? 'slim' : 'classic',
          createdAt: new Date().toISOString(),
          baseColor: DEFAULT_BASE,
          hue: Math.round((store.skins.length * 137.5) % 360),
        }
        store.skins.unshift(skin)
        write(store)
        return skin
      },
      async rename({ id, name }) {
        const store = read()
        const clean = String(name || '').trim()
        if (!clean) throw new Error('名字不能为空')
        if (store.skins.some((s) => s.id !== id && s.name.toLowerCase() === clean.toLowerCase())) {
          throw new Error('这个名字已经被别的皮肤用了')
        }
        const skin = store.skins.find((s) => s.id === id)
        if (!skin) throw new Error('找不到这张皮肤')
        skin.name = clean
        write(store)
        return skin
      },
      async update({ id, patch }) {
        const store = read()
        const skin = store.skins.find((s) => s.id === id)
        if (!skin) throw new Error('找不到这张皮肤')
        Object.assign(skin, patch || {})
        if (patch && patch.baseColor) skin.hue = hueOf(patch.baseColor)
        write(store)
        return skin
      },
      async remove(id) {
        const store = read()
        store.skins = store.skins.filter((s) => s.id !== id)
        write(store)
        return true
      },
      async texture(id) {
        const skin = read().skins.find((s) => s.id === id)
        return skin && skin.texture ? skin.texture : null
      },
      async saveTexture({ id, dataUrl }) {
        if (!/^data:image\/png;base64,/.test(String(dataUrl || ''))) throw new Error('贴图格式不对')
        const store = read()
        const skin = store.skins.find((s) => s.id === id)
        if (!skin) throw new Error('找不到这张皮肤')
        skin.texture = String(dataUrl)
        write(store)
        return true
      },
      async exportPng({ dataUrl, defaultName }) {
        const a = document.createElement('a')
        a.href = String(dataUrl || '')
        a.download = String(defaultName || 'skin.png')
        document.body.appendChild(a)
        a.click()
        a.remove()
        return { path: a.download }
      },
      async importPng() {
        return pickFile()
      },
      async importToWorld({ dataUrl, fileName }) {
        window.parent.postMessage({ type: 'worlDrop:importSkin', dataUrl, fileName }, '*')
        return { ok: true }
      },
    },
    settings: {
      async get() {
        const s = read().settings
        return { theme: s.theme === 'dark' ? 'dark' : 'light' }
      },
      async set(patch) {
        const store = read()
        store.settings = { ...store.settings, ...(patch || {}) }
        write(store)
        return { theme: store.settings.theme === 'dark' ? 'dark' : 'light' }
      },
    },
  }

  window.sd = api
  window.__WD_MODULE__ = true
  try { window.parent.postMessage({ type: 'worlDrop:moduleReady' }, '*') } catch {}
})()
