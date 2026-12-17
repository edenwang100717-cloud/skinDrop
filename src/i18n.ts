/**
 * skinDrop 的最小 i18n：
 * - 独立运行时默认中文
 * - 作为 worlDrop 模块启动时，宿主会通过 URL / postMessage 下发 zh|en
 * - 用 DOM 翻译层覆盖现有中文 UI，不重写组件；新增文案时在 EN 里补一条
 */
export type Lang = 'zh' | 'en'

const EN: Record<string, string> = {
  '我的皮肤': 'My skins',
  '新建皮肤': 'New skin',
  '新建画布': 'New canvas',
  '选经典或纤细模型': 'Classic or slim model',
  '还没有皮肤，先新建一张': 'No skins yet. Create one.',
  '全选': 'Select all',
  '取消全选': 'Deselect all',
  '经典 Steve': 'Classic Steve',
  '纤细 Alex': 'Slim Alex',
  '经典（Steve）': 'Classic (Steve)',
  '纤细（Alex）': 'Slim (Alex)',
  '名字': 'Name',
  '模型': 'Model',
  '取消': 'Cancel',
  '创建': 'Create',
  '保存': 'Save',
  '编辑': 'Edit',
  '重命名': 'Rename',
  '删除': 'Delete',
  '删除皮肤': 'Delete skin',
  '打包': 'Pack',
  '返回': 'Back',
  '← 返回': '← Back',
  '底色': 'Base color',
  '铺满这个部位的底色': 'Fill this part with base color',
  '把当前部位的空像素填成底色': 'Fill empty pixels in this part with the base color',
  '头': 'Head',
  '躯干': 'Body',
  '左臂': 'Left arm',
  '右臂': 'Right arm',
  '左腿': 'Left leg',
  '右腿': 'Right leg',
  '正面': 'Front',
  '背面': 'Back',
  '左侧': 'Left',
  '右侧': 'Right',
  '顶部': 'Top',
  '底部': 'Bottom',
  '顶面': 'Top',
  '底面': 'Bottom',
  '画笔': 'Brush',
  '橡皮': 'Eraser',
  '填充': 'Fill',
  '吸管': 'Picker',
  '撤销': 'Undo',
  '重做': 'Redo',
  '转动': 'Rotate',
  '画图': 'Draw',
  '正视': 'Front view',
  '转到当前面的正视角': 'Return to this face straight on',
  '点面选中 · 拖动落笔 · 右键转动': 'Click to select · drag to paint · right-drag to rotate',
  '拖动转动 · 松手后点「画图」继续画': 'Drag to rotate · click Draw to continue',
  '拖动转动 · 点面选中 · 双指也可滑动': 'Drag to rotate · click a face to select · two-finger swipe',
  '拖动转动 · 点全身上的面也能定位': 'Drag to rotate · click a face on the body to locate it',
  '笔色': 'Pen color',
  '底': 'Base',
  '完成这个部位': 'Finish this part',
  '导出 PNG': 'Export PNG',
  '展开四肢': 'Expand limbs',
  '收拢四肢': 'Collapse limbs',
  '把四肢推开，露出平时被躯干挡住的内侧面': 'Push the limbs out to reveal the inner faces usually hidden by the body',
  '把四肢收回原位': 'Put the limbs back in place',
  '重置视角': 'Reset view',
  '再改改': 'Keep editing',
  '继续导出': 'Continue export',
  '导入 worlDrop 世界': 'Import into worlDrop world',
  '站立': 'Standing',
  '跑动': 'Running',
  '这样的皮肤合你心意吗？': 'Does this skin look right?',
  '左边是站立，右边是跑动。确认后才会打开保存位置。': 'Standing on the left, running on the right. The save dialog opens after you confirm.',
  '擦掉底色？': 'Erase base color?',
  '这里没有笔划，要连底色一起擦掉吗？': 'No strokes here. Erase the base color too?',
  '擦成透明': 'Erase to transparent',
  '已换成画笔，可以继续画': 'Switched to brush. Keep drawing.',
  '全身都铺': 'Fill whole body',
  '只铺当前部位': 'Fill this part only',
  '要给全身都铺上底色吗？': 'Fill the whole body with the base color?',
  '跳过这个部位': 'Skip this part',
  '这个部位还没画过': 'This part has not been painted yet',
  '这个名字已经有了': 'This name is already used',
  '这个名字已经被别的皮肤用了': 'This name is already used by another skin',
  '名字不能为空': 'The name cannot be empty',
  '找不到这张皮肤': 'Skin not found',
  '按住 1.3 秒删除': 'Hold 1.3s to delete',
  '按住 1.3 秒删除选中的皮肤': 'Hold 1.3s to delete the selected skins',
  '复制到对称部位？': 'Copy to the mirrored part?',
  '继续画': 'Keep drawing',
  '不用': 'No',
  '镜像复制': 'Mirror copy',
  '拖动开始画': 'Drag to start painting',
  '贴图还没准备好': 'The texture is not ready yet',
  '已发送到 worlDrop，请选择要导入的世界': 'Sent to worlDrop. Choose a world to import into.',
  '关闭': 'Close',
  '明度': 'Brightness',
  '还没有画布。在模型上点几个面，再点「新建画布」。': 'No canvases yet. Click some faces on the model, then New canvas.',
  '跳过，每个面一张画布': 'Skip: one canvas per face',
  '开始画': 'Start drawing',
  '取色': 'Picked',
  '已擦成透明': 'Erased to transparent',
  '已露出底色': 'Base color revealed',
  '这里是底色，橡皮只擦笔划': 'This is the base color. The eraser only removes strokes.',
  '打包还没做': "Packaging isn't ready yet",
  '撤销 ⌘Z': 'Undo ⌘Z',
  '重做 ⇧⌘Z': 'Redo ⇧⌘Z',
  '删除这张画布': 'Delete this canvas',
  '图片读不出来': "Couldn't read the image",
  '留空则自动命名': 'Leave blank to auto-name',
  '先在模型上点几个面': 'Click a few faces on the model first',
  '关掉转动，回到画图': 'Turn off rotate to draw',
  '打开转动，拖动模型': 'Turn on rotate and drag the model',
  '只能选和已选的面挨着的面': 'Only faces touching the current selection can be added',
  '一张画布只能放同一朝向的面': 'A canvas can only contain faces with the same direction',
  '贴图还没准备好，等一下再点': 'The texture is not ready yet. Try again in a moment.',
}

const PART_EN: Record<string, string> = {
  '头': 'Head', '躯干': 'Body', '左臂': 'Left arm', '右臂': 'Right arm', '左腿': 'Left leg', '右腿': 'Right leg',
}
const FACE_EN: Record<string, string> = {
  '正面': 'Front', '背面': 'Back', '左侧': 'Left', '右侧': 'Right', '顶部': 'Top', '底部': 'Bottom', '顶面': 'Top', '底面': 'Bottom',
}
const part = (s: string) => PART_EN[s] || s
const face = (s: string) => FACE_EN[s] || s
const bits = (s: string) => s
  .replace(/(\d+)\s*个像素/g, '$1 px')
  .replace(/补了/g, 'filled')
  .replace(/清掉外层/g, 'cleared outer')
  .replace(/，/g, ', ')

function translateCore(input: string): string {
  const s = input.trim()
  if (!s) return input
  const exact = EN[s]
  if (exact) return exact

  let m = /^正在编辑：(头|躯干|左臂|右臂|左腿|右腿) · (正面|背面|左侧|右侧|顶部|底部) · (\d+×\d+×\d+)$/.exec(s)
  if (m) return `Editing: ${part(m[1])} · ${face(m[2])} · ${m[3]}`

  m = /^斜线：全身背面 \/ 部位里被挡住的面 · 这个部位已画 (\d+) 像素$/.exec(s)
  if (m) return `Hatching: body back / hidden faces · ${m[1]} px painted`

  m = /^已选中：(头|躯干|左臂|右臂|左腿|右腿) · (正面|背面|左侧|右侧|顶部|底部)，拖动开始画$/.exec(s)
  if (m) return `Selected: ${part(m[1])} · ${face(m[2])}. Drag to start painting.`

  m = /^已完成(头|躯干|左臂|右臂|左腿|右腿)，接着编辑(头|躯干|左臂|右臂|左腿|右腿)$/.exec(s)
  if (m) return `Finished ${part(m[1])}. Next: ${part(m[2])}.`

  m = /^已完成(头|躯干|左臂|右臂|左腿|右腿)，所有部位都过了一遍$/.exec(s)
  if (m) return `Finished ${part(m[1])}. All parts covered.`

  m = /^已把(头|躯干|左臂|右臂|左腿|右腿)的图案镜像复制到(头|躯干|左臂|右臂|左腿|右腿)$/.exec(s)
  if (m) return `Mirrored ${part(m[1])} to ${part(m[2])}.`

  m = /^已铺满(头|躯干|左臂|右臂|左腿|右腿)的底色，(.+)$/.exec(s)
  if (m) return `Filled ${part(m[1])} base color, ${bits(m[2])}.`

  m = /^已给全身铺上底色，(.+)$/.exec(s)
  if (m) return `Filled the whole body, ${bits(m[1])}.`

  m = /^这个部位没有空像素，不用补$/.exec(s)
  if (m) return 'No empty pixels in this part.'

  m = /^全身没有空像素，不用补$/.exec(s)
  if (m) return 'No empty pixels on the body.'

  m = /^已清掉外层被灌满的底色（(\d+) 个像素）$/.exec(s)
  if (m) return `Cleared ${m[1]} outer pixels filled with the base color.`

  m = /^取色 (#[0-9A-Fa-f]{6})$/.exec(s)
  if (m) return `Picked ${m[1]}`

  m = /^「(头|躯干|左臂|右臂|左腿|右腿)」还没有任何内容，要跳过这个部位吗？$/.exec(s)
  if (m) return `"${part(m[1])}" has no content yet. Skip this part?`

  m = /^「(头|躯干|左臂|右臂|左腿|右腿)」已经画好了，「(头|躯干|左臂|右臂|左腿|右腿)」还是空的。要把图案镜像复制到(头|躯干|左臂|右臂|左腿|右腿)吗？$/.exec(s)
  if (m) return `"${part(m[1])}" is done, "${part(m[2])}" is still empty. Mirror the design to ${part(m[3])}?`

  m = /^皮肤还是空的。要只铺「(头|躯干|左臂|右臂|左腿|右腿)」，还是把全身的里层都铺成 (#[0-9A-Fa-f]{6})？$/.exec(s)
  if (m) return `The skin is still empty. Fill only "${part(m[1])}", or fill the whole body with ${m[2]}?`

  m = /^删除皮肤「(.+)」？$/.exec(s)
  if (m) return `Delete skin "${m[1]}"?`

  m = /^已删除皮肤「(.+)」$/.exec(s)
  if (m) return `Deleted skin "${m[1]}".`

  m = /^「(.+)」及其中的像素数据将一并删除，此操作无法撤销$/.exec(s)
  if (m) return `"${m[1]}" and its pixel data will be deleted. This cannot be undone.`

  m = /^已改名为「(.+)」$/.exec(s)
  if (m) return `Renamed to "${m[1]}".`

  m = /^已删除 (\d+) 张皮肤$/.exec(s)
  if (m) return `Deleted ${m[1]} skins.`

  m = /^已选 (\d+) 张皮肤$/.exec(s)
  if (m) return `${m[1]} selected`

  m = /^已删除「(.+)」$/.exec(s)
  if (m) return `Deleted "${m[1]}"`

  m = /^已改名为「(.+)」$/.exec(s)
  if (m) return `Renamed to "${m[1]}"`

  m = /^已导出：(.+)$/.exec(s)
  if (m) return `Exported: ${m[1]}`

  m = /^导入失败：(.+)$/.exec(s)
  if (m) return `Import failed: ${m[1]}`

  m = /^导出失败：(.+)$/.exec(s)
  if (m) return `Export failed: ${m[1]}`

  m = /^底色改为 (#[0-9A-Fa-f]{6})$/.exec(s)
  if (m) return `Base color changed to ${m[1].toUpperCase()}`

  m = /^底色改为 (#[0-9A-Fa-f]{6})，重染了 (\d+) 个像素$/.exec(s)
  if (m) return `Base color changed to ${m[1].toUpperCase()}, recolored ${m[2]} px`

  m = /^用底色画（(#[0-9A-Fa-f]{6})）$/.exec(s)
  if (m) return `Paint with base color (${m[1].toUpperCase()})`

  m = /^尺寸不对：(\d+)×(\d+)，需要 64×64$/.exec(s)
  if (m) return `Wrong size: ${m[1]}×${m[2]}; expected 64×64`

  m = /^已导入，底色取 (#[0-9A-Fa-f]{6})(?:，清掉外层 (\d+) 个像素)?$/.exec(s)
  if (m) return `Imported. Base color: ${m[1].toUpperCase()}${m[2] ? `; cleared ${m[2]} outer px` : ''}`

  m = /^画布 (\d+)$/.exec(s)
  if (m) return `Canvas ${m[1]}`

  m = /^这个面已经属于「(.+)」$/.exec(s)
  if (m) return `This face already belongs to "${m[1]}"`

  m = /^(画笔|橡皮|填充|吸管) \(([BEGI])\)$/.exec(s)
  if (m) return `${EN[m[1]] || m[1]} (${m[2]})`

  m = /^(头|躯干|左臂|右臂|左腿|右腿) · (正面|背面|左侧|右侧|顶部|底部|顶面|底面)$/.exec(s)
  if (m) return `${part(m[1])} · ${face(m[2])}`

  m = /^(\d+) × (\d+) 像素 · 1 格 = 1 像素$/.exec(s)
  if (m) return `${m[1]} × ${m[2]} px · 1 cell = 1 px`

  m = /^(\d+) × (\d+) 像素 · 共 (\d+) 个面$/.exec(s)
  if (m) return `${m[1]} × ${m[2]} px · ${m[3]} faces`

  // React 会把带插值的整句拆成多个文本节点，这里按片段兜底
  const fragments: Array<[string, string]> = [
    ['皮肤还是空的。要只铺「', 'The skin is empty. Fill only "'],
    ['」，还是把全身的里层都铺成 ', '", or fill the whole body with '],
    ['还是把全身的里层都铺成 ', 'or fill the whole body with '],
    ['」，还是把全身的里层都铺成', '", or fill the whole body with'],
    ['？', '?'],
    ['正在编辑：', 'Editing: '],
    ['斜线：全身背面 / 部位里被挡住的面 · 这个部位已画 ', 'Hatching: body back / hidden faces · '],
    ['已选中：', 'Selected: '],
    ['，拖动开始画', '. Drag to start painting.'],
    ['已完成', 'Finished '],
    ['，接着编辑', '. Next: '],
    ['，所有部位都过了一遍', '. All parts covered.'],
    ['的图案镜像复制到', ' to '],
    ['已铺满', 'Filled '],
    ['的底色，', ' base color, '],
    ['已给全身铺上底色，', 'Filled the whole body, '],
    ['取色 ', 'Picked '],
    ['补了 ', 'filled '],
    ['清掉外层 ', 'cleared outer '],
    [' 像素', ' px'],
    ['个像素', ' px'],
    ['斜线', 'Hatching'],
    ['全身背面', 'body back'],
    ['部位里被挡住的面', 'hidden faces'],
    ['这个部位已画', 'this part has'],
    ['像素', 'px'],
    ['已导出：', 'Exported: '],
    ['导入失败：', 'Import failed: '],
    ['导出失败：', 'Export failed: '],
    ['已删除「', 'Deleted "'],
    ['已改名为「', 'Renamed to "'],
    ['底色改为 ', 'Base color changed to '],
    ['，重染了 ', '; recolored '],
    ['用底色画（', 'Paint with base color ('],
    ['尺寸不对：', 'Wrong size: '],
    ['，需要 64×64', '; expected 64×64'],
    ['已导入，底色取 ', 'Imported. Base color: '],
    ['，清掉外层 ', '; cleared outer '],
    ['及其中的像素数据将一并删除，此操作无法撤销', ' and its pixel data will be deleted. This cannot be undone.'],
    ['及其中的', ' and its '],
    ['像素数据将一并删除', 'pixel data will be deleted'],
    ['此操作无法撤销', 'This cannot be undone'],
    ['数据将一并删除', 'data will be deleted'],
    ['及其中的像素', ' and its pixel '],
    ['一并删除', 'will be deleted'],
  ]
  let out = s
  let hit = false
  for (const [zh, en] of fragments) {
    if (out.includes(zh)) { out = out.split(zh).join(en); hit = true }
  }
  if (/[：，。？；！]/.test(out)) {
    out = out
      .replace(/：/g, ': ')
      .replace(/，/g, ', ')
      .replace(/。/g, '. ')
      .replace(/？/g, '?')
      .replace(/；/g, '; ')
      .replace(/！/g, '!')
    hit = true
  }
  if (hit) return out

  return input
}

let lang: Lang = 'zh'
let applying = false
const origText = new WeakMap<Node, string>()
const lastText = new WeakMap<Node, string>()
const origAttr = new WeakMap<Element, Record<string, string>>()
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt']
const translated = (s: string) => {
  const out = translateCore(s)
  return out === s.trim() ? s : s.replace(s.trim(), out)
}

function applyNode(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.nodeValue || ''
    if (!text.trim()) return
    if (!origText.has(node) || text !== lastText.get(node)) {
      origText.set(node, text)
    }
    const next = translated(origText.get(node) || text)
    lastText.set(node, next)
    if (node.nodeValue !== next) node.nodeValue = next
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element
    let store = origAttr.get(el)
    for (const name of ATTRS) {
      const v = el.getAttribute(name)
      if (!v || !/[\u4e00-\u9fff]/.test(v)) continue
      if (!store) { store = {}; origAttr.set(el, store) }
      if (!(name in store)) store[name] = v
      const next = translated(store[name])
      if (el.getAttribute(name) !== next) el.setAttribute(name, next)
    }
    for (const child of Array.from(el.childNodes)) applyNode(child)
  }
}

function applyAll() {
  if (!document.body) return
  applying = true
  try { applyNode(document.body) } finally { applying = false }
}

function restoreAll() {
  applying = true
  try {
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const o = origText.get(node)
        if (o && node.nodeValue !== o) node.nodeValue = o
        return
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element
        const store = origAttr.get(el)
        if (store) for (const [name, value] of Object.entries(store)) el.setAttribute(name, value)
        for (const child of Array.from(el.childNodes)) walk(child)
      }
    }
    walk(document.body)
  } finally {
    applying = false
  }
}

export function getLang(): Lang {
  return lang
}

export function setLang(next: Lang) {
  lang = next === 'en' ? 'en' : 'zh'
  document.documentElement.lang = lang
  if (lang === 'en') applyAll()
  else restoreAll()
}

export function initI18n() {
  const fromWindow = (window as any).__WD_LANG__
  lang = fromWindow === 'en' ? 'en' : 'zh'
  document.documentElement.lang = lang

  const observer = new MutationObserver(() => {
    if (applying || lang !== 'en') return
    applying = true
    try { applyNode(document.body) } finally { applying = false }
  })
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  })

  window.addEventListener('wd:lang', (e: Event) => {
    const value = (e as CustomEvent).detail
    setLang(value === 'en' ? 'en' : 'zh')
  })

  if (lang === 'en') applyAll()
}
