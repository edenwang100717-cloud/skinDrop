import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

declare const __APP_VERSION__: string
declare global {
  interface Window {
    sd: {
      skins: {
        list: () => Promise<Skin[]>
        create: (p: { name: string; model: 'classic' | 'slim' }) => Promise<Skin>
        rename: (p: { id: string; name: string }) => Promise<Skin>
        update: (p: { id: string; patch: Partial<Skin> }) => Promise<Skin>
        remove: (id: string) => Promise<boolean>
        importToWorld?: (p: { dataUrl: string; fileName: string }) => Promise<any>
      }
      settings: {
        get: () => Promise<{ theme: 'light' | 'dark' }>
        set: (p: { theme?: 'light' | 'dark' }) => Promise<{ theme: 'light' | 'dark' }>
      }
    }
  }
}

/** 白模各部位，单位是「像素」，1 像素 = 4px 屏幕尺寸 */
type Box = {
  id: string; label: string
  w: number; h: number; d: number
  x: number; y: number
  /** 展开时往外推的距离（单位：皮肤像素），用来露出被挡住的内侧面 */
  spread?: { x?: number; y?: number }
}

// 坐标以模型左上角为原点，单位是皮肤像素；整体 16 宽 × 32 高
// 经典（Steve）手臂 4px，纤细（Alex）3px，其余部位一致
function partsOf(slim: boolean): Box[] {
  const armW = slim ? 3 : 4
  return [
    { id: 'head', label: '头', w: 8, h: 8, d: 8, x: 4, y: 0, spread: { y: -3 } },
    { id: 'body', label: '躯干', w: 8, h: 12, d: 4, x: 4, y: 8 },
    { id: 'armL', label: '左臂', w: armW, h: 12, d: armW, x: 4 - armW, y: 8, spread: { x: -3 } },
    { id: 'armR', label: '右臂', w: armW, h: 12, d: armW, x: 12, y: 8, spread: { x: 3 } },
    { id: 'legL', label: '左腿', w: 4, h: 12, d: 4, x: 4, y: 20, spread: { x: -1.5, y: 1.5 } },
    { id: 'legR', label: '右腿', w: 4, h: 12, d: 4, x: 8, y: 20, spread: { x: 1.5, y: 1.5 } },
  ]
}

const FACES = [
  { key: 'front', label: '正面' },
  { key: 'back', label: '背面' },
  { key: 'left', label: '左侧' },
  { key: 'right', label: '右侧' },
  { key: 'top', label: '顶部' },
  { key: 'bottom', label: '底部' },
] as const

type FaceKey = typeof FACES[number]['key']

const UNIT = 9 // 1 像素 = 9px（白模整体约 290px 高）

/** 一个立方体部位：六个面各自可以点 */
function PartBox(props: {
  box: Box
  picked: { part: string; face: FaceKey } | null
  editing: { part: string; face: FaceKey } | null
  spread: boolean
  color: string
  texUrl?: string | null
  marks?: Record<string, 'picked' | 'taken' | 'active'>
  slim?: boolean
  /** 单部位编辑时放在 (0,0)，由父级居中 */
  centered?: boolean
  /** 全身模型背面：斜线阴影提示 */
  hatchBack?: boolean
  /** 试穿预览时透明像素的底色，方便看清身体轮廓 */
  backdrop?: string
  /** 部位模型上显示像素网格 */
  showGrid?: boolean
  /** 试穿预览的跑动姿势：左右摆 / 前后摆 / 前后错位 */
  tilt?: number
  swing?: number
  shiftZ?: number
  pivot?: string
  /** 全身视角里被挡住的面：部位模型上也用斜线提示 */
  hiddenFaces?: Set<FaceKey>
  onFacePointerDown?: (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => void
  onFacePointerMove?: (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => void
  onFacePointerUp?: (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => void
}) {
  const { box } = props
  const W = box.w * UNIT
  const H = box.h * UNIT
  const D = box.d * UNIT

  const faceStyle = (key: FaceKey): React.CSSProperties => {
    const base: React.CSSProperties = { position: 'absolute', left: '50%', top: '50%' }
    switch (key) {
      case 'front':
        return { ...base, width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: `translateZ(${D / 2}px)` }
      case 'back':
        return { ...base, width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: `rotateY(180deg) translateZ(${D / 2}px)` }
      case 'right':
        return { ...base, width: D, height: H, marginLeft: -D / 2, marginTop: -H / 2, transform: `rotateY(90deg) translateZ(${W / 2}px)` }
      case 'left':
        return { ...base, width: D, height: H, marginLeft: -D / 2, marginTop: -H / 2, transform: `rotateY(-90deg) translateZ(${W / 2}px)` }
      case 'top':
        return { ...base, width: W, height: D, marginLeft: -W / 2, marginTop: -D / 2, transform: `rotateX(90deg) translateZ(${H / 2}px)` }
      case 'bottom':
        return { ...base, width: W, height: D, marginLeft: -W / 2, marginTop: -D / 2, transform: `rotateX(-90deg) translateZ(${H / 2}px)` }
    }
  }

  const dx = props.centered ? 0 : (box.x + (props.spread ? (box.spread?.x || 0) : 0)) * UNIT
  const dy = props.centered ? 0 : (box.y + (props.spread ? (box.spread?.y || 0) : 0)) * UNIT

  return (
    <div
      className="part3d"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: W,
        height: H,
        transform: `translate3d(${dx}px, ${dy}px, ${props.shiftZ || 0}px) rotateZ(${props.tilt || 0}deg) rotateX(${props.swing || 0}deg)`,
        transformOrigin: props.pivot || '50% 50%',
        transformStyle: 'preserve-3d',
        transition: 'transform .35s var(--ease-out)',
      }}
    >
      {FACES.map((f) => {
        const on = props.picked?.part === box.id && props.picked?.face === f.key
        const live = props.editing?.part === box.id && props.editing?.face === f.key
        const uv = uvOf(box.id, f.key, Boolean(props.slim))
        return (
          <div
            key={f.key}
            className={`face ${on ? 'on' : ''} ${live ? 'live' : ''} ${props.marks?.[`${box.id}:${f.key}`] === 'picked' ? 'pick-yes' : ''} ${props.marks?.[`${box.id}:${f.key}`] === 'taken' ? 'pick-no' : ''} ${props.marks?.[`${box.id}:${f.key}`] === 'active' ? 'mark-active' : ''} ${props.hatchBack && f.key === 'back' ? 'back-hatch' : ''} ${props.hiddenFaces?.has(f.key) ? 'hidden-face' : ''}`}
            style={{
              ...faceStyle(f.key),
              backgroundColor: props.texUrl ? (props.backdrop || 'transparent') : props.color,
              ...(props.texUrl && uv ? {
                backgroundImage: `url(${props.texUrl})`,
                backgroundSize: `${(64 / uv.w) * 100}% ${(64 / uv.h) * 100}%`,
                backgroundPosition: `${(uv.u / (64 - uv.w)) * 100}% ${(uv.v / (64 - uv.h)) * 100}%`,
                imageRendering: 'pixelated' as const,
              } : {}),
            }}
            data-part={box.id}
            data-face={f.key}
            title={`${box.label} · ${f.label}`}
            onPointerDown={props.onFacePointerDown ? (e) => props.onFacePointerDown!(box.id, f.key, e) : undefined}
            onPointerMove={props.onFacePointerMove ? (e) => props.onFacePointerMove!(box.id, f.key, e) : undefined}
            onPointerUp={props.onFacePointerUp ? (e) => props.onFacePointerUp!(box.id, f.key, e) : undefined}
          >
            {props.showGrid && uv ? (
              <span
                className="face-grid"
                style={{ backgroundSize: `${100 / uv.w}% ${100 / uv.h}%` }}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

/** 3D 白模编辑器：双指滑动转动，点面选中 */
/** HSV → hex */
function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

function hexToHsv(hex: string): { h: number; s: number; v: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = ((h * 60) % 360 + 360) % 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

/** 常用色，点一下就选上，不用调色轮 */
const PRESETS = [
  '#D8443C', // 红
  '#E8792F', // 橙
  '#E8C22F', // 黄
  '#4CAF6E', // 绿
  '#2FB3B3', // 青
  '#3D7FD6', // 蓝
  '#7A5AD6', // 紫
  '#F5F5F5', // 白
  '#2B2F36', // 黑
]

/** 色轮 + 明度条 */
function ColorWheel(props: { color: string; onChange: (hex: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [hsv, setHsv] = useState({ h: 330, s: 0.6, v: 0.95 })

  // 外面（常用色按钮）改了颜色，内部 HSV 跟上，明度条不会脱节
  useEffect(() => {
    const next = hexToHsv(props.color)
    if (next && hsvToHex(hsv.h, hsv.s, hsv.v).toLowerCase() !== props.color.toLowerCase()) {
      setHsv(next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.color])

  // 画一次色轮
  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const size = cv.width
    const ctx = cv.getContext('2d')!
    const img = ctx.createImageData(size, size)
    const r0 = size / 2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r0 + 0.5
        const dy = y - r0 + 0.5
        const dist = Math.sqrt(dx * dx + dy * dy)
        const i = (y * size + x) * 4
        if (dist > r0) { img.data[i + 3] = 0; continue }
        const h = (Math.atan2(dy, dx) * 180) / Math.PI + 180
        const sat = Math.min(1, dist / r0)
        const hex = hsvToHex(h, sat, 1)
        img.data[i] = parseInt(hex.slice(1, 3), 16)
        img.data[i + 1] = parseInt(hex.slice(3, 5), 16)
        img.data[i + 2] = parseInt(hex.slice(5, 7), 16)
        img.data[i + 3] = dist > r0 - 1 ? Math.round(255 * (r0 - dist)) : 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [])

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current!
    const rect = cv.getBoundingClientRect()
    const size = cv.width
    const dx = ((e.clientX - rect.left) / rect.width) * size - size / 2
    const dy = ((e.clientY - rect.top) / rect.height) * size - size / 2
    const dist = Math.min(1, Math.sqrt(dx * dx + dy * dy) / (size / 2))
    const h = (Math.atan2(dy, dx) * 180) / Math.PI + 180
    const next = { h, s: dist, v: hsv.v }
    setHsv(next)
    props.onChange(hsvToHex(next.h, next.s, next.v))
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
  }

  const setV = (v: number) => {
    const next = { ...hsv, v }
    setHsv(next)
    props.onChange(hsvToHex(next.h, next.s, next.v))
  }

  return (
    <div className="wheel">
      <canvas
        ref={canvasRef}
        width={220}
        height={220}
        className="wheel-canvas"
        onPointerDown={pick}
        onPointerMove={(e) => { if (e.buttons === 1) pick(e) }}
      />
      <div className="wheel-side">
        <code>{props.color.toUpperCase()}</code>
        <label className="wheel-v">
          <span>明度</span>
          <input
            type="range" min={20} max={100} value={Math.round(hsv.v * 100)}
            onChange={(e) => setV(Number(e.target.value) / 100)}
          />
        </label>
      </div>
    </div>
  )
}

/** 64×64 皮肤贴图里每个面的位置（Minecraft 标准布局） */
type UV = { u: number; v: number; w: number; h: number }
const UV_MAP: Record<string, Record<FaceKey, UV>> = {
  head: {
    front: { u: 8, v: 8, w: 8, h: 8 }, right: { u: 0, v: 8, w: 8, h: 8 },
    back: { u: 24, v: 8, w: 8, h: 8 }, left: { u: 16, v: 8, w: 8, h: 8 },
    top: { u: 8, v: 0, w: 8, h: 8 }, bottom: { u: 16, v: 0, w: 8, h: 8 },
  },
  body: {
    front: { u: 20, v: 20, w: 8, h: 12 }, right: { u: 16, v: 20, w: 4, h: 12 },
    back: { u: 32, v: 20, w: 8, h: 12 }, left: { u: 28, v: 20, w: 4, h: 12 },
    top: { u: 20, v: 16, w: 8, h: 4 }, bottom: { u: 28, v: 16, w: 8, h: 4 },
  },
  armL: {
    front: { u: 36, v: 52, w: 4, h: 12 }, right: { u: 32, v: 52, w: 4, h: 12 },
    back: { u: 40, v: 52, w: 4, h: 12 }, left: { u: 44, v: 52, w: 4, h: 12 },
    top: { u: 36, v: 48, w: 4, h: 4 }, bottom: { u: 40, v: 48, w: 4, h: 4 },
  },
  armR: {
    front: { u: 44, v: 20, w: 4, h: 12 }, right: { u: 40, v: 20, w: 4, h: 12 },
    back: { u: 48, v: 20, w: 4, h: 12 }, left: { u: 52, v: 20, w: 4, h: 12 },
    top: { u: 44, v: 16, w: 4, h: 4 }, bottom: { u: 48, v: 16, w: 4, h: 4 },
  },
  legL: {
    front: { u: 20, v: 52, w: 4, h: 12 }, right: { u: 16, v: 52, w: 4, h: 12 },
    back: { u: 24, v: 52, w: 4, h: 12 }, left: { u: 28, v: 52, w: 4, h: 12 },
    top: { u: 20, v: 48, w: 4, h: 4 }, bottom: { u: 24, v: 48, w: 4, h: 4 },
  },
  legR: {
    front: { u: 4, v: 20, w: 4, h: 12 }, right: { u: 0, v: 20, w: 4, h: 12 },
    back: { u: 8, v: 20, w: 4, h: 12 }, left: { u: 12, v: 20, w: 4, h: 12 },
    top: { u: 4, v: 16, w: 4, h: 4 }, bottom: { u: 8, v: 16, w: 4, h: 4 },
  },
}

/** 纤细体型的手臂比经典窄 1px，UV 也不同 */
function uvOf(part: string, face: FaceKey, slim: boolean): UV | null {
  if (!slim || (part !== 'armL' && part !== 'armR')) return UV_MAP[part]?.[face] || null
  const L = part === 'armL'
  const map: Record<FaceKey, UV> = {
    front: { u: L ? 36 : 44, v: L ? 52 : 20, w: 3, h: 12 },
    right: { u: L ? 32 : 40, v: L ? 52 : 20, w: 4, h: 12 },
    back: { u: L ? 39 : 47, v: L ? 52 : 20, w: 3, h: 12 },
    left: { u: L ? 43 : 51, v: L ? 52 : 20, w: 4, h: 12 },
    top: { u: L ? 36 : 44, v: L ? 48 : 16, w: 3, h: 4 },
    bottom: { u: L ? 39 : 47, v: L ? 48 : 16, w: 3, h: 4 },
  }
  return map[face]
}

type Rect = { part: string; face: FaceKey; x: number; y: number; w: number; h: number }
type CanvasDef = { id: string; label: string; w: number; h: number; rects: Rect[] }

/** 六个朝向各拼一张画布：同朝向的面按 3D 布局摆在一起 */
function canvasesOf(slim: boolean): CanvasDef[] {
  const armW = slim ? 3 : 4
  const armRx = 12 + (4 - armW)
  return [
    {
      id: 'front', label: '正面', w: 16, h: 32,
      rects: [
        { part: 'head', face: 'front', x: 4, y: 0, w: 8, h: 8 },
        { part: 'armL', face: 'front', x: 0, y: 8, w: armW, h: 12 },
        { part: 'body', face: 'front', x: 4, y: 8, w: 8, h: 12 },
        { part: 'armR', face: 'front', x: armRx, y: 8, w: armW, h: 12 },
        { part: 'legL', face: 'front', x: 4, y: 20, w: 4, h: 12 },
        { part: 'legR', face: 'front', x: 8, y: 20, w: 4, h: 12 },
      ],
    },
    {
      id: 'back', label: '背面', w: 16, h: 32,
      rects: [
        { part: 'head', face: 'back', x: 4, y: 0, w: 8, h: 8 },
        { part: 'armR', face: 'back', x: 0, y: 8, w: armW, h: 12 },
        { part: 'body', face: 'back', x: 4, y: 8, w: 8, h: 12 },
        { part: 'armL', face: 'back', x: armRx, y: 8, w: armW, h: 12 },
        { part: 'legR', face: 'back', x: 4, y: 20, w: 4, h: 12 },
        { part: 'legL', face: 'back', x: 8, y: 20, w: 4, h: 12 },
      ],
    },
    {
      id: 'left', label: '左侧', w: 8, h: 32,
      rects: [
        { part: 'head', face: 'left', x: 0, y: 0, w: 8, h: 8 },
        { part: 'armL', face: 'left', x: 0, y: 8, w: 4, h: 12 },
        { part: 'body', face: 'left', x: 4, y: 8, w: 4, h: 12 },
        { part: 'legL', face: 'left', x: 2, y: 20, w: 4, h: 12 },
      ],
    },
    {
      id: 'right', label: '右侧', w: 8, h: 32,
      rects: [
        { part: 'head', face: 'right', x: 0, y: 0, w: 8, h: 8 },
        { part: 'body', face: 'right', x: 0, y: 8, w: 4, h: 12 },
        { part: 'armR', face: 'right', x: 4, y: 8, w: 4, h: 12 },
        { part: 'legR', face: 'right', x: 2, y: 20, w: 4, h: 12 },
      ],
    },
    {
      id: 'top', label: '顶面', w: 16, h: 12,
      rects: [
        { part: 'head', face: 'top', x: 4, y: 0, w: 8, h: 8 },
        { part: 'armL', face: 'top', x: 0, y: 8, w: armW, h: 4 },
        { part: 'body', face: 'top', x: 4, y: 8, w: 8, h: 4 },
        { part: 'armR', face: 'top', x: armRx, y: 8, w: armW, h: 4 },
      ],
    },
    {
      id: 'bottom', label: '底面', w: 16, h: 12,
      rects: [
        { part: 'legL', face: 'bottom', x: 4, y: 0, w: 4, h: 4 },
        { part: 'legR', face: 'bottom', x: 8, y: 0, w: 4, h: 4 },
        { part: 'body', face: 'bottom', x: 4, y: 4, w: 8, h: 4 },
        { part: 'armL', face: 'bottom', x: 0, y: 4, w: armW, h: 4 },
        { part: 'armR', face: 'bottom', x: armRx, y: 4, w: armW, h: 4 },
      ],
    },
  ]
}

/** 36 个面，按部位和朝向排好 */
const PART_IDS = ['head', 'body', 'armL', 'armR', 'legL', 'legR'] as const
const FACE_KEYS: FaceKey[] = ['front', 'back', 'left', 'right', 'top', 'bottom']
const PART_LABEL: Record<string, string> = {
  head: '头', body: '躯干', armL: '左臂', armR: '右臂', legL: '左腿', legR: '右腿',
}
const FACE_LABEL: Record<FaceKey, string> = {
  front: '正面', back: '背面', left: '左侧', right: '右侧', top: '顶面', bottom: '底面',
}
const ALL_FACES: Array<{ part: string; face: FaceKey }> = PART_IDS.flatMap((part) =>
  FACE_KEYS.map((face) => ({ part, face })),
)
const faceKeyOf = (f: { part: string; face: FaceKey }) => `${f.part}:${f.face}`
type Tool = 'pen' | 'eraser' | 'bucket' | 'pick'

/** 画布左边竖排的画图工具；key 同时显示在按钮上 */
const TOOLS: Array<{ id: Tool; label: string; key: string }> = [
  { id: 'pen', label: '画笔', key: 'B' },
  { id: 'eraser', label: '橡皮', key: 'E' },
  { id: 'bucket', label: '填充', key: 'G' },
  { id: 'pick', label: '吸管', key: 'I' },
]
const TOOL_KEYS: Record<string, Tool> = {
  b: 'pen', e: 'eraser', g: 'bucket', i: 'pick',
  '1': 'pen', '2': 'eraser', '3': 'bucket', '4': 'pick',
}

/**
 * 64×64 贴图里真正属于「里层皮肤」的像素。
 * 外层（帽子/外套/袖子/裤腿）必须保持透明，否则游戏里会变成一层壳盖住笔划。
 */
const BASE_MASK_CACHE = new Map<string, Uint8Array>()
function baseFaceMask(slim: boolean): Uint8Array {
  const key = slim ? 'slim' : 'classic'
  const hit = BASE_MASK_CACHE.get(key)
  if (hit) return hit
  const mask = new Uint8Array(64 * 64)
  for (const part of PART_IDS) {
    for (const face of FACE_KEYS) {
      const uv = uvOf(part, face, slim)
      if (!uv) continue
      for (let y = 0; y < uv.h; y++) {
        for (let x = 0; x < uv.w; x++) mask[(uv.v + y) * 64 + uv.u + x] = 1
      }
    }
  }
  BASE_MASK_CACHE.set(key, mask)
  return mask
}

/**
 * 修旧版事故：以前「重新铺底色」会填满整张 64×64，连外层也灌成底色。
 * 只在「外层所有不透明像素都等于底色」时判定为事故并清成透明；
 * 外层只要还有别的颜色，就当作用户/导入的设计，不动。
 */
function repairOuterBase(buf: Uint8ClampedArray, baseColor: string, slim: boolean): { buf: Uint8ClampedArray; cleared: number } {
  const mask = baseFaceMask(slim)
  const [br, bg, bb] = hexToRgb(baseColor)
  let opaque = 0
  let base = 0
  let other = 0
  for (let i = 0; i < buf.length; i += 4) {
    if (mask[i / 4] || buf[i + 3] === 0) continue
    opaque++
    if (buf[i] === br && buf[i + 1] === bg && buf[i + 2] === bb && buf[i + 3] === 255) base++
    else other++
  }
  if (opaque === 0 || other > 0 || base === 0) return { buf, cleared: 0 }
  const next = new Uint8ClampedArray(buf)
  let cleared = 0
  for (let i = 0; i < next.length; i += 4) {
    if (!mask[i / 4] && next[i + 3] !== 0) {
      next[i] = 0; next[i + 1] = 0; next[i + 2] = 0; next[i + 3] = 0
      cleared++
    }
  }
  return { buf: next, cleared }
}

/**
 * 收拢状态下被别的部位挡住的画布。
 * 切到这些画布时自动展开四肢，否则透视里根本看不到要画的那一面。
 * 依据是 partsOf() 的拼装位置：头压着躯干顶、躯干压着腿顶、手臂贴着躯干侧面。
 */
const OCCLUDED_FACES = new Set([
  'head:bottom',
  'body:top', 'body:bottom', 'body:left', 'body:right',
  'armL:right', 'armR:left',
  'legL:top', 'legL:right',
  'legR:top', 'legR:left',
])

/** 左右镜像配对：只在这些部位完成时问「要不要复制过去」 */
const MIRROR_PART: Record<string, string> = {
  armL: 'armR', armR: 'armL', legL: 'legR', legR: 'legL',
}
const mirrorFaceKey = (f: FaceKey): FaceKey => f === 'left' ? 'right' : f === 'right' ? 'left' : f

/** 一步历史：像素、底色、底色层必须一起回滚 */
type Snapshot = { buf: Uint8ClampedArray; baseColor: string; baseMask: Uint8Array }

const MASK_LEN = 64 * 64
const emptyBaseMask = () => new Uint8Array(MASK_LEN)

function encodeBaseMask(mask: Uint8Array): string {
  let raw = ''
  for (let i = 0; i < mask.length; i += 0x8000) {
    raw += String.fromCharCode(...mask.subarray(i, i + 0x8000))
  }
  return btoa(raw)
}

/** 老皮肤没有逐像素底色层：按面推断，面里出现过底色就把该面不透明像素视作有底色 */
function deriveBaseMask(buf: Uint8ClampedArray, baseColor: string, slim: boolean): Uint8Array {
  const out = emptyBaseMask()
  const [br, bg, bb] = hexToRgb(baseColor)
  for (const part of PART_IDS) {
    for (const faceKey of FACE_KEYS) {
      const uv = uvOf(part, faceKey, slim)
      if (!uv) continue
      let hasBase = false
      for (let y = 0; y < uv.h && !hasBase; y++) {
        for (let x = 0; x < uv.w; x++) {
          const i = ((uv.v + y) * 64 + uv.u + x) * 4
          if (buf[i + 3] === 255 && buf[i] === br && buf[i + 1] === bg && buf[i + 2] === bb) {
            hasBase = true
            break
          }
        }
      }
      if (!hasBase) continue
      for (let y = 0; y < uv.h; y++) {
        for (let x = 0; x < uv.w; x++) {
          const i = ((uv.v + y) * 64 + uv.u + x) * 4
          if (buf[i + 3] !== 0) out[(uv.v + y) * 64 + uv.u + x] = 1
        }
      }
    }
  }
  return out
}

function decodeBaseMask(raw: string | null | undefined, buf: Uint8ClampedArray, baseColor: string, slim: boolean): Uint8Array {
  if (raw) {
    try {
      const bin = atob(raw)
      if (bin.length === MASK_LEN) {
        const out = emptyBaseMask()
        for (let i = 0; i < MASK_LEN; i++) out[i] = bin.charCodeAt(i) ? 1 : 0
        return out
      }
    } catch {}
  }
  return deriveBaseMask(buf, baseColor, slim)
}

/** 在某个面的像素范围内做洪水填充（四邻接） */
function floodFill(
  buf: Uint8ClampedArray,
  uv: { u: number; v: number; w: number; h: number },
  lx: number,
  ly: number,
  color: [number, number, number] | null,
): Uint8ClampedArray {
  const next = new Uint8ClampedArray(buf)
  const idx = (x: number, y: number) => ((uv.v + y) * 64 + (uv.u + x)) * 4
  const start = idx(lx, ly)
  const target = [next[start], next[start + 1], next[start + 2], next[start + 3]]
  const same = (i: number) => next[i] === target[0] && next[i + 1] === target[1] && next[i + 2] === target[2] && next[i + 3] === target[3]
  if (!same(start)) return next
  const stack = [[lx, ly]]
  const seen = new Set<string>()
  while (stack.length) {
    const [x, y] = stack.pop()!
    if (x < 0 || y < 0 || x >= uv.w || y >= uv.h) continue
    const k = `${x},${y}`
    if (seen.has(k)) continue
    seen.add(k)
    const i = idx(x, y)
    if (!same(i)) continue
    if (color) { next[i] = color[0]; next[i + 1] = color[1]; next[i + 2] = color[2]; next[i + 3] = 255 }
    else { next[i] = 0; next[i + 1] = 0; next[i + 2] = 0; next[i + 3] = 0 }
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
  return next
}

/** 身体上真正挨着的部位 */
/** 在某个朝向的视图里，两个部位的面是否挨着（边或角相接都算） */
function viewTouching(partA: string, partB: string, face: FaceKey, slim: boolean): boolean {
  if (partA === partB) return FACE_NEIGHBORS[face].includes(face) || true
  const slots = orientationSlots(face, slim)
  const a = slots[partA]
  const b = slots[partB]
  const ua = uvOf(partA, face, slim)
  const ub = uvOf(partB, face, slim)
  if (!a || !b || !ua || !ub) return false
  const A = { x: a.x, y: a.y, w: ua.w, h: ua.h }
  const B = { x: b.x, y: b.y, w: ub.w, h: ub.h }
  const overlapX = A.x <= B.x + B.w && B.x <= A.x + A.w
  const overlapY = A.y <= B.y + B.h && B.y <= A.y + A.h
  return overlapX && overlapY
}

/** 同一个部位上，哪些面是贴着的 */
const FACE_NEIGHBORS: Record<FaceKey, FaceKey[]> = {
  front: ['left', 'right', 'top', 'bottom'],
  back: ['left', 'right', 'top', 'bottom'],
  left: ['front', 'back', 'top', 'bottom'],
  right: ['front', 'back', 'top', 'bottom'],
  top: ['front', 'back', 'left', 'right'],
  bottom: ['front', 'back', 'left', 'right'],
}

const ADJACENT: Record<string, string[]> = {
  head: ['body'],
  body: ['head', 'armL', 'armR', 'legL', 'legR'],
  armL: ['body'],
  armR: ['body'],
  legL: ['body', 'legR'],
  legR: ['body', 'legL'],
}

/** 同一朝向的面按 3D 布局摆好（头在躯干上方、两侧是手臂） */
function orientationSlots(face: FaceKey, slim: boolean): Record<string, { x: number; y: number }> {
  const armW = slim ? 3 : 4
  const armRx = 12 + (4 - armW)
  switch (face) {
    case 'front':
      return { head: { x: 4, y: 0 }, armL: { x: 0, y: 8 }, body: { x: 4, y: 8 }, armR: { x: armRx, y: 8 }, legL: { x: 4, y: 20 }, legR: { x: 8, y: 20 } }
    case 'back':
      return { head: { x: 4, y: 0 }, armR: { x: 0, y: 8 }, body: { x: 4, y: 8 }, armL: { x: armRx, y: 8 }, legR: { x: 4, y: 20 }, legL: { x: 8, y: 20 } }
    case 'left':
      return { head: { x: 0, y: 0 }, armL: { x: 0, y: 8 }, body: { x: 4, y: 8 }, legL: { x: 2, y: 20 } }
    case 'right':
      return { head: { x: 0, y: 0 }, body: { x: 0, y: 8 }, armR: { x: 4, y: 8 }, legR: { x: 2, y: 20 } }
    case 'top':
      return { head: { x: 4, y: 0 }, armL: { x: 0, y: 8 }, body: { x: 4, y: 8 }, armR: { x: armRx, y: 8 } }
    case 'bottom':
      return { legL: { x: 4, y: 0 }, legR: { x: 8, y: 0 }, body: { x: 4, y: 4 }, armL: { x: 0, y: 4 }, armR: { x: armRx, y: 4 } }
  }
}

/**
 * 把一组面拼成一张画布：
 * - 同一个朝向 → 按模型上的实际位置摆（头在躯干上方），跨面画线是连续的
 * - 混合朝向 → 流式排布
 */
function layoutCanvas(
  faces: Array<{ part: string; face: FaceKey }>,
  slim: boolean,
  maxW = 24,
): { w: number; h: number; rects: Array<{ part: string; face: FaceKey; x: number; y: number; w: number; h: number }> } {
  const rects: Array<{ part: string; face: FaceKey; x: number; y: number; w: number; h: number }> = []
  const sameFace = faces.length > 0 && faces.every((f) => f.face === faces[0].face)

  if (sameFace && faces.length > 1) {
    const slots = orientationSlots(faces[0].face, slim)
    const placed = faces.map((f) => {
      const uv = uvOf(f.part, f.face, slim)
      const slot = slots[f.part]
      if (!uv || !slot) return null
      return { part: f.part, face: f.face, x: slot.x, y: slot.y, w: uv.w, h: uv.h }
    }).filter(Boolean) as typeof rects
    const minX = Math.min(...placed.map((r) => r.x))
    const minY = Math.min(...placed.map((r) => r.y))
    const maxX = Math.max(...placed.map((r) => r.x + r.w))
    const maxY = Math.max(...placed.map((r) => r.y + r.h))
    for (const r of placed) rects.push({ ...r, x: r.x - minX, y: r.y - minY })
    return { w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY), rects }
  }

  // 同一个部位的多个面：按展开图排（正面 | 右侧 | 背面 | 左侧，顶面在上、底面在下）
  const samePart = faces.length > 0 && faces.every((f) => f.part === faces[0].part)
  if (samePart && faces.length > 1) {
    const order: FaceKey[] = ['front', 'right', 'back', 'left']
    const band = order.map((k) => faces.find((f) => f.face === k)).filter(Boolean) as Array<{ part: string; face: FaceKey }>
    let cx = 0
    let bandH = 0
    const placed: typeof rects = []
    for (const f of band) {
      const uv = uvOf(f.part, f.face, slim)
      if (!uv) continue
      placed.push({ part: f.part, face: f.face, x: cx, y: 0, w: uv.w, h: uv.h })
      cx += uv.w
      bandH = Math.max(bandH, uv.h)
    }
    const top = faces.find((f) => f.face === 'top')
    const bottom = faces.find((f) => f.face === 'bottom')
    const topUv = top ? uvOf(top.part, 'top', slim) : null
    const botUv = bottom ? uvOf(bottom.part, 'bottom', slim) : null
    const shiftY = topUv ? topUv.h : 0
    if (topUv && top) placed.push({ part: top.part, face: 'top', x: 0, y: 0, w: topUv.w, h: topUv.h })
    for (const r of placed) r.y += shiftY
    if (botUv && bottom) placed.push({ part: bottom.part, face: 'bottom', x: 0, y: shiftY + bandH, w: botUv.w, h: botUv.h })
    const maxX = Math.max(...placed.map((r) => r.x + r.w))
    const maxY = Math.max(...placed.map((r) => r.y + r.h))
    return { w: Math.max(1, maxX), h: Math.max(1, maxY), rects: placed }
  }

  let x = 0
  let y = 0
  let rowH = 0
  let w = 0
  for (const f of faces) {
    const uv = uvOf(f.part, f.face, slim)
    if (!uv) continue
    if (x > 0 && x + uv.w > maxW) { x = 0; y += rowH + 1; rowH = 0 }
    rects.push({ part: f.part, face: f.face, x, y, w: uv.w, h: uv.h })
    x += uv.w + 1
    rowH = Math.max(rowH, uv.h)
    w = Math.max(w, x - 1)
  }
  return { w: Math.max(1, w), h: Math.max(1, y + rowH), rects }
}

const hexToRgb = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [255, 255, 255]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 新皮肤的默认底色：和品牌粉一致，用户进编辑器可以马上改 */
const DEFAULT_BASE_COLOR = '#d64c86'

/** 只接受 #rrggbb，统一小写；脏数据一律返回 null，交给调用方回退 */
function normalizeHex(value: string | null | undefined): string | null {
  const s = String(value || '').trim()
  if (!/^#?[0-9a-f]{6}$/i.test(s)) return null
  return (s.startsWith('#') ? s : `#${s}`).toLowerCase()
}

/** 老皮肤没有 baseColor 时，用里层皮肤里最多的不透明色补一个，迁移只做一次 */
function dominantOpaqueColor(buf: Uint8ClampedArray, slim: boolean): string | null {
  const mask = baseFaceMask(slim)
  const freq = new Map<number, number>()
  for (let i = 0; i < buf.length; i += 4) {
    if (buf[i + 3] !== 255 || !mask[i / 4]) continue
    const key = (buf[i] << 16) | (buf[i + 1] << 8) | buf[i + 2]
    freq.set(key, (freq.get(key) || 0) + 1)
  }
  let best = -1
  let bestCount = 0
  for (const [key, count] of freq) {
    if (count > bestCount) { best = key; bestCount = count }
  }
  return best < 0 ? null : `#${best.toString(16).padStart(6, '0')}`
}

/** 这个部位有没有任何不透明像素（铺过底色也算，避免完成时反复提示） */
function partHasContent(buf: Uint8ClampedArray, part: string, slim: boolean): boolean {
  for (const f of FACES) {
    const uv = uvOf(part, f.key, slim)
    if (!uv) continue
    for (let y = 0; y < uv.h; y++) {
      for (let x = 0; x < uv.w; x++) {
        if (buf[((uv.v + y) * 64 + uv.u + x) * 4 + 3] > 0) return true
      }
    }
  }
  return false
}

/** 把 src 部位的每个面镜像复制到 dst：左右面互换，面内水平翻转 */
function mirrorPartBuffer(buf: Uint8ClampedArray, src: string, dst: string, slim: boolean): Uint8ClampedArray {
  const next = new Uint8ClampedArray(buf)
  for (const f of FACES) {
    const uv = uvOf(dst, f.key, slim)
    if (!uv) continue
    for (let y = 0; y < uv.h; y++) {
      for (let x = 0; x < uv.w; x++) {
        const i = ((uv.v + y) * 64 + uv.u + x) * 4
        next[i] = 0; next[i + 1] = 0; next[i + 2] = 0; next[i + 3] = 0
      }
    }
  }
  for (const f of FACES) {
    const from = uvOf(src, f.key, slim)
    const to = uvOf(dst, mirrorFaceKey(f.key), slim)
    if (!from || !to) continue
    // 左右侧面：只是换到对侧，面内 front↔back 不变，不翻转
    const flipU = f.key !== 'left' && f.key !== 'right'
    for (let y = 0; y < from.h; y++) {
      for (let x = 0; x < from.w; x++) {
        const si = ((from.v + y) * 64 + from.u + x) * 4
        const dx = to.u + (flipU ? to.w - 1 - x : x)
        const di = ((to.v + y) * 64 + dx) * 4
        next[di] = buf[si]; next[di + 1] = buf[si + 1]
        next[di + 2] = buf[si + 2]; next[di + 3] = buf[si + 3]
      }
    }
  }
  return next
}

/** 镜像复制底色层 */
function mirrorPartMask(mask: Uint8Array, src: string, dst: string, slim: boolean): Uint8Array {
  const next = new Uint8Array(mask)
  for (const f of FACES) {
    const to = uvOf(dst, f.key, slim)
    if (!to) continue
    for (let y = 0; y < to.h; y++) for (let x = 0; x < to.w; x++) next[(to.v + y) * 64 + to.u + x] = 0
  }
  for (const f of FACES) {
    const from = uvOf(src, f.key, slim)
    const to = uvOf(dst, mirrorFaceKey(f.key), slim)
    if (!from || !to) continue
    const flipU = f.key !== 'left' && f.key !== 'right'
    for (let y = 0; y < from.h; y++) {
      for (let x = 0; x < from.w; x++) {
        const sx = from.u + x
        const dx = to.u + (flipU ? to.w - 1 - x : x)
        next[(to.v + y) * 64 + dx] = mask[(from.v + y) * 64 + sx]
      }
    }
  }
  return next
}

/** 当前部位里不属于底色的不透明像素数量 */
function countPartPainted(buf: Uint8ClampedArray, part: string, baseColor: string, slim: boolean, baseMask?: Uint8Array): number {
  const [br, bg, bb] = hexToRgb(baseColor)
  let n = 0
  for (const f of FACES) {
    const uv = uvOf(part, f.key, slim)
    if (!uv) continue
    for (let y = 0; y < uv.h; y++) {
      for (let x = 0; x < uv.w; x++) {
        const i = ((uv.v + y) * 64 + uv.u + x) * 4
        if (buf[i + 3] === 0) continue
        const baseHere = baseMask ? baseMask[(uv.v + y) * 64 + uv.u + x] === 1 : false
        if (baseHere && buf[i] === br && buf[i + 1] === bg && buf[i + 2] === bb) continue
        n++
      }
    }
  }
  return n
}

/** 把 64×64 的像素画成 dataURL，供 CSS 当背景用 */
function texToUrl(buf: Uint8ClampedArray): string {
  const cv = document.createElement('canvas')
  cv.width = 64
  cv.height = 64
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(64, 64)
  img.data.set(buf)
  ctx.putImageData(img, 0, 0)
  return cv.toDataURL('image/png')
}

/** 单个面的像素画布：把贴图里这块放大，铅笔直接改像素 */
function FaceCanvas(props: {
  skinId: string
  part: string
  face: FaceKey
  buf: Uint8ClampedArray
  penColor: string
  baseColor: string
  tool: Tool
  zoom: number
  onPickColor?: (hex: string) => void
  onStrokeStart: () => void
  onChange: (next: Uint8ClampedArray) => void
  onCommit: (next: Uint8ClampedArray) => void
}) {
  const uv = UV_MAP[props.part]?.[props.face]
  const ZOOM = props.zoom
  const ref = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = ref.current
    if (!cv || !uv) return
    const r = cv.getBoundingClientRect()
    const px = Math.floor(((e.clientX - r.left) / r.width) * uv.w)
    const py = Math.floor(((e.clientY - r.top) / r.height) * uv.h)
    if (px < 0 || py < 0 || px >= uv.w || py >= uv.h) return
    const i = ((uv.v + py) * 64 + (uv.u + px)) * 4
    if (props.tool === 'pick') {
      const hex = '#' + [props.buf[i], props.buf[i + 1], props.buf[i + 2]]
        .map((n) => n.toString(16).padStart(2, '0')).join('')
      props.onPickColor?.(hex)
      return
    }
    if (props.tool === 'bucket') {
      props.onChange(floodFill(props.buf, uv, px, py, props.tool === 'eraser' ? null : hexToRgb(props.penColor) as [number, number, number]))
      return
    }
    const next = new Uint8ClampedArray(props.buf)
    const [r8, g8, b8] = hexToRgb(props.penColor)
    if (props.tool === 'eraser') {
      if (props.buf[i + 3] === 0) return
      next[i] = 0; next[i + 1] = 0; next[i + 2] = 0; next[i + 3] = 0
    } else {
      next[i] = r8; next[i + 1] = g8; next[i + 2] = b8; next[i + 3] = 255
    }
    props.onChange(next)
  }

  // 把这块像素画到画布上（未选中之外的地方留空）
  useEffect(() => {
    const cv = ref.current
    if (!cv || !uv) return
    const ctx = cv.getContext('2d')!
    cv.width = uv.w
    cv.height = uv.h
    const img = ctx.createImageData(uv.w, uv.h)
    for (let y = 0; y < uv.h; y++) {
      for (let x = 0; x < uv.w; x++) {
        const src = ((uv.v + y) * 64 + (uv.u + x)) * 4
        const dst = (y * uv.w + x) * 4
        img.data[dst] = props.buf[src]
        img.data[dst + 1] = props.buf[src + 1]
        img.data[dst + 2] = props.buf[src + 2]
        img.data[dst + 3] = props.buf[src + 3]
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [props.buf, uv])

  if (!uv) return null
  return (
    <div className="face-canvas-wrap">
      <canvas
        ref={ref}
        className="face-canvas"
        style={{ width: uv.w * ZOOM, height: uv.h * ZOOM }}
        onPointerDown={(e) => {
          drawing.current = true
          props.onStrokeStart()
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
          paint(e)
        }}
        onPointerMove={(e) => { if (drawing.current) paint(e) }}
        onPointerUp={() => { drawing.current = false; props.onCommit(props.buf) }}
        onPointerLeave={() => { if (drawing.current) { drawing.current = false; props.onCommit(props.buf) } }}
      />
      <div
        className="pixel-grid"
        style={{ width: uv.w * ZOOM, height: uv.h * ZOOM, ['--z' as any]: `${ZOOM}px` }}
      />
      <div className="face-canvas-meta">{uv.w} × {uv.h} 像素 · 1 格 = 1 像素</div>
    </div>
  )
}

/** 朝向画布：把同朝向的几块拼成一张，落笔自动换算到对应面 */
function OrientedCanvas(props: {
  def: CanvasDef
  slim: boolean
  buf: Uint8ClampedArray
  penColor: string
  baseColor: string
  tool: Tool
  zoom: number
  onPickColor?: (hex: string) => void
  onStrokeStart: () => void
  onChange: (next: Uint8ClampedArray) => void
  onCommit: (next: Uint8ClampedArray) => void
  onPickRect?: (part: string, face: FaceKey) => void
}) {
  const ZOOM = props.zoom
  const ref = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)
  const moved = useRef(false)
  const latest = useRef(props.buf)
  latest.current = props.buf

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = ref.current
    if (!cv) return
    const r = cv.getBoundingClientRect()
    const px = Math.floor(((e.clientX - r.left) / r.width) * props.def.w)
    const py = Math.floor(((e.clientY - r.top) / r.height) * props.def.h)
    const rect = props.def.rects.find(
      (rc) => px >= rc.x && px < rc.x + rc.w && py >= rc.y && py < rc.y + rc.h,
    )
    if (!rect) return
    const uv = uvOf(rect.part, rect.face, props.slim)
    if (!uv) return
    const lx = px - rect.x
    const ly = py - rect.y
    const i = ((uv.v + ly) * 64 + (uv.u + lx)) * 4
    if (props.tool === 'pick') {
      const hex = '#' + [props.buf[i], props.buf[i + 1], props.buf[i + 2]]
        .map((n) => n.toString(16).padStart(2, '0')).join('')
      props.onPickColor?.(hex)
      return
    }
    if (props.tool === 'bucket') {
      const filled = floodFill(props.buf, uv, lx, ly, hexToRgb(props.penColor) as [number, number, number])
      latest.current = filled
      props.onChange(filled)
      return
    }
    const next = new Uint8ClampedArray(props.buf)
    const [r8, g8, b8] = hexToRgb(props.penColor)
    if (props.tool === 'eraser') {
      // 橡皮永远擦成透明，不会凭空铺出底色
      if (props.buf[i + 3] === 0) return
      next[i] = 0; next[i + 1] = 0; next[i + 2] = 0; next[i + 3] = 0
    } else {
      next[i] = r8; next[i + 1] = g8; next[i + 2] = b8; next[i + 3] = 255
    }
    latest.current = next
    props.onChange(next)
  }

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    cv.width = props.def.w
    cv.height = props.def.h
    const ctx = cv.getContext('2d')!
    ctx.clearRect(0, 0, cv.width, cv.height)
    for (const rc of props.def.rects) {
      const uv = uvOf(rc.part, rc.face, props.slim)
      if (!uv) continue
      const tmp = document.createElement('canvas')
      tmp.width = uv.w
      tmp.height = uv.h
      const tctx = tmp.getContext('2d')!
      const img = tctx.createImageData(uv.w, uv.h)
      for (let y = 0; y < uv.h; y++) {
        for (let x = 0; x < uv.w; x++) {
          const src = ((uv.v + y) * 64 + (uv.u + x)) * 4
          const dst = (y * uv.w + x) * 4
          img.data[dst] = props.buf[src]
          img.data[dst + 1] = props.buf[src + 1]
          img.data[dst + 2] = props.buf[src + 2]
          img.data[dst + 3] = props.buf[src + 3]
        }
      }
      tctx.putImageData(img, 0, 0)
      ctx.drawImage(tmp, rc.x, rc.y)
    }
  }, [props.buf, props.def, props.slim])

  return (
    <div className="face-canvas-wrap">
      <div className="oriented" style={{ width: props.def.w * ZOOM, height: props.def.h * ZOOM }}>
        <canvas
          ref={ref}
          className="face-canvas"
          style={{ width: props.def.w * ZOOM, height: props.def.h * ZOOM }}
          onPointerDown={(e) => {
            drawing.current = true
            moved.current = false
            props.onStrokeStart()
            try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
            paint(e)
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return
            if (!moved.current) moved.current = true
            paint(e)
          }}
          onPointerUp={(e) => {
            if (!drawing.current) return
            drawing.current = false
            props.onCommit(latest.current)
          }}
          onPointerLeave={() => { if (drawing.current) { drawing.current = false; props.onCommit(latest.current) } }}
        />
        <div
          className="pixel-grid"
          style={{ width: props.def.w * ZOOM, height: props.def.h * ZOOM, ['--z' as any]: `${ZOOM}px` }}
        />
        {props.def.rects.map((rc) => {
          const uv = uvOf(rc.part, rc.face, props.slim)
          if (!uv) return null
          return (
            <div
              key={`${rc.part}-${rc.face}-${rc.x}-${rc.y}`}
              className="oriented-rect"
              style={{
                left: rc.x * ZOOM,
                top: rc.y * ZOOM,
                width: rc.w * ZOOM,
                height: rc.h * ZOOM,
              }}
              onClick={() => props.onPickRect?.(rc.part, rc.face)}
              title={`${rc.part} · ${rc.face}`}
            />
          )
        })}
      </div>
      <div className="face-canvas-meta">
        {props.def.w} × {props.def.h} 像素 · 共 {props.def.rects.length} 个面
      </div>
    </div>
  )
}

/** 画布规划：在模型上点面来组画布，必须做这一步 */
function CanvasPlanner(props: {
  skin: Skin
  onBack: () => void
  onDone: (list: SkinCanvas[]) => void
}) {
  const slim = props.skin.model === 'slim'
  const parts = partsOf(slim)
  const [list, setList] = useState<SkinCanvas[]>(props.skin.canvases || [])
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rot, setRot] = useState({ x: -4, y: -18 })
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  const owner = new Map<string, SkinCanvas>()
  for (const c of list) for (const f of c.faces) owner.set(faceKeyOf(f), c)

  const marks: Record<string, 'picked' | 'taken'> = {}
  for (const [k, c] of owner) marks[k] = 'taken'
  for (const k of picked) marks[k] = 'picked'

  const toggle = (part: string, face: FaceKey) => {
    const k = `${part}:${face}`
    if (owner.has(k)) {
      setError(`这个面已经属于「${owner.get(k)!.name}」`)
      return
    }
    if (picked.includes(k)) {
      setPicked((prev) => prev.filter((x) => x !== k))
      setError(null)
      return
    }
    if (picked.length) {
      const parsed = picked.map((x) => { const [p, f] = x.split(':'); return { part: p, face: f as FaceKey } })
      // 同一张画布只能放同一朝向的面
      if (parsed.some((x) => x.face !== face)) {
        setError('一张画布只能放同一朝向的面')
        return
      }
      // 在这张视图里，矩形挨着（边或角）就算相邻
      const touching = parsed.some((x) => viewTouching(x.part, part, face, slim))
      if (!touching) {
        setError('只能选和已选的面挨着的面')
        return
      }
    }
    setError(null)
    setPicked((prev) => [...prev, k])
  }

  const createCanvas = () => {
    setError(null)
    if (!picked.length) { setError('先在模型上点几个面'); return }
    const label = name.trim() || `画布 ${list.length + 1}`
    if (list.some((c) => c.name === label)) { setError('这个名字已经有了'); return }
    const faces = picked.map((k) => {
      const [part, face] = k.split(':')
      return { part, face: face as FaceKey }
    })
    setList((prev) => [...prev, { id: `c${Date.now()}`, name: label, faces }])
    setPicked([])
    setName('')
  }

  const autoSplit = () => {
    const key = `c${Date.now()}`
    props.onDone(ALL_FACES.map((f, i) => ({
      id: `${key}-${i}`,
      name: `${PART_LABEL[f.part]}${FACE_LABEL[f.face]}`,
      faces: [f],
    })))
  }

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, moved: false }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    const dy = e.clientY - drag.current.y
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.current.moved = true
    if (drag.current.moved) {
      drag.current.x = e.clientX
      drag.current.y = e.clientY
      setRot((r) => ({ x: Math.max(-80, Math.min(80, r.x - dy * 0.4)), y: r.y + dx * 0.4 }))
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.moved) return
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.face') as HTMLElement | null
    const part = hit?.dataset.part
    const face = hit?.dataset.face as FaceKey | undefined
    if (part && face) toggle(part, face)
  }

  return (
    <div className="editor">
      <header className="bar">
        <button className="back" onClick={props.onBack}>← 返回</button>
        <div className="spacer" />
        <span className="hint">{props.skin.name} · {slim ? '纤细（Alex）' : '经典（Steve）'}</span>
      </header>

      <div className="planner">
        <div className="planner-head">
          <h1>在模型上挑面，组成画布</h1>
          <p>一张画布只能放<b>同一朝向</b>、而且<b>互相挨着</b>的面。先点一个起手，再点它旁边的。<b>粉色</b>是这次选中的，<b>灰色</b>是别的画布已经占了的。</p>
        </div>

        <div className="planner-body">
          <div
            className="pick-scene"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={(e) => {
              setRot((r) => ({
                x: Math.max(-80, Math.min(80, r.x + e.deltaY * 0.25)),
                y: r.y - e.deltaX * 0.25,
              }))
            }}
          >
            <div className="pick-model" style={{ width: 16 * UNIT, height: 32 * UNIT, transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }}>
              {parts.map((b) => (
                <PartBox
                  key={b.id}
                  box={b}
                  picked={null}
                  editing={null}
                  spread={false}
                  color="#f3f4f6"
                  marks={marks}
                />
              ))}
            </div>
            <div className="pick-tip">拖动转动 · 点面选中 · 双指也可滑动</div>
          </div>

          <aside className="planner-side">
            <div className="new-canvas">
              <label>
                画布名字
                <input value={name} placeholder={`画布 ${list.length + 1}`} onChange={(e) => setName(e.target.value)} />
              </label>
              <p className="picked-list">
                已选 {picked.length} 个面
                {picked.length ? '：' + picked.map((k) => `${PART_LABEL[k.split(':')[0]]}${FACE_LABEL[k.split(':')[1] as FaceKey]}`).join('、') : ''}
              </p>
              {error && <p className="err">{error}</p>}
              <button className="primary" onClick={createCanvas}>新建画布</button>
            </div>

            <div className="canvas-list">
              {list.length === 0 && <p className="lead">还没有画布。在模型上点几个面，再点「新建画布」。</p>}
              {list.map((c) => (
                <div key={c.id} className="canvas-item">
                  <div>
                    <strong>{c.name}</strong>
                    <span>{c.faces.map((f) => `${PART_LABEL[f.part]}${FACE_LABEL[f.face]}`).join('、')}</span>
                  </div>
                  <button className="mini" title="删除这张画布" onClick={() => setList((prev) => prev.filter((x) => x.id !== c.id))}>✕</button>
                </div>
              ))}
            </div>
          </aside>
        </div>

        <div className="planner-actions">
          <button className="skip" onClick={autoSplit}>跳过，每个面一张画布</button>
          <span style={{ flex: 1 }} />
          <button
            className="primary"
            disabled={!list.length}
            onClick={() => {
              const used = new Set<string>()
              for (const c of list) for (const f of c.faces) used.add(`${f.part}:${f.face}`)
              const rest = ALL_FACES.filter((f) => !used.has(`${f.part}:${f.face}`))
              const extra = rest.map((f, i) => ({
                id: `c${Date.now()}-${i}`,
                name: `${PART_LABEL[f.part]}${FACE_LABEL[f.face]}`,
                faces: [f],
              }))
              props.onDone([...list, ...extra])
            }}
          >
            开始画（{list.length} 张）
          </button>
        </div>
      </div>
    </div>
  )
}

/** 只读的模型预览：用在选主色调那一步 */
function ModelPreview(props: { color: string; slim?: boolean }) {
  return (
    <div className="model-preview">
      <div
        className="model"
        style={{
          width: 16 * UNIT,
          height: 32 * UNIT,
          transform: 'rotateX(-6deg) rotateY(-22deg)',
        }}
      >
        {partsOf(Boolean(props.slim)).map((b) => (
          <PartBox key={b.id} box={b} picked={null} editing={null} spread={false} color={props.color} />
        ))}
      </div>
    </div>
  )
}

/** 长按才触发，和 worlDrop 删除世界的手感一致 */
function HoldButton(props: { label: string; title?: string; onComplete: () => void }) {
  const [holding, setHolding] = useState(false)
  const [full, setFull] = useState(false)
  const timer = useRef<number | null>(null)
  const done = useRef<number | null>(null)
  const clear = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (done.current) { clearTimeout(done.current); done.current = null }
  }
  useEffect(() => () => clear(), [])
  return (
    <button
      className={`hold-btn ${holding ? 'holding' : ''} ${full ? 'full' : ''}`}
      title={props.title}
      onPointerDown={(e) => {
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
        setHolding(true)
        timer.current = window.setTimeout(() => setFull(true), 1300)
        done.current = window.setTimeout(() => { setHolding(false); setFull(false); props.onComplete() }, 1600)
      }}
      onPointerUp={() => { clear(); setHolding(false); setFull(false) }}
      onPointerLeave={() => { clear(); setHolding(false); setFull(false) }}
    >
      <span className="hold-fill" />
      <span className="hold-text">{props.label}</span>
    </button>
  )
}

/** 导出前的 3D 试穿预览：站立 / 跑动 */
function PosePreview(props: { texUrl: string | null; baseColor: string; slim: boolean; pose: 'stand' | 'run' }) {
  const parts = partsOf(props.slim)
  const running = props.pose === 'run'
  // 跑动：一只手臂/腿在前，另一只在后；用 depth 错位而不是把四肢在屏幕上叉开
  // 参考原版跑步循环：手臂与对侧腿反向摆；静态预览取中段，
  // 手臂只保留很小的 depth 错位，避免脱离身体，也避免摆成 T 字。
  const shifts: Record<string, number> = running
    ? { armL: 6, armR: -6, legL: -10, legR: 10 }
    : {}
  const swings: Record<string, number> = running
    ? { armL: 40, armR: -40, legL: -48, legR: 48 }
    : {}
  return (
    <div className={`pose-stage ${props.pose}`}>
      <div className="pose-scale">
        <div
          className="pose-model"
          style={{
            width: 16 * UNIT,
            height: 32 * UNIT,
            transform: running ? 'rotateX(-10deg) rotateY(-45deg)' : 'rotateX(-4deg) rotateY(-20deg)',
          }}
        >
        {parts.map((b) => (
          <PartBox
            key={b.id}
            box={b}
            picked={null}
            editing={null}
            spread={false}
            color={props.baseColor}
            texUrl={props.texUrl}
            slim={props.slim}
            backdrop="#f2e7ed"
            swing={swings[b.id] || 0}
            shiftZ={shifts[b.id] || 0}
            pivot={b.id.startsWith('arm') || b.id.startsWith('leg') ? '50% 6%' : '50% 50%'}
          />
          ))}
        </div>
      </div>
    </div>
  )
}

function SkinEditor(props: { skin: Skin; onClose: () => void }) {
  const slim = props.skin.model === 'slim'
  const PARTS = partsOf(slim)
  const HOME = { x: -4, y: -18 }
  const VIEW: Record<FaceKey, { x: number; y: number }> = {
    front: { x: -4, y: -18 },
    back: { x: -4, y: 162 },
    left: { x: -4, y: 90 },
    right: { x: -4, y: -90 },
    top: { x: -62, y: -18 },
    bottom: { x: 62, y: -18 },
  }
  const SOFT: Record<FaceKey, { x: number; y: number }> = {
    front: { x: -10, y: -28 },
    back: { x: -10, y: 152 },
    left: { x: -12, y: 56 },
    right: { x: -12, y: -56 },
    top: { x: -50, y: -28 },
    bottom: { x: 50, y: -28 },
  }
  // 部位模型默认正视：头是正方形、躯干 8×12、手臂 4×12，严格按真实比例
  // 想看立体效果点「转动」，转动时不再用透视，侧面不会被透视压成怪比例
  const PART_HOME = { x: -35.264, y: -45 }
  const PART_VIEW: Record<FaceKey, { x: number; y: number }> = {
    front: { x: 0, y: 0 },
    back: { x: 0, y: 180 },
    // 不用正好 90°：正好侧面时 CSS 3D 会退化成一条边，看起来像被压扁的长方形
    left: { x: 0, y: 80 },
    right: { x: 0, y: -80 },
    top: { x: -80, y: 0 },
    bottom: { x: 80, y: 0 },
  }

  const [baseColor, setBaseColor] = useState<string>(normalizeHex(props.skin.baseColor) || DEFAULT_BASE_COLOR)
  const [baseMask, setBaseMaskState] = useState<Uint8Array>(() => emptyBaseMask())
  const baseMaskRef = useRef<Uint8Array>(baseMask)
  const setBaseMask = (next: Uint8Array) => {
    baseMaskRef.current = next
    setBaseMaskState(next)
  }
  const [status, setStatus] = useState('')
  const [texBuf, setTexBuf] = useState<Uint8ClampedArray | null>(null)
  const [texUrl, setTexUrl] = useState<string | null>(null)
  const texRef = useRef<Uint8ClampedArray | null>(null)
  const [penColor, setPenColor] = useState<string>('#2b2f36')
  const [penFollowsBase, setPenFollowsBase] = useState(false)
  const [tool, setTool] = useState<Tool>('pen')
  const [selected, setSelected] = useState<{ part: string; face: FaceKey }>({ part: 'head', face: 'front' })
  const [rot, setRot] = useState(HOME)
  const [exploded, setExploded] = useState(false)
  const [partRot, setPartRot] = useState(PART_HOME)
  const [orbit, setOrbit] = useState(false)
  const [finishAsk, setFinishAsk] = useState<
    { kind: 'empty'; part: string } | { kind: 'mirror'; part: string; target: string } | null
  >(null)
  const [completed, setCompleted] = useState<Set<string>>(() => new Set())
  const [baseFillAsk, setBaseFillAsk] = useState<{ part: string } | null>(null)
  const [exportAsk, setExportAsk] = useState(false)
  const history = useRef<{ past: Snapshot[]; future: Snapshot[] }>({ past: [], future: [] })
  const painting = useRef<{ part: string; face: FaceKey; lastX: number; lastY: number; erase: boolean; started: boolean } | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const partDrag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const sceneRef = useRef<HTMLDivElement | null>(null)
  const partStageRef = useRef<HTMLDivElement | null>(null)

  /** 贴图只有一个写入口：state、ref、预览 URL 一起更新 */
  const applyTex = (next: Uint8ClampedArray) => {
    texRef.current = next
    setTexBuf(next)
    setTexUrl(texToUrl(next))
  }
  const saveTex = (buf: Uint8ClampedArray) =>
    window.sd.skins.saveTexture({ id: props.skin.id, dataUrl: texToUrl(buf) }).catch(() => {})

  const snapshot = (): Snapshot | null => {
    const cur = texRef.current || texBuf
    return cur ? { buf: new Uint8ClampedArray(cur), baseColor, baseMask: new Uint8Array(baseMaskRef.current) } : null
  }

  const pushHistory = () => {
    const cur = snapshot()
    if (!cur) return
    history.current.past.push(cur)
    if (history.current.past.length > 40) history.current.past.shift()
    history.current.future = []
  }

  const restoreSnapshot = async (snap: Snapshot) => {
    applyTex(snap.buf)
    setBaseColor(snap.baseColor)
    setBaseMask(new Uint8Array(snap.baseMask))
    await saveTex(snap.buf)
    await window.sd.skins.update({
      id: props.skin.id,
      patch: { baseColor: snap.baseColor, baseMask: encodeBaseMask(snap.baseMask) },
    }).catch(() => {})
  }

  const commitBaseColor = async (value: string) => {
    const hex = normalizeHex(value)
    if (!hex || hex === baseColor) return
    const [or, og, ob] = hexToRgb(baseColor)
    const [nr, ng, nb] = hexToRgb(hex)
    const cur = texRef.current
    const next = cur ? new Uint8ClampedArray(cur) : null
    let recolored = 0
    if (next) {
      for (let i = 0; i < next.length; i += 4) {
        const p = i / 4
        if (baseMaskRef.current[p] && next[i + 3] === 255 && next[i] === or && next[i + 1] === og && next[i + 2] === ob) {
          next[i] = nr; next[i + 1] = ng; next[i + 2] = nb
          recolored++
        }
      }
    }
    pushHistory()
    setBaseColor(hex)
    if (next && recolored) {
      applyTex(next)
      await saveTex(next)
    }
    await window.sd.skins.update({ id: props.skin.id, patch: { baseColor: hex } }).catch(() => {})
    setStatus(recolored
      ? `底色改为 ${hex.toUpperCase()}，重染了 ${recolored} 个像素`
      : `底色改为 ${hex.toUpperCase()}`)
  }

  // 贴图一变就自动存盘
  useEffect(() => {
    if (!texBuf) return
    const t = window.setTimeout(() => { void saveTex(texBuf) }, 250)
    return () => window.clearTimeout(t)
  }, [texBuf, props.skin.id])

  const exportPng = async () => {
    const cur = texRef.current
    if (!cur) { setStatus('贴图还没准备好，等一下再点'); return }
    try {
      const r = await window.sd.skins.exportPng({
        dataUrl: texToUrl(cur),
        defaultName: `${props.skin.name || 'skin'}.png`,
      })
      if (!r?.canceled) setStatus(`已导出：${r.path}`)
    } catch (e: any) {
      setStatus(`导出失败：${e.message || e}`)
    }
  }

  const importPng = async () => {
    try {
      const r = await window.sd.skins.importPng()
      if (!r || r.canceled) return
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image()
        im.onload = () => res(im)
        im.onerror = () => rej(new Error('图片读不出来'))
        im.src = r.dataUrl
      })
      if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) {
        setStatus(`尺寸不对：${img.width}×${img.height}，需要 64×64`)
        return
      }
      const cv = document.createElement('canvas')
      cv.width = 64
      cv.height = 64
      const ctx = cv.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const data = ctx.getImageData(0, 0, 64, 64)
      let next = new Uint8ClampedArray(data.data)
      const derived = dominantOpaqueColor(next, slim) || baseColor
      const repaired = repairOuterBase(next, derived, slim)
      if (repaired.cleared) next = repaired.buf
      pushHistory()
      const importedMask = emptyBaseMask()
      applyTex(next)
      setBaseColor(derived)
      setBaseMask(importedMask)
      await saveTex(next)
      await window.sd.skins.update({
        id: props.skin.id,
        patch: { baseColor: derived, baseMask: encodeBaseMask(importedMask) },
      }).catch(() => {})
      setStatus(`已导入，底色取 ${derived.toUpperCase()}${repaired.cleared ? `，清掉外层 ${repaired.cleared} 个像素` : ''}`)
    } catch (e: any) {
      setStatus(`导入失败：${e.message || e}`)
    }
  }

  const undo = () => {
    const h = history.current
    const prev = h.past.pop()
    if (!prev || !texRef.current) return
    const cur = snapshot()
    if (cur) h.future.push(cur)
    void restoreSnapshot(prev)
  }

  const redo = () => {
    const h = history.current
    const next = h.future.pop()
    if (!next || !texRef.current) return
    const cur = snapshot()
    if (cur) h.past.push(cur)
    void restoreSnapshot(next)
  }

  const selectPart = (part: string) => {
    painting.current = null
    setOrbit(false)
    setSelected({ part, face: 'front' })
    setPartRot(PART_HOME)
  }

  /** 把指针位置换算成某个面里的像素坐标；offsetX 在 CSS 3D 变换下仍是面内坐标 */
  const facePoint = (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => {
    const uv = uvOf(part, face, slim)
    if (!uv) return null
    const w = uv.w * UNIT
    const h = uv.h * UNIT
    const lx = Math.floor(((e.nativeEvent.offsetX) / w) * uv.w)
    const ly = Math.floor(((e.nativeEvent.offsetY) / h) * uv.h)
    if (lx < 0 || ly < 0 || lx >= uv.w || ly >= uv.h) return null
    return { uv, lx, ly, i: ((uv.v + ly) * 64 + uv.u + lx) * 4 }
  }

  const setPixel = (
    buf: Uint8ClampedArray,
    uv: { u: number; v: number; w: number; h: number },
    x: number,
    y: number,
    color: [number, number, number] | null,
    erase: boolean,
    baseRgb: [number, number, number],
    baseMask: Uint8Array,
  ) => {
    const i = ((uv.v + y) * 64 + uv.u + x) * 4
    if (erase) {
      if (buf[i + 3] === 0) return false
      const p = (uv.v + y) * 64 + uv.u + x
      if (baseMask[p]) {
        // 有底色：笔划擦掉，露出底色；底色本身不擦
        if (buf[i] === baseRgb[0] && buf[i + 1] === baseRgb[1] && buf[i + 2] === baseRgb[2] && buf[i + 3] === 255) return false
        buf[i] = baseRgb[0]; buf[i + 1] = baseRgb[1]; buf[i + 2] = baseRgb[2]; buf[i + 3] = 255
        return true
      }
      // 没铺过底色：直接透明
      buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = 0
      return true
    }
    if (color) {
      buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2]; buf[i + 3] = 255
    } else {
      buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = 0
    }
    return true
  }

  const paintLine = (
    buf: Uint8ClampedArray,
    uv: { u: number; v: number; w: number; h: number },
    x0: number, y0: number, x1: number, y1: number,
    color: [number, number, number] | null,
    erase: boolean,
    baseRgb: [number, number, number],
    baseMask: Uint8Array,
  ) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    let changed = false
    for (let s = 0; s <= steps; s++) {
      const x = steps === 0 ? x0 : Math.round(x0 + ((x1 - x0) * s) / steps)
      const y = steps === 0 ? y0 : Math.round(y0 + ((y1 - y0) * s) / steps)
      if (setPixel(buf, uv, x, y, color, erase, baseRgb, baseMask)) changed = true
    }
    return changed
  }

  const onFaceDown = (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => {
    // 转动模式或右键：让事件冒泡给 stage，用来转模型
    if (orbit || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const buf = texRef.current
    if (!buf) return
    const already = selected.part === part && selected.face === face
    setSelected({ part, face })
    // 点哪个面就转到那个面的安全正视角度，避免正好 90° 的退化长方形
    setPartRot(PART_VIEW[face])
    const pt = facePoint(part, face, e)
    if (!pt) return
    const { uv, lx, ly, i } = pt

    if (tool === 'pick') {
      if (buf[i + 3] === 0) return
      const hex = '#' + [buf[i], buf[i + 1], buf[i + 2]].map((n) => n.toString(16).padStart(2, '0')).join('')
      setPenColor(hex)
      setPenFollowsBase(false)
      setStatus(`取色 ${hex.toUpperCase()}`)
      return
    }
    if (tool === 'bucket') {
      const filled = floodFill(buf, uv, lx, ly, hexToRgb(penColor) as [number, number, number])
      pushHistory()
      applyTex(filled)
      void saveTex(filled)
      return
    }
    if (tool === 'eraser') {
      if (buf[i + 3] === 0) return
      const baseRgb = hexToRgb(baseColor) as [number, number, number]
      const p = (uv.v + ly) * 64 + uv.u + lx
      const hasBase = baseMaskRef.current[p] === 1
      const baseVisible = hasBase && buf[i] === baseRgb[0] && buf[i + 1] === baseRgb[1] && buf[i + 2] === baseRgb[2] && buf[i + 3] === 255
      if (baseVisible) {
        setStatus('这里是底色，橡皮只擦笔划')
        return
      }
      pushHistory()
      const next = new Uint8ClampedArray(buf)
      setPixel(next, uv, lx, ly, null, true, baseRgb, baseMaskRef.current)
      applyTex(next)
      setStatus(hasBase ? '已露出底色' : '已擦成透明')
      painting.current = { part, face, lastX: lx, lastY: ly, erase: true, started: true }
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
      return
    }

    // 画笔：单击只选面，不落笔；拖动才画
    setStatus(already
      ? '拖动开始画'
      : `已选中：${PART_LABEL[part]} · ${FACE_LABEL[face]}，拖动开始画`)
    painting.current = { part, face, lastX: lx, lastY: ly, erase: false, started: false }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  }

  const onFaceMove = (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => {
    const p = painting.current
    if (!p || p.part !== part || p.face !== face) return
    const cur = texRef.current
    if (!cur) return
    const pt = facePoint(part, face, e)
    if (!pt) return
    if (pt.lx === p.lastX && pt.ly === p.lastY) return
    const next = new Uint8ClampedArray(cur)
    const color = p.erase ? null : (hexToRgb(penColor) as [number, number, number])
    const baseRgb = hexToRgb(baseColor) as [number, number, number]
    if (!p.started) {
      // 第一次离开起点像素：补一次历史，然后从起点画到当前位置
      pushHistory()
      p.started = true
    }
    if (paintLine(next, pt.uv, p.lastX, p.lastY, pt.lx, pt.ly, color, p.erase, baseRgb, baseMaskRef.current)) {
      applyTex(next)
      p.lastX = pt.lx
      p.lastY = pt.ly
    }
  }

  const onFaceUp = () => {
    const p = painting.current
    if (!p) return
    painting.current = null
    if (p.started && texRef.current) void saveTex(texRef.current)
  }

  const applyBaseFill = (scope: 'part' | 'all') => {
    const cur = texRef.current
    if (!cur) return
    const [r, g, b] = hexToRgb(baseColor)
    const repaired = repairOuterBase(cur, baseColor, slim)
    const next = new Uint8ClampedArray(repaired.buf)
    const nextMask = new Uint8Array(baseMaskRef.current)
    let filled = 0
    const fillPartFaces = (part: string) => {
      for (const f of FACES) {
        const uv = uvOf(part, f.key, slim)
        if (!uv) continue
        for (let y = 0; y < uv.h; y++) {
          for (let x = 0; x < uv.w; x++) {
            const i = ((uv.v + y) * 64 + uv.u + x) * 4
            if (next[i + 3] === 0) {
              next[i] = r; next[i + 1] = g; next[i + 2] = b; next[i + 3] = 255
              nextMask[(uv.v + y) * 64 + uv.u + x] = 1
              filled++
            }
          }
        }
      }
    }
    if (scope === 'all') {
      for (const p of PARTS) fillPartFaces(p.id)
    } else {
      fillPartFaces(selected.part)
    }
    if (filled === 0 && repaired.cleared === 0) {
      setStatus(scope === 'all' ? '全身没有空像素，不用补' : '这个部位没有空像素，不用补')
      return
    }
    const outerRepair = repairOuterBase(next, baseColor, slim)
    if (outerRepair.cleared) {
      for (let i = 0; i < nextMask.length; i++) {
        if (next[i * 4 + 3] === 0) nextMask[i] = 0
      }
    }
    pushHistory()
    applyTex(next)
    setBaseMask(nextMask)
    void saveTex(next)
    void window.sd.skins.update({ id: props.skin.id, patch: { baseMask: encodeBaseMask(nextMask) } }).catch(() => {})
    const bits = []
    if (filled) bits.push(`补了 ${filled} 个像素`)
    if (repaired.cleared) bits.push(`清掉外层 ${repaired.cleared} 个像素`)
    setStatus(scope === 'all'
      ? `已给全身铺上底色，${bits.join('，')}`
      : `已铺满${PART_LABEL[selected.part]}的底色，${bits.join('，')}`)
  }

  const fillPart = () => {
    const cur = texRef.current
    if (!cur) return
    const blank = !PARTS.some((p) => partHasContent(cur, p.id, slim))
    if (blank) {
      setBaseFillAsk({ part: selected.part })
      return
    }
    applyBaseFill('part')
  }

  const completePart = (part: string) => {
    setCompleted((prev) => {
      const next = new Set(prev)
      next.add(part)
      return next
    })
    const idx = PART_IDS.indexOf(part as typeof PART_IDS[number])
    const next = PART_IDS[idx + 1]
    if (next) {
      setOrbit(false)
      setSelected({ part: next, face: 'front' })
      setPartRot(PART_HOME)
      setStatus(`已完成${PART_LABEL[part]}，接着编辑${PART_LABEL[next]}`)
    } else {
      setStatus(`已完成${PART_LABEL[part]}，所有部位都过了一遍`)
    }
  }

  const finishPart = () => {
    const cur = texRef.current
    if (!cur) return
    const part = selected.part
    if (!partHasContent(cur, part, slim)) {
      setFinishAsk({ kind: 'empty', part })
      return
    }
    const target = MIRROR_PART[part]
    if (target && !partHasContent(cur, target, slim)) {
      setFinishAsk({ kind: 'mirror', part, target })
      return
    }
    completePart(part)
  }

  const copyToMirror = () => {
    if (!finishAsk || finishAsk.kind !== 'mirror') return
    const cur = texRef.current
    if (!cur) return
    const { part, target } = finishAsk
    pushHistory()
    const next = mirrorPartBuffer(cur, part, target, slim)
    const nextMask = mirrorPartMask(baseMaskRef.current, part, target, slim)
    applyTex(next)
    setBaseMask(nextMask)
    void saveTex(next)
    void window.sd.skins.update({ id: props.skin.id, patch: { baseMask: encodeBaseMask(nextMask) } }).catch(() => {})
    setCompleted((prev) => {
      const n = new Set(prev)
      n.add(part); n.add(target)
      return n
    })
    setFinishAsk(null)
    setOrbit(false)
    setSelected({ part: target, face: 'front' })
    setPartRot(PART_HOME)
    setStatus(`已把${PART_LABEL[part]}的图案镜像复制到${PART_LABEL[target]}`)
  }

  // 贴图加载 + 老数据迁移 + 外层修复
  useEffect(() => {
    let alive = true
    ;(async () => {
      const url = await window.sd.skins.texture(props.skin.id).catch(() => null)
      const cv = document.createElement('canvas')
      cv.width = 64
      cv.height = 64
      const ctx = cv.getContext('2d')!
      if (url) {
        await new Promise<void>((res) => {
          const img = new Image()
          img.onload = () => { ctx.drawImage(img, 0, 0); res() }
          img.onerror = () => res()
          img.src = url
        })
      }
      if (!alive) return
      const data = ctx.getImageData(0, 0, 64, 64)
      let next = new Uint8ClampedArray(data.data)
      let effectiveBase = normalizeHex(props.skin.baseColor)
      if (!effectiveBase) {
        effectiveBase = dominantOpaqueColor(next, slim) || DEFAULT_BASE_COLOR
        setBaseColor(effectiveBase)
        void window.sd.skins.update({ id: props.skin.id, patch: { baseColor: effectiveBase } }).catch(() => {})
      }
      const mask = decodeBaseMask(props.skin.baseMask, next, effectiveBase, slim)
      setBaseMask(mask)
      if (!props.skin.baseMask) {
        void window.sd.skins.update({ id: props.skin.id, patch: { baseMask: encodeBaseMask(mask) } }).catch(() => {})
      }
      const repaired = repairOuterBase(next, effectiveBase, slim)
      if (repaired.cleared) {
        next = repaired.buf
        setStatus(`已清掉外层被灌满的底色（${repaired.cleared} 个像素）`)
        void window.sd.skins.saveTexture({ id: props.skin.id, dataUrl: texToUrl(next) }).catch(() => {})
      }
      applyTex(next)
    })()
    return () => { alive = false }
  }, [props.skin.id])

  // 撤销 / 重做
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo(); else undo()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [texBuf])

  // 工具快捷键
  useEffect(() => {
    const onToolKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (document.querySelector('.overlay')) return
      const hit = TOOL_KEYS[e.key.toLowerCase()]
      if (!hit) return
      e.preventDefault()
      setTool(hit)
    }
    addEventListener('keydown', onToolKey)
    return () => removeEventListener('keydown', onToolKey)
  }, [])

  useEffect(() => {
    if (penFollowsBase) setPenColor(baseColor)
  }, [baseColor, penFollowsBase])

  // 选中的面在全身模型上定位：隐藏面自动展开 + 软视角
  useEffect(() => {
    const hidden = OCCLUDED_FACES.has(`${selected.part}:${selected.face}`)
    setRot((hidden ? SOFT : VIEW)[selected.face])
    setExploded(hidden)
  }, [selected.part, selected.face])

  // 全身模型：触控板 / 拖拽转动
  useEffect(() => {
    const el = sceneRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setRot((r) => ({
        x: Math.max(-80, Math.min(80, r.x + e.deltaY * 0.25)),
        y: r.y - e.deltaX * 0.25,
      }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onFullDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.scene-actions, .corner-wrap, .face')) return
    drag.current = { x: e.clientX, y: e.clientY, moved: false }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  }
  const onFullMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    const dy = e.clientY - drag.current.y
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.current.moved = true
    drag.current.x = e.clientX
    drag.current.y = e.clientY
    setRot((r) => ({
      x: Math.max(-80, Math.min(80, r.x - dy * 0.5)),
      y: r.y + dx * 0.5,
    }))
  }
  const onFullUp = () => { drag.current = null }

  const onFullFaceDown = (part: string, face: FaceKey, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setOrbit(false)
    setSelected({ part, face })
    setPartRot(PART_VIEW[face])
  }

  // 部位模型：触控板 / 拖拽转动
  useEffect(() => {
    const el = partStageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setPartRot((r) => ({
        x: Math.max(-80, Math.min(80, r.x + e.deltaY * 0.2)),
        y: r.y - e.deltaX * 0.2,
      }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPartDown = (e: React.PointerEvent) => {
    const onFace = Boolean((e.target as HTMLElement).closest('.face'))
    if ((e.target as HTMLElement).closest('.part-reset, .part-hint, .part-orbit')) return
    // 普通左键落在面上是画画；「转动」模式或右键才转
    if (onFace && !orbit && e.button === 0) return
    if (e.button !== 0 && e.button !== 2) return
    partDrag.current = { x: e.clientX, y: e.clientY, moved: false }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  }
  const onPartMove = (e: React.PointerEvent) => {
    if (!partDrag.current) return
    const dx = e.clientX - partDrag.current.x
    const dy = e.clientY - partDrag.current.y
    if (Math.abs(dx) + Math.abs(dy) > 3) partDrag.current.moved = true
    partDrag.current.x = e.clientX
    partDrag.current.y = e.clientY
    setPartRot((r) => ({
      x: Math.max(-80, Math.min(80, r.x - dy * 0.5)),
      y: r.y + dx * 0.5,
    }))
  }
  const onPartUp = () => { partDrag.current = null }

  const box = PARTS.find((p) => p.id === selected.part) || PARTS[0]
  const hiddenFaces = new Set(
    FACES.filter((f) => OCCLUDED_FACES.has(`${selected.part}:${f.key}`)).map((f) => f.key),
  )
  const scale = Math.min(2.2, 160 / Math.max(box.w * UNIT, box.h * UNIT))
  const activeMark = { [`${selected.part}:${selected.face}`]: 'active' } as Record<string, 'active'>
  const painted = texBuf ? countPartPainted(texBuf, selected.part, baseColor, slim, baseMask) : 0
  const partUsesBase = penFollowsBase

  return (
    <div className="editor">
      <header className="bar">
        <button className="back" onClick={props.onClose}>← 返回</button>
        <div className="spacer" />
        <span className="hint">{props.skin.name} · {slim ? '纤细（Alex）' : '经典（Steve）'}</span>
      </header>

      <div className="editor-body">
        <div className="scene" ref={sceneRef} onPointerDown={onFullDown} onPointerMove={onFullMove} onPointerUp={onFullUp}>
          <div
            className="model"
            style={{
              width: 16 * UNIT,
              height: 32 * UNIT,
              transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
            }}
          >
            {PARTS.map((b) => (
              <PartBox
                key={b.id}
                box={b}
                picked={null}
                editing={null}
                spread={exploded}
                color={baseColor}
                texUrl={texUrl}
                marks={activeMark}
                slim={slim}
                hatchBack
                onFacePointerDown={onFullFaceDown}
              />
            ))}
          </div>

          <div className="corner-wrap">
            <button
              className={`round-btn ${exploded ? 'on' : ''}`}
              aria-label={exploded ? t('收拢四肢') : t('展开四肢')}
              onClick={() => setExploded((v) => !v)}
            >
              {exploded ? (
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M6.5 6.5 2.5 2.5M2.5 2.5h3.2M2.5 2.5v3.2M9.5 9.5l4 4M13.5 13.5h-3.2M13.5 13.5v-3.2" />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M9.5 9.5 13.5 13.5M13.5 13.5h-3.2M13.5 13.5v-3.2M6.5 6.5 2.5 2.5M2.5 2.5h3.2M2.5 2.5v3.2" />
                </svg>
              )}
            </button>
            <span className="corner-tip">
              <b>{exploded ? t('收拢四肢') : t('展开四肢')}</b>
              <em>{exploded ? t('把四肢收回原位') : t('把四肢推开，露出平时被躯干挡住的内侧面')}</em>
            </span>
          </div>
          <div className="scene-tip">拖动转动 · 点全身上的面也能定位</div>
          <div className="scene-actions">
            <button
              className="ghost"
              disabled={rot.x === HOME.x && rot.y === HOME.y && !exploded}
              onClick={() => { setRot(HOME); setExploded(false) }}
            >
              重置视角
            </button>
          </div>
        </div>

        <aside className="inspector">
          <div className="pen-row base-row">
            <span className="row-label">底色</span>
            <input type="color" value={baseColor} onChange={(e) => void commitBaseColor(e.target.value)} />
            <span>{baseColor.toUpperCase()}</span>
          </div>
          <button className="repaint-btn" onClick={fillPart} title="把当前部位的空像素填成底色">
            铺满这个部位的底色
          </button>

          <div className="part-tabs">
            {PARTS.map((p) => (
              <button
                key={p.id}
                className={`${selected.part === p.id ? 'on' : ''} ${completed.has(p.id) ? 'done' : ''}`}
                onClick={() => selectPart(p.id)}
              >
                {p.label}{completed.has(p.id) ? ' ✓' : ''}
              </button>
            ))}
          </div>

          <p className="part-selected">正在编辑：{PART_LABEL[selected.part]} · {FACE_LABEL[selected.face]} · {box.w}×{box.h}×{box.d}</p>

          <div className="canvas-edit-row">
            <div className="tool-rail">
              {TOOLS.map((item) => (
                <button
                  key={item.id}
                  className={tool === item.id ? 'on' : ''}
                  onClick={() => setTool(item.id)}
                  title={`${item.label} (${item.key})`}
                  aria-keyshortcuts={item.key}
                >
                  <span>{item.label}</span>
                  <kbd className="tool-key">{item.key}</kbd>
                </button>
              ))}
              <span className="tool-rail-sep" />
              <button onClick={undo} title="撤销 ⌘Z" aria-label="撤销" className="rail-action">
                <span>撤销</span>
                <kbd className="tool-key">⌘Z</kbd>
              </button>
              <button onClick={redo} title="重做 ⇧⌘Z" aria-label="重做" className="rail-action">
                <span>重做</span>
                <kbd className="tool-key">⇧⌘Z</kbd>
              </button>
            </div>
            <div
              className={`part-stage ${orbit ? 'orbit' : ''}`}
              ref={partStageRef}
              onPointerDown={onPartDown}
              onPointerMove={onPartMove}
              onPointerUp={onPartUp}
              onPointerLeave={onPartUp}
              onContextMenu={(e) => e.preventDefault()}
            >
              <button
                className={`part-orbit ${orbit ? 'on' : ''}`}
                onClick={() => setOrbit((v) => !v)}
                title={orbit ? '关掉转动，回到画图' : '打开转动，拖动模型'}
              >
                {orbit ? '画图' : '转动'}
              </button>
              <div
                className="part-model"
                style={{
                  width: box.w * UNIT,
                  height: box.h * UNIT,
                  transform: `rotateX(${partRot.x}deg) rotateY(${partRot.y}deg) scale3d(${scale}, ${scale}, ${scale})`,
                }}
              >
                <PartBox
                  box={box}
                  picked={null}
                  editing={null}
                  spread={false}
                  color={baseColor}
                  texUrl={texUrl}
                  marks={activeMark}
                  slim={slim}
                  centered
                  showGrid
                  hiddenFaces={hiddenFaces}
                  onFacePointerDown={onFaceDown}
                  onFacePointerMove={onFaceMove}
                  onFacePointerUp={onFaceUp}
                />
              </div>
              <div className="part-hint">{orbit ? '拖动转动 · 松手后点「画图」继续画' : '点面选中 · 拖动落笔 · 右键转动'}</div>
              <button className="part-reset" onClick={() => setPartRot(PART_VIEW[selected.face])} title="转到当前面的正视角">正视</button>
            </div>
          </div>

          <p className="lead part-hint-line">
            斜线：全身背面 / 部位里被挡住的面 · 这个部位已画 {painted} 像素
          </p>

          <div className="pen-row">
            <span className="row-label">笔色</span>
            <input type="color" value={penColor} onChange={(e) => { setPenColor(e.target.value); setPenFollowsBase(false) }} />
            <span>{penColor.toUpperCase()}</span>
          </div>
          <div className="pen-presets">
            <button
              className={`pen-dot base-dot ${partUsesBase ? 'on' : ''}`}
              style={{ background: baseColor }}
              title={`用底色画（${baseColor.toUpperCase()}）`}
              onClick={() => { setPenFollowsBase(true); setPenColor(baseColor) }}
            >
              <span className="base-dot-label">底</span>
            </button>
            {['#2b2f36', '#ffffff', '#e0443e', '#e8a33c', '#4caf6e', '#3d7fd6', '#7a5ad6', '#d64c86'].map((c) => (
              <button
                key={c}
                className={`pen-dot ${penColor.toLowerCase() === c && !penFollowsBase ? 'on' : ''}`}
                style={{ background: c }}
                title={c}
                onClick={() => { setPenColor(c); setPenFollowsBase(false) }}
              />
            ))}
          </div>

          {status && <p className="lead" style={{ color: 'var(--accent-ink)' }}>{status}</p>}

          <button className="finish-part-bottom" onClick={finishPart}>完成这个部位</button>

          <div className="export-bar">
            <button className="export-btn" onClick={() => { if (!texRef.current) { setStatus('贴图还没准备好'); return } setExportAsk(true) }}>导出 PNG</button>
          </div>
        </aside>
      </div>

      {exportAsk && (
        <div className="overlay" onClick={() => setExportAsk(false)}>
          <div className="dialog export-preview" onClick={(e) => e.stopPropagation()}>
            <h3>这样的皮肤合你心意吗？</h3>
            <p className="dialog-note">左边是站立，右边是跑动。确认后才会打开保存位置。</p>
            <div className="pose-row">
              <div className="pose-card">
                <PosePreview texUrl={texUrl} baseColor={baseColor} slim={slim} pose="stand" />
                <span className="pose-label">站立</span>
              </div>
              <div className="pose-card">
                <PosePreview texUrl={texUrl} baseColor={baseColor} slim={slim} pose="run" />
                <span className="pose-label">跑动</span>
              </div>
            </div>
            {typeof window.sd.skins.importToWorld === 'function' && (
              <button
                className="import-world-btn"
                onClick={async () => {
                  if (!texRef.current) { setStatus('贴图还没准备好'); return }
                  await window.sd.skins.importToWorld!({
                    dataUrl: texToUrl(texRef.current),
                    fileName: `${props.skin.name || 'skin'}.png`,
                  }).catch(() => {})
                  setStatus('已发送到 worlDrop，请选择要导入的世界')
                  setExportAsk(false)
                }}
              >
                导入 worlDrop 世界
              </button>
            )}
            <div className="actions">
              <button className="ghost" onClick={() => setExportAsk(false)}>再改改</button>
              <button className="primary" onClick={() => { setExportAsk(false); void exportPng() }}>继续导出</button>
            </div>
          </div>
        </div>
      )}

      {baseFillAsk && (
        <div className="overlay" onClick={() => setBaseFillAsk(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>要给全身都铺上底色吗？</h3>
            <p className="dialog-note">
              皮肤还是空的。要只铺「{PART_LABEL[baseFillAsk.part]}」，还是把全身的里层都铺成 {baseColor.toUpperCase()}？
            </p>
            <div className="actions">
              <button className="ghost" onClick={() => { setBaseFillAsk(null); applyBaseFill('part') }}>只铺当前部位</button>
              <button className="primary" onClick={() => { setBaseFillAsk(null); applyBaseFill('all') }}>全身都铺</button>
            </div>
          </div>
        </div>
      )}

      {finishAsk && (
        <div className="overlay" onClick={() => setFinishAsk(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{finishAsk.kind === 'empty' ? '这个部位还没画过' : '复制到对称部位？'}</h3>
            <p className="dialog-note">
              {finishAsk.kind === 'empty'
                ? `「${PART_LABEL[finishAsk.part]}」还没有任何内容，要跳过这个部位吗？`
                : `「${PART_LABEL[finishAsk.part]}」已经画好了，「${PART_LABEL[finishAsk.target]}」还是空的。要把图案镜像复制到${PART_LABEL[finishAsk.target]}吗？`}
            </p>
            <div className="actions">
              {finishAsk.kind === 'empty' ? (
                <>
                  <button className="ghost" onClick={() => setFinishAsk(null)}>继续画</button>
                  <button className="primary" onClick={() => { const p = finishAsk.part; setFinishAsk(null); completePart(p) }}>跳过这个部位</button>
                </>
              ) : (
                <>
                  <button className="ghost" onClick={() => { const p = finishAsk.part; setFinishAsk(null); completePart(p) }}>不用</button>
                  <button className="primary" onClick={copyToMirror}>镜像复制</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}


type Skin = {
  id: string
  name: string
  model: 'classic' | 'slim'
  createdAt: string
  hue: number
  /** 64×64 逐像素底色层，base64；没有时按旧数据推断 */
  baseMask?: string
  /** 主色调，用户第一次进编辑器时选，之后所有面默认用它 */
  baseColor?: string
  /** 旧版画布分工，已废弃；新编辑器按部位，不再读写 */
  canvases?: SkinCanvas[]
}

export type SkinCanvas = { id: string; name: string; faces: Array<{ part: string; face: FaceKey }> }

const t = (s: string) => s

function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z" fill="url(#sdg)" />
      <path d="m12 2 9 5-9 5-9-5 9-5Z" fill="#fff" fillOpacity=".9" />
      <defs>
        <linearGradient id="sdg" x1="3" y1="2" x2="21" y2="22">
          <stop stopColor="#f7a8c8" />
          <stop offset="1" stopColor="#d64c86" />
        </linearGradient>
      </defs>
    </svg>
  )
}

/** 皮肤卡片的占位预览/** 皮肤卡片的占位预览：按 64×32 的比例拼一个人形，等真画布做好再替换 */
function SkinPreview({ baseColor, slim, onHoverStart, onHoverEnd }: {
  baseColor: string
  slim: boolean
  onHoverStart?: (e: React.MouseEvent<HTMLDivElement>) => void
  onHoverEnd?: () => void
}) {
  return (
    <div className={`preview ${slim ? 'slim' : ''}`} style={{ ['--base' as any]: baseColor || DEFAULT_BASE_COLOR }}>
      <div className="figure" onMouseEnter={onHoverStart} onMouseLeave={onHoverEnd}>
        <div className="head" />
        <div className="row">
          <div className="arm" />
          <div className="body" />
          <div className="arm" />
        </div>
        <div className="legs" />
      </div>
    </div>
  )
}

/** 卡片悬停时弹出的真实正面图；只有 baseMask 覆盖到的像素才铺底色 */
function SkinFront({ texUrl, baseColor, baseMask, slim }: {
  texUrl: string | null
  baseColor: string
  baseMask?: string
  slim: boolean
}) {
  const SCALE = 4.2
  const parts = partsOf(slim)
  const [displayUrl, setDisplayUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const cv = document.createElement('canvas')
      cv.width = 64
      cv.height = 64
      const ctx = cv.getContext('2d')!
      if (texUrl) {
        await new Promise<void>((resolve) => {
          const img = new Image()
          img.onload = () => { ctx.drawImage(img, 0, 0); resolve() }
          img.onerror = () => resolve()
          img.src = texUrl
        })
      }
      if (!alive) return
      const data = ctx.getImageData(0, 0, 64, 64)
      const mask = decodeBaseMask(baseMask, new Uint8ClampedArray(data.data), baseColor || DEFAULT_BASE_COLOR, slim)
      const [br, bg, bb] = hexToRgb(baseColor || DEFAULT_BASE_COLOR)
      let touched = false
      for (let i = 0; i < data.data.length; i += 4) {
        if (data.data[i + 3] === 0 && mask[i / 4]) {
          data.data[i] = br; data.data[i + 1] = bg; data.data[i + 2] = bb; data.data[i + 3] = 255
          touched = true
        }
      }
      if (!texUrl && !touched) { setDisplayUrl(null); return }
      ctx.putImageData(data, 0, 0)
      setDisplayUrl(cv.toDataURL('image/png'))
    })()
    return () => { alive = false }
  }, [texUrl, baseMask, baseColor, slim])

  return (
    <div className="skin-front-stage">
      <div className="skin-front" style={{ width: 16 * SCALE, height: 32 * SCALE }}>
        {parts.map((b) => {
          const uv = uvOf(b.id, 'front', slim)
          if (!uv) return null
          return (
            <div
              key={b.id}
              className="front-sprite"
              style={{
                left: b.x * SCALE,
                top: b.y * SCALE,
                width: b.w * SCALE,
                height: b.h * SCALE,
                backgroundImage: displayUrl ? `url(${displayUrl})` : undefined,
                backgroundSize: `${(64 / uv.w) * 100}% ${(64 / uv.h) * 100}%`,
                backgroundPosition: `${(uv.u / (64 - uv.w)) * 100}% ${(uv.v / (64 - uv.h)) * 100}%`,
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

export default function App() {
  const [skins, setSkins] = useState<Skin[]>([])
  const [booting, setBooting] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Skin | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; skin: Skin } | null>(null)
  const [renaming, setRenaming] = useState<{ skin: Skin; value: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Skin | null>(null)
  const [name, setName] = useState('')
  const [model, setModel] = useState<'classic' | 'slim'>('classic')
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [hover, setHover] = useState<{ skin: Skin; url: string | null; x: number; y: number } | null>(null)
  const prevRects = useRef<Map<Element, DOMRect>>(new Map())

  const push = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200)
  }, [])

  const showHover = (skin: Skin, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const width = 210
    const x = r.right + 12 + width > innerWidth ? r.left - width - 12 : r.right + 12
    const y = Math.min(Math.max(12, r.top), innerHeight - 300)
    setHover({ skin, url: null, x, y })
    window.sd.skins.texture(skin.id)
      .then((url) => setHover((prev) => prev && prev.skin.id === skin.id ? { ...prev, url } : prev))
      .catch(() => {})
  }
  const hideHover = () => setHover(null)

  useEffect(() => {
    window.sd.skins.list().then((list) => setSkins(list)).catch(() => {}).finally(() => setBooting(false))
  }, [])

  // 新建/删除后，旧卡片用 FLIP 平滑移到新位置（新卡本身不做动画）
  useLayoutEffect(() => {
    const nodes = Array.from(gridRef.current?.querySelectorAll('.skin-tile') || [])
    const next = new Map<Element, DOMRect>()
    for (const node of nodes) {
      const now = node.getBoundingClientRect()
      const prev = prevRects.current.get(node)
      if (prev && (Math.abs(prev.x - now.x) > 0.5 || Math.abs(prev.y - now.y) > 0.5)) {
        const dx = prev.x - now.x
        const dy = prev.y - now.y
        node.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
          { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
        )
      }
      next.set(node, now)
    }
    prevRects.current = next
  }, [skins])

  const create = async () => {
    setError(null)
    try {
      const skin = await window.sd.skins.create({ name: name.trim(), model })
      setSkins((prev) => [skin, ...prev])
      setCreating(false)
      setName('')
      setModel('classic')
      // 新建后直接进画布规划，少一步点铅笔
      setEditing(skin)
    } catch (e: any) {
      setError(String(e?.message || e).replace(/^Error invoking remote method '[^']+':\s*/, '').replace(/^Error:\s*/, ''))
    }
  }

  /** 退出编辑器时重新拉清单：画布规划、底色、卡片色相都可能刚改过 */
  const closeEditor = () => {
    setEditing(null)
    window.sd.skins.list().then((list) => setSkins(list)).catch(() => {})
  }

  const doRename = async () => {
    if (!renaming) return
    setError(null)
    try {
      const next = await window.sd.skins.rename({ id: renaming.skin.id, name: renaming.value.trim() })
      setSkins((prev) => prev.map((s) => (s.id === next.id ? next : s)))
      setRenaming(null)
      push(`已改名为「${next.name}」`)
    } catch (e: any) {
      setError(String(e?.message || e).replace(/^Error invoking remote method '[^']+':\s*/, '').replace(/^Error:\s*/, ''))
    }
  }

  const removePicked = async () => {
    const ids = [...picked]
    for (const id of ids) await window.sd.skins.remove(id)
    setSkins((prev) => prev.filter((s) => !ids.includes(s.id)))
    setPicking(false)
    setPicked([])
    push(`已删除 ${ids.length} 张皮肤`)
  }

  const remove = async (skin: Skin) => {
    await window.sd.skins.remove(skin.id)
    setSkins((prev) => prev.filter((s) => s.id !== skin.id))
    push(`已删除「${skin.name}」`)
  }

  const count = skins.length
  const empty = useMemo(() => !booting && count === 0, [booting, count])

  if (editing) {
    return <SkinEditor skin={editing} onClose={closeEditor} />
  }

  return (
    <div className="app">
      <header className="bar">
        <div className="brand">
          <Logo />
          <span className="wordmark">skinDrop</span>
          <em className="tag">{`v${__APP_VERSION__}`}</em>
        </div>
        <div className="spacer" />
        <span className="hint">先建一张皮肤，画布下一步就绪</span>
      </header>

      <main className="stage">
        <div className="stage-head">
          <h1>我的皮肤</h1>
          <span className="count">{count}</span>
        </div>

        <div className="grid" ref={gridRef}>
          <button className="skin-tile new" onClick={() => { setCreating(true); setError(null) }}>
            <span className="plus">+</span>
            <strong>新建皮肤</strong>
            <span className="sub">选经典或纤细模型</span>
          </button>

          {skins.map((s) => (
            <div
              className={`skin-tile ${picking ? 'picking' : ''} ${picked.includes(s.id) ? 'picked' : ''}`}
              key={s.id}
              onContextMenu={(e) => { e.preventDefault(); if (picking) return; setMenu({ x: e.clientX, y: e.clientY, skin: s }) }}
              onClick={() => {
                if (picking) {
                  setPicked((prev) => (prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]))
                  return
                }
                setEditing(s)
              }}
            >
              <SkinPreview
                baseColor={s.baseColor || DEFAULT_BASE_COLOR}
                slim={s.model === 'slim'}
                onHoverStart={(e) => {
                  if (picking) return
                  const tile = (e.currentTarget as HTMLElement).closest('.skin-tile') as HTMLElement | null
                  showHover(s, tile || e.currentTarget)
                }}
                onHoverEnd={hideHover}
              />
              <div className="card-chips">
                <span className="pill">{s.model === 'slim' ? '纤细 Alex' : '经典 Steve'}</span>
              </div>
              <div className="meta">
                <strong>{s.name}</strong>
              </div>
              {picking && (
                <>
                  <div className="pick-veil" />
                  <span className={`pick-check ${picked.includes(s.id) ? 'on' : ''}`}>
                    {picked.includes(s.id) ? '✓' : ''}
                  </span>
                </>
              )}
              <div className="card-actions">
                <button className="icon-btn danger" title={t('删除')} aria-label={t('删除')} onClick={(e) => { e.stopPropagation(); setConfirmDelete(s) }}>
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>

        {empty && (
          <p className="empty-hint">还没有皮肤，先新建一张</p>
        )}
      </main>

      {creating && (
        <div className="overlay" onClick={() => setCreating(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>新建皮肤</h3>
            <label className="field">
              <span>名字</span>
              <input
                autoFocus
                value={name}
                placeholder="留空则自动命名"
                onChange={(e) => { setName(e.target.value); setError(null) }}
                onKeyDown={(e) => { if (e.key === 'Enter') create() }}
              />
            </label>
            <div className="field">
              <span>模型</span>
              <div className="seg">
                <button className={model === 'classic' ? 'on' : ''} onClick={() => setModel('classic')}>经典 Steve</button>
                <button className={model === 'slim' ? 'on' : ''} onClick={() => setModel('slim')}>纤细 Alex</button>
              </div>
            </div>
            {error && <div className="err">{error}</div>}
            <div className="actions">
              <button className="ghost" onClick={() => setCreating(false)}>取消</button>
              <button className="primary" onClick={create}>创建</button>
            </div>
          </div>
        </div>
      )}

      {menu && (
        <>
          <div className="ctx-backdrop" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null) }} />
          <div className="ctx-menu" style={{ left: menu.x, top: menu.y }}>
            <button onClick={() => { const sk = menu.skin; setMenu(null); setEditing(sk) }}>编辑</button>
            <button onClick={() => { setMenu(null); push('打包还没做') }}>打包</button>
            <button onClick={() => { const sk = menu.skin; setMenu(null); setRenaming({ skin: sk, value: sk.name }) }}>重命名</button>
            <button onClick={() => { const sk = menu.skin; setMenu(null); setConfirmDelete(sk) }}>删除</button>
          </div>
        </>
      )}

      {renaming && (
        <div className="overlay" onClick={() => setRenaming(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>重命名</h3>
            <label className="field">
              <span>名字</span>
              <input
                autoFocus
                value={renaming.value}
                onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') doRename() }}
              />
            </label>
            {error && <div className="err">{error}</div>}
            <div className="actions">
              <button className="ghost" onClick={() => setRenaming(null)}>取消</button>
              <button className="primary" onClick={doRename}>保存</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="overlay" onClick={() => setConfirmDelete(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>删除皮肤</h3>
            <p className="dialog-note">{`「${confirmDelete.name}」及其中的像素数据将一并删除，此操作无法撤销`}</p>
            <div className="actions">
              <button className="ghost" onClick={() => setConfirmDelete(null)}>取消</button>
              <HoldButton
                label="删除"
                title="按住 1.3 秒删除"
                onComplete={() => { const sk = confirmDelete; setConfirmDelete(null); remove(sk) }}
              />
            </div>
          </div>
        </div>
      )}

      {!picking && (
        <button
          className="pack-fab"
          onClick={() => { setPicking(true); setPicked(skins.map((s) => s.id)) }}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 1.8l5.4 2.7v7L8 14.2 2.6 11.5v-7L8 1.8z" />
            <path d="M2.6 4.5L8 7.2l5.4-2.7M8 7.2v7" />
          </svg>
          <span>全选</span>
        </button>
      )}

      {picking && <div className="pick-overlay" />}

      {picking && (
        <div className="pick-bar">
          <span className="pick-count">{`已选 ${picked.length} 张皮肤`}</span>
          <HoldButton label="删除" title="按住 1.3 秒删除选中的皮肤" onComplete={removePicked} />
          <button className="pick-cancel" onClick={() => { setPicking(false); setPicked([]) }}>取消全选</button>
        </div>
      )}

      {hover && (
        <div className="skin-hover" style={{ left: hover.x, top: hover.y }}>
          <SkinFront
            texUrl={hover.url}
            baseColor={hover.skin.baseColor || DEFAULT_BASE_COLOR}
            baseMask={hover.skin.baseMask}
            slim={hover.skin.model === 'slim'}
          />
          <strong>{hover.skin.name}</strong>
          <span>{hover.skin.model === 'slim' ? '纤细 Alex' : '经典 Steve'}</span>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
