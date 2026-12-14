extends SceneTree
## godot --headless --path . --script res://check.gd

const Doll := preload("res://paper_doll.gd")
const ORDER := ["bg", "back", "neck", "robe", "face", "hair"]
const FACE_FOR := [0, 1, 1, 2, 1, 3]
var ui
var failures := 0
var paths := {}

func _initialize() -> void:
	call_deferred("_run")

func _check(value: bool, details: String) -> void:
	if not value:
		failures += 1
		if failures < 12:
			push_error(details)

func _verify(p: int, stage: int, f: int, h: int, r: int, bg: bool) -> void:
	var expected := [stage, h, f, r, f, h]
	for i in ORDER.size():
		var part: TextureRect = ui.portrait.get_child(i)
		var prefix := "" if i == 0 else "p%d_" % p
		var png := "res://layers/%s%s_%d.png" % [prefix, ORDER[i], expected[i]]
		paths[png] = true
		_check(part.name == ORDER[i] and part.get_meta("path") == png, "图层顺序或文件错误 " + png)
		_check(part.visible == (i != 0 or bg), "图层可见性错误 " + png)
		_check(part.size == Vector2(540, 720), "显示矩形错误 " + png)
		_check(part.texture != null and part.texture.get_size() == Vector2(720, 960), "原图尺寸错误 " + png)

func _select(key: String, idx: int) -> void:
	ui.controls[key][idx].pressed.emit()
	_check(ui.controls[key][idx].button_pressed, "按钮选中状态错误 " + key)

func _run() -> void:
	ui = load("res://main.tscn").instantiate()
	root.add_child(ui)
	await process_frame
	_check(ui.theme.default_font.has_char(0x6c88), "未找到中文字体")
	var buttons := []
	for node in ui.get_children():
		if node is Button:
			for other in buttons:
				_check(not node.get_rect().intersects(other.get_rect()), node.text + "按钮重叠")
			_check(Rect2(0, 0, 1200, 800).encloses(node.get_rect()), node.text + "超出画面")
			buttons.append(node)
	for p in range(2):
		_select("person", p)
		for i in range(6):
			_select("stage", i)
			_verify(p, i, FACE_FOR[i], i, i, true)
		# 逐项替换，检查前后发、面容与颈部联动，以及两人各自保留的状态。
		_select("face", 2)
		_select("hair", 1)
		_select("robe", 3)
		ui.transparent.pressed.emit()
		_verify(p, 5, 2, 1, 3, false)
		_select("person", 1 - p)
		_select("person", p)
		_verify(p, 5, 2, 1, 3, false)
		ui.reset.pressed.emit()
		_verify(p, 5, 3, 5, 5, true)
	_check(paths.size() == 58, "期望读取 58 个图层文件")
	print("Godot | 12 presets | 2 cross-swaps | %d layers | %d failures" % [paths.size(), failures])
	quit(0 if failures == 0 else 1)
