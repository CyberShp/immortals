extends SceneTree
## 在完整素材包中执行 godot --headless --path godot --script res://compare.gd
## 验证 Godot 载入的部件与同级 portraits 目录的透明立绘，不写入文件。
## 使用主场景当前图层、可见性和顺序在 CPU 合成，不依赖图形窗口。

const SIZE := Vector2i(720, 960)
const RECT := Rect2i(Vector2i.ZERO, SIZE)
var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func _compose(portrait: Control) -> Image:
	var canvas := Image.create(SIZE.x, SIZE.y, false, Image.FORMAT_RGBA8)
	canvas.fill(Color.TRANSPARENT)
	for slot in portrait.get_children():
		if not slot.is_visible_in_tree():
			continue
		if slot.texture == null or slot.get_rect() != Rect2(Vector2.ZERO, portrait.size):
			push_error("部件缺失或位置不符 " + slot.name)
			return null
		var src: Image = slot.texture.get_image()
		if not src or src.get_size() != SIZE:
			push_error("贴图尺寸不符 " + slot.name)
			return null
		if src.is_compressed() and src.decompress() != OK:
			push_error("贴图解压失败 " + slot.name)
			return null
		if src.get_format() != Image.FORMAT_RGBA8:
			src.convert(Image.FORMAT_RGBA8)
		canvas.blend_rect(src, RECT, Vector2i.ZERO)
	return canvas

func _run() -> void:
	var ui = load("res://main.tscn").instantiate()
	root.add_child(ui)
	await process_frame
	var folder := ProjectSettings.globalize_path("res://").path_join("../portraits").simplify_path()
	if OS.get_cmdline_user_args().size() == 1:
		folder = OS.get_cmdline_user_args()[0]
	if not DirAccess.dir_exists_absolute(folder):
		push_error("未找到对照目录 " + folder)
		quit(1)
		return
	for p in 2:
		ui.controls.person[p].pressed.emit()
		for stage in 6:
			ui.controls.stage[stage].pressed.emit()
			ui.transparent.pressed.emit()
			var actual := _compose(ui.portrait)
			var file := "p%d_stage_%d.png" % [p,stage]
			var expected := Image.load_from_file(folder.path_join(file))
			if not actual or not expected or expected.get_size() != SIZE:
				push_error("无法比较 " + file)
				failures += 1
				continue
			expected.convert(Image.FORMAT_RGBA8)
			# 预乘透明度，避免把不可见的 RGB 通道当作有效差异。
			expected.premultiply_alpha()
			actual.premultiply_alpha()
			var diff := expected.compute_image_metrics(actual, false)
			print("%s | mean %.5f | rmse %.5f | max %.0f" % [file, diff.mean, diff.root_mean_squared, diff.max])
			# 允许 Canvas 与 Godot 各自对 8 位颜色取整，仍拦截明显错层或缺图。
			if diff.mean > 0.2 or diff.root_mean_squared > 0.7 or diff.max > 16.0:
				failures += 1
	print("Godot CPU composition | 12 transparent portraits | %d failures" % failures)
	quit(0 if failures == 0 else 1)
