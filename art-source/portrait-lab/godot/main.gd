extends Control

const Doll := preload("res://paper_doll.gd")
const NAMES := ["沈砚舟", "黎照雪"]
const STAGES := ["炼气·散修", "筑基·弟子", "金丹·长老", "元婴·魔道巨擘", "化神·隐修", "寿元将尽"]
const FACES := ["初行", "沉静", "凛然", "暮年"]
const STYLES := ["散修", "弟子", "长老", "魔道", "隐修", "暮年"]
const PAPER := Color("f7e7c4")
const GOLD := Color("debf83")
const DIM := Color("a6bdc0")
const LEFT := 638
const WIDTH := 522

var portrait := Doll.new()
var active := 0
var states := [Doll.preset(0, 0), Doll.preset(1, 0)]
var controls := {}
var transparent: Button
var reset: Button
var status: Label
var song := SystemFont.new()

func _ready() -> void:
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC", "SimSun"])
	font.allow_system_fallback = true
	song.font_names = PackedStringArray(["Songti SC", "SimSun", "Noto Serif CJK SC", "Source Han Serif SC"])
	song.fallbacks = [font]
	song.allow_system_fallback = true
	theme = Theme.new()
	theme.default_font = font
	theme.default_font_size = 18
	theme.set_stylebox("normal", "Button", _box("102d38", "33515a"))
	theme.set_stylebox("hover", "Button", _box("1b3c45", "90a6a3"))
	theme.set_stylebox("pressed", "Button", _box("ddc08b", "f5daab"))
	theme.set_stylebox("hover_pressed", "Button", _box("efcf94", "f5daab"))
	theme.set_color("font_color", "Button", Color("d4e2dc"))
	theme.set_color("font_hover_color", "Button", PAPER)
	for prop in ["font_pressed_color", "font_hover_pressed_color"]:
		theme.set_color(prop, "Button", Color("132933"))
	portrait.position = Vector2(40, 40)
	portrait.size = Vector2(540, 720)
	add_child(portrait)
	_label("修士绘卷", 34, 36, PAPER)
	_label("模拟仙府", 46, 18, GOLD, true)
	_choices("person", NAMES, 104, 2)
	_label("整套预设", 174)
	status = _label("", 176, 16, DIM, true)
	_choices("stage", STAGES, 222, 3)
	_label("面容", 344)
	_choices("face", FACES, 390, 4)
	_label("发式", 453)
	_choices("hair", STYLES, 499, 6)
	_label("衣饰", 562)
	_choices("robe", STYLES, 608, 6)
	transparent = _button("透明背景", LEFT, 706, 205)
	transparent.pressed.connect(_toggle_background)
	reset = _button("恢复预设", LEFT + 217, 706, 305)
	reset.toggle_mode = false
	reset.pressed.connect(_reset)
	_refresh()

func _draw() -> void:
	# 棋盘只在画框底部绘制，不写入立绘层。
	draw_rect(Rect2(38, 38, 544, 724), Color("a29673"), false, 1)
	for y in range(40):
		for x in range(30):
			var color := Color("1c343e") if (x + y) % 2 else Color("172e37")
			draw_rect(Rect2(40 + x * 18, 40 + y * 18, 18, 18), color)
	draw_line(Vector2(LEFT, 680), Vector2(LEFT + WIDTH, 680), Color("46534e"))

func _box(fill: String, border: String) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(fill)
	box.border_color = Color(border)
	box.set_border_width_all(1)
	box.set_corner_radius_all(3)
	return box

func _label(content: String, y: int, px := 22, ink := GOLD, right := false) -> Label:
	var label := Label.new()
	label.text = content
	label.position = Vector2(LEFT, y)
	label.size.x = WIDTH
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT if right else HORIZONTAL_ALIGNMENT_LEFT
	label.add_theme_font_size_override("font_size", px)
	label.add_theme_color_override("font_color", ink)
	if not right:
		label.add_theme_font_override("font", song)
	add_child(label)
	return label

func _button(content: String, x: float, y: float, w: float) -> Button:
	var button := Button.new()
	button.text = content
	button.position = Vector2(x, y)
	button.size = Vector2(w, 48)
	button.toggle_mode = true
	button.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	add_child(button)
	return button

func _choices(key: String, items: Array, y: int, columns: int) -> void:
	const GAP := 9
	var w := (WIDTH + float(GAP)) / columns - GAP
	controls[key] = []
	for i in items.size():
		var x := LEFT + (i % columns) * (w + GAP)
		var btn := _button(items[i], x, y + floori(float(i) / columns) * 57, w)
		btn.pressed.connect(_choose.bind(key, i))
		controls[key].append(btn)

func _choose(key: String, i: int) -> void:
	match key:
		"person":
			active = i
		"stage":
			states[active] = Doll.preset(active, i)
		_:
			states[active][key] = i
	_refresh()

func _toggle_background() -> void:
	states[active].bg = not states[active].bg
	_refresh()

func _reset() -> void:
	_choose("stage", states[active].stage)

func _refresh() -> void:
	var s: Dictionary = states[active]
	portrait.apply(s)
	for key in controls:
		for i in controls[key].size():
			controls[key][i].set_pressed_no_signal(i == s[key])
	transparent.set_pressed_no_signal(not s.bg)
	var changed: bool = s.face != Doll.PRESET_FACES[s.stage] or s.hair != s.stage or s.robe != s.stage
	status.text = "自选搭配" if changed else "原始搭配"
