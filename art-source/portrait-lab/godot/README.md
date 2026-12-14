# 修士绘卷 · Godot 4 独立试装样例

用 Godot 4 导入本目录的 `project.godot`，按 F5 运行。主场景为 `main.tscn`。界面优先使用系统中的宋体与中文无衬线字体，若设备没有中文字形，可安装思源宋体或 Noto CJK 后重启编辑器。

选择人物和整套预设后，能独立切换面容、发式和衣饰。切换人物会保留各自的试装。点击「透明背景」可透出棋盘格，点击「恢复预设」会重置当前搭配并显示背景。

## 接入其他场景

复制 `paper_doll.gd` 与 `layers/` 到目标项目根目录。若放在子目录，调整 `path_for()` 中的资源前缀。以下代码可放入一个 Control 节点的脚本中。

```gdscript
extends Control

const Doll := preload("res://paper_doll.gd")

func _ready() -> void:
    var portrait := Doll.new()
    add_child(portrait)
    portrait.size = Vector2(360, 480)
    var state := Doll.preset(1, 2)
    state.hair = 4
    state.bg = false
    portrait.apply(state)
```

所有素材已预对齐至 720 × 960，显示时保持 3∶4。六个 TextureRect 按背景、后发、颈部、衣饰、面容、前发的顺序绘制。更换发型会同时更换前后发，更换面容会同时更换颈部。人物索引为 0、1，整套预设、发式、衣饰的索引范围均为 0 至 5，面容为 0 至 3。最后一套表现寿元将尽。此处所有索引只用于试装。

## 自动检查

在本目录执行下列命令。若 Godot 未加入 PATH，可用对应可执行文件的完整路径替换 godot。

```sh
godot --headless --path . --script res://check.gd
```

脚本加载主场景，检查 12 套预设及两人的交叉换装、透明开关、身份切换、恢复预设、文件名、图层顺序、贴图尺寸及按钮重叠。通过时退出码为 0。无窗口检查无法判断发际线或领口的美术质量。
