# 问衡堂南檐 · 单跨模型工程

使用 Blender 4.3.2 打开 [wenheng-eave-bay.blend](out/wenheng-eave-bay.blend)。该文件是 [R2 整景](../../blender/r2/README.md) 的输入。资产编号和构件用量见[清单](inventory.json)，几何检查见[校验记录](qa.json)。

## 重建与复验

在当前目录执行以下命令。第一条用构件源文件重建模型，第二条对磁盘中的模型进行独立校验。

```bash
blender -b --python-exit-code 1 -P make.py
blender -b out/wenheng-eave-bay.blend --python-exit-code 1 -P verify.py -- --out qa.json
```

[timber.py](timber.py) 定义石础、柱、梁枋和斗拱，[roof.py](roof.py) 定义檩、椽、望板和瓦件，[portal.py](portal.py) 定义门框与门簪。
