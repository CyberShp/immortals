# 还原可单独携带的完整 R2 场景

在仓库里浏览和编辑，直接用 Blender 打开[轻量场景入口](../out/tingqing-cliff-r2-linked.blend)。要把场景单独拷到另一台电脑，可以在这一目录还原全量 `.blend`。还原完成后，文件自带原宗门网格，移动该文件即可使用。

使用 Python 3.9 或更新版本。在本目录执行以下命令。压缩库版本固定为 `zstandard==0.25.0`，其官方预编译包使用 `libzstd 1.5.7`。

```bash
python -m pip install zstandard==0.25.0
python restore_scene.py
```

脚本读取仓库自带的 `../../tingqing-cliff-walkable.blend` 和本目录的 `tingqing-cliff-r2.patch`，输出 `../out/tingqing-cliff-r2-full.blend`（29,098,034 字节）。如需指定目的地，可加 `--output 路径`。脚本会校验 R1、差量数据及还原文件。还原后 R2 的 SHA-256 应为 `9ee79d5ddb5444e27ddfbadd622042e168a881b7a7dfb890e976a204df186e40`，与[建模成品验收记录](../out/scene-qa.json)一致。
