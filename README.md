# skinDrop

skinDrop 是一个粉色主题的 Minecraft 皮肤编辑器，也是 [worlDrop](https://github.com/edenwang100717-cloud/worlDrop) 的官方模块。

- 在 3D 白模上直接点面、落笔、填充
- 逐像素底色层：铺过底色的位置，橡皮擦掉笔划会露出底色
- 经典 Steve / 纤细 Alex 模型
- 导出 64×64 PNG，或直接发送到 worlDrop 世界
- 支持作为模块拖进 worlDrop
- 中文 / English，跟随 worlDrop 语言切换

## 运行

需要 Node.js 和 pnpm。

```bash
pnpm install
pnpm start
```

## 构建

```bash
pnpm run build       # 构建独立版 dist/
pnpm run module      # 构建模块，并生成 skinDrop-module.zip
bash scripts/build-dmg.sh   # 生成 build/skinDrop.dmg
```

## 作为 worlDrop 模块

发布格式是 **`skinDrop-module.zip`**。直接把这个 zip 拖进 worlDrop 窗口即可安装或更新，不需要先解压。

`module/` 只是本地构建的中间目录，不随仓库发布。

## 测试

```bash
pnpm run test:all
```

## 许可证

skinDrop 是 worlDrop 的一部分，使用 **PolyForm Noncommercial License 1.0.0**。  
个人、学习、研究和非营利使用允许；不授予任何商业许可。详见 [LICENSE](LICENSE)。
