import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'))
const out = path.join(root, 'module')

await fs.rm(out, { recursive: true, force: true })
await fs.mkdir(out, { recursive: true })
for (const f of ['app.js', 'app.css']) {
  await fs.copyFile(path.join(root, 'dist', f), path.join(out, f))
}
let html = await fs.readFile(path.join(root, 'dist', 'index.html'), 'utf8')
html = html.replace('<script src="./app.js"></script>', '<script src="./module-bridge.js"></script>\n    <script src="./app.js"></script>')
await fs.writeFile(path.join(out, 'index.html'), html)
await fs.copyFile(path.join(root, 'module-src', 'bridge.js'), path.join(out, 'module-bridge.js'))
await fs.copyFile(path.join(root, 'brand', 'skinDrop-dark-1024.png'), path.join(out, 'icon.png'))
await fs.copyFile(path.join(root, 'module-src', 'logo.svg'), path.join(out, 'logo.svg'))
await fs.writeFile(
  path.join(out, 'module.json'),
  JSON.stringify({
    id: 'skindrop',
    name: 'skinDrop',
    version: pkg.version,
    entry: 'index.html',
    icon: 'icon.png',
    logo: 'logo.svg',
    description: '皮肤编辑器：在 worlDrop 里直接改皮肤并导入世界',
  }, null, 2) + '\n',
)

// 模块发布物永远是一份 zip；module/ 只作为构建中间目录
const zipPath = path.join(root, 'skinDrop-module.zip')
const versionedZip = path.join(root, 'build', `skinDrop-module-${pkg.version}.zip`)
await fs.mkdir(path.join(root, 'build'), { recursive: true })
await fs.rm(zipPath, { force: true })
execFileSync('zip', ['-qr', zipPath, '.', '-x', '*.DS_Store', '-x', '__MACOSX/*'], { cwd: out })
await fs.copyFile(zipPath, versionedZip)
console.log(`[module] skinDrop 模块已生成: ${out}`)
console.log(`[module] 发布 zip: ${zipPath}`)
console.log(`[module] 版本 zip: ${versionedZip}`)
