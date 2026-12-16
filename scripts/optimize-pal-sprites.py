"""Build crisp 512px horizontal sprite sheets for Pal Squad actions.

Source frames are already 512×512 — do not downscale. Prefer high-quality
WebP; fall back to optimized PNG when WebP is not smaller.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

SRC = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\pal-squad-sprites"
)
DST = Path(r"c:\Users\broco\Desktop\DTTgame\assets\rewards\pal-squad-sprites")
CHARS = ["zoom", "pop", "gigi", "boba", "wiggle"]
ACTIONS = ["cheer-jump", "dance", "clap", "spin-wave", "bounce-wiggle"]
TILE = 512
N = 20


def main() -> None:
    DST.mkdir(parents=True, exist_ok=True)
    # Clear old soft 256 assets.
    for old in DST.rglob("*-sheet.*"):
        old.unlink(missing_ok=True)

    total = 0
    for char in CHARS:
        (DST / char).mkdir(exist_ok=True)
        for action in ACTIONS:
            frames = []
            for i in range(1, N + 1):
                p = SRC / char / f"{char}-{action}-{i:02d}.png"
                im = Image.open(p).convert("RGBA")
                if im.size != (TILE, TILE):
                    im = im.resize((TILE, TILE), Image.Resampling.LANCZOS)
                frames.append(im)

            sheet = Image.new("RGBA", (TILE * N, TILE), (0, 0, 0, 0))
            for i, fr in enumerate(frames):
                sheet.paste(fr, (i * TILE, 0), fr)

            out_png = DST / char / f"{char}-{action}-sheet.png"
            sheet.save(out_png, format="PNG", optimize=True, compress_level=9)
            png_sz = out_png.stat().st_size

            out_webp = DST / char / f"{char}-{action}-sheet.webp"
            # High quality lossy — much sharper than q80 @ 256.
            sheet.save(out_webp, format="WEBP", lossless=False, quality=95, method=6)
            webp_sz = out_webp.stat().st_size

            if webp_sz <= png_sz:
                out_png.unlink(missing_ok=True)
                keep_sz, fmt = webp_sz, "webp"
            else:
                out_webp.unlink(missing_ok=True)
                keep_sz, fmt = png_sz, "png"
            total += keep_sz
            print(f"{char}-{action}: {keep_sz / 1024:.0f}KB {fmt}")

    print(f"TOTAL {total / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()
