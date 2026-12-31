"""生成快捷启动图标（PNG + ICO）。用法：python3 dev/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "src-tauri" / "icons"
ICONS.mkdir(parents=True, exist_ok=True)

SIZE = 512
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# 底板：暖深色命令面板
d.rounded_rectangle((36, 48, 476, 476), radius=104, fill=(38, 34, 30, 255))
d.rounded_rectangle((36, 48, 476, 476), radius=104, outline=(232, 181, 44, 255), width=14)
# 顶部输入条
d.rounded_rectangle((92, 108, 420, 172), radius=32, fill=(58, 52, 45, 255))
d.rounded_rectangle((118, 130, 250, 150), radius=10, fill=(232, 181, 44, 235))

# 放大镜
cx, cy, r = 228, 300, 82
d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(250, 243, 226, 255), width=22)
d.line((cx + 58, cy + 58, cx + 118, cy + 118), fill=(250, 243, 226, 255), width=26)

# 放大镜里的闪电
bolt = [(232, 238), (196, 304), (226, 304), (214, 360), (264, 288), (232, 288), (248, 238)]
d.polygon(bolt, fill=(232, 181, 44, 255))

img.save(ICONS / "icon.png")
for size, name in ((32, "32x32.png"), (128, "128x128.png"), (256, "128x128@2x.png"), (512, "icon-512.png")):
    img.resize((size, size), Image.LANCZOS).save(ICONS / name)
img.resize((256, 256), Image.LANCZOS).save(
    ICONS / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
)
print("icons written to", ICONS)
