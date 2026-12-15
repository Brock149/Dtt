from PIL import Image
from pathlib import Path

src = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\pal-squad\transparent"
)
dst = Path(r"c:\Users\broco\Desktop\DTTgame\assets\rewards\pal-squad")
dst.mkdir(parents=True, exist_ok=True)
total = 0
for p in sorted(src.glob("*.png")):
    im = Image.open(p).convert("RGBA")
    im.thumbnail((400, 400), Image.Resampling.LANCZOS)
    out = dst / p.name
    im.save(out, "PNG", optimize=True)
    total += out.stat().st_size
    print(f"{p.name}: {im.size} -> {out.stat().st_size // 1024}KB")
print(f"TOTAL {total / 1024 / 1024:.2f} MB")
face = Image.open(src / "zoom-cheer.png").convert("RGBA")
face.thumbnail((72, 72), Image.Resampling.LANCZOS)
face.save(dst / "zoom-face.png", "PNG", optimize=True)
print("zoom-face", face.size, (dst / "zoom-face.png").stat().st_size)
