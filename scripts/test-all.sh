#!/bin/bash
# 全功能测试：每 5 个构建跑一次
set -euo pipefail
cd "$(dirname "$0")/.."
echo "== skinDrop 全功能测试 =="
node scripts/test-part-editor.cjs
node scripts/test-part-tools.cjs
node scripts/test-base-all.cjs
node scripts/test-base-mask.cjs
node scripts/test-card-hover.cjs
node scripts/test-outer-repair.cjs
echo "== 全功能测试全部通过 =="
