extends Control
## 3:4 正面立绘。各层共用同一矩形，仅加载当前组合需要的贴图。

const ORDER := ["bg", "back", "neck", "robe", "face", "hair"]
const SOURCE := {"bg": "stage", "back": "hair", "neck": "face",
                 "robe": "robe", "face": "face", "hair": "hair"}
const PRESET_FACES := [0, 1, 1, 2, 1, 3]

static func preset(person: int, stage: int) -> Dictionary:
	return {"person": person, "stage": stage, "face": PRESET_FACES[stage],
	        "robe": stage, "hair": stage, "bg": true}

static func path_for(layer: String, state: Dictionary) -> String:
	var prefix := "" if layer == "bg" else "p%d_" % state.person
	return "res://layers/%s%s_%d.png" % [prefix, layer, state[SOURCE[layer]]]

func _init() -> void:
	for key in ORDER:
		var slot := TextureRect.new()
		slot.name = key
		slot.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(slot)
		slot.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func apply(state: Dictionary) -> void:
	for key in ORDER:
		var slot: TextureRect = get_node(key)
		slot.visible = key != "bg" or state.bg
		var path := path_for(key, state)
		if slot.texture != null and slot.get_meta("path", "") == path:
			continue
		slot.texture = _texture(path)
		slot.set_meta("path", path)

func _texture(path: String) -> Texture2D:
	if ResourceLoader.exists(path, "Texture2D"):
		return load(path) as Texture2D
	# 直接从命令行启动尚未导入过的项目时，读取原始 PNG。
	var img := Image.new()
	if FileAccess.file_exists(path) and img.load_png_from_buffer(FileAccess.get_file_as_bytes(path)) == OK:
		return ImageTexture.create_from_image(img)
	push_error("无法加载立绘部件 " + path)
	return null
