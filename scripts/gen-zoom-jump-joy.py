"""
Build ZOOM jump-joy 20-frame WebP bank.

Hard rule: one key pose per frame (no alpha-morph ghosting).
Identity: original zoom-ref + cleaned AI keys that already have white sclera.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "rewards" / "pal-squad-sprites" / "zoom" / "jump-joy"
SAMPLE = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\zoom-jump-joy-samples"
)
ART = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-64df0cb4-e6f4-527c-9c62-4ba3197ce0ad\files\artifacts\assets"
)
REF = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\zoom-jump-ref\zoom-ref.webp"
)

TILE = 512
N = 20
MARGIN = 22


def key_pink_bg(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    pink = (r > 150) & (b > 60) & (g < 185) & (r > g + 30) & (r - b > 25)
    mask = pink.copy()
    mask[1:, :] |= pink[:-1, :]
    mask[:-1, :] |= pink[1:, :]
    mask[:, 1:] |= pink[:, :-1]
    mask[:, :-1] |= pink[:, 1:]
    arr[mask, 3] = 0
    return Image.fromarray(arr, "RGBA")


def content_bbox(img: Image.Image, thresh: int = 12) -> tuple[int, int, int, int]:
    arr = np.array(img)
    a = arr[:, :, 3]
    ys, xs = np.where(a > thresh)
    if len(xs) == 0:
        return 0, 0, img.size[0] - 1, img.size[1] - 1
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def strip_baked_shadow(img: Image.Image) -> Image.Image:
    """Remove soft dark oval near bottom (re-bake later)."""
    arr = np.array(img.convert("RGBA"))
    h = arr.shape[0]
    rgb = arr[:, :, :3].astype(np.int16)
    a = arr[:, :, 3]
    yellowish = (rgb[:, :, 0] > 150) & (rgb[:, :, 1] > 110) & (rgb[:, :, 2] < 150)
    yy = np.arange(h)[:, None]
    lower = yy > int(h * 0.68)
    soft = (
        lower
        & (a > 15)
        & ~yellowish
        & (rgb.max(axis=2) < 150)
        & (np.abs(rgb[:, :, 0] - rgb[:, :, 1]) < 45)
    )
    arr[soft, 3] = 0
    return Image.fromarray(arr, "RGBA")


def fill_hollow_eyes_only(img: Image.Image) -> Image.Image:
    """Fill transparent hollow eye disks on the original ref. Never invent eyes."""
    arr = np.array(img.convert("RGBA"))
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3]
    bx0, by0, bx1, by1 = content_bbox(img)
    # Skip if face already has plenty of white sclera
    face = arr[by0 + int((by1 - by0) * 0.1) : by0 + int((by1 - by0) * 0.45), bx0:bx1]
    if face.size:
        white_n = int(
            (
                (face[:, :, 0] > 220)
                & (face[:, :, 1] > 220)
                & (face[:, :, 2] > 220)
                & (face[:, :, 3] > 180)
            ).sum()
        )
        if white_n >= 600:
            return img

    face_y0 = by0 + int((by1 - by0) * 0.10)
    face_y1 = by0 + int((by1 - by0) * 0.45)
    face_x0 = bx0 + int((bx1 - bx0) * 0.20)
    face_x1 = bx0 + int((bx1 - bx0) * 0.80)
    roi = np.zeros((h, w), dtype=bool)
    roi[face_y0:face_y1, face_x0:face_x1] = True
    hollow = roi & (alpha < 40)

    from collections import deque

    visited = np.zeros((h, w), dtype=bool)
    comps: list[list[tuple[int, int]]] = []
    ys, xs = np.where(hollow)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        if visited[yy, xx]:
            continue
        q = deque([(yy, xx)])
        visited[yy, xx] = True
        cells: list[tuple[int, int]] = []
        while q:
            y, x = q.popleft()
            cells.append((y, x))
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and hollow[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
        if 200 <= len(cells) <= 4500:
            comps.append(cells)
    comps = sorted(comps, key=len, reverse=True)[:2]
    out = Image.fromarray(arr)
    draw = ImageDraw.Draw(out)
    for cells in comps:
        cy = sum(c[0] for c in cells) / len(cells)
        cx = sum(c[1] for c in cells) / len(cells)
        ys_c = [c[0] for c in cells]
        xs_c = [c[1] for c in cells]
        r = max((max(xs_c) - min(xs_c)) / 2.0, (max(ys_c) - min(ys_c)) / 2.0) * 0.92
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))
        pr = r * 0.42
        px, py = cx, cy + r * 0.06
        draw.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(28, 24, 32, 255))
        hr = pr * 0.28
        hx, hy = px - pr * 0.28, py - pr * 0.32
        draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=(255, 255, 255, 255))
    return out


def force_white_sclera_on_black_eyes(img: Image.Image) -> Image.Image:
    """
    If face has large black circular eyes (no white sclera), replace the two
    largest dark face blobs with white sclera + pupil. Skip if white already.
    """
    arr = np.array(img.convert("RGBA"))
    h, w = arr.shape[:2]
    bx0, by0, bx1, by1 = content_bbox(img)
    fy0 = by0 + int((by1 - by0) * 0.08)
    fy1 = by0 + int((by1 - by0) * 0.46)
    fx0 = bx0 + int((bx1 - bx0) * 0.18)
    fx1 = bx0 + int((bx1 - bx0) * 0.82)
    face = arr[fy0:fy1, fx0:fx1]
    white_n = int(
        (
            (face[:, :, 0] > 220)
            & (face[:, :, 1] > 220)
            & (face[:, :, 2] > 220)
            & (face[:, :, 3] > 180)
        ).sum()
    )
    if white_n >= 900:
        return img

    roi = np.zeros((h, w), dtype=bool)
    roi[fy0:fy1, fx0:fx1] = True
    rgb_sum = arr[:, :, :3].astype(np.int32).sum(axis=2)
    blackish = roi & (arr[:, :, 3] > 180) & (rgb_sum < 100)

    from collections import deque

    visited = np.zeros((h, w), dtype=bool)
    comps: list[list[tuple[int, int]]] = []
    ys, xs = np.where(blackish)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        if visited[yy, xx]:
            continue
        q = deque([(yy, xx)])
        visited[yy, xx] = True
        cells: list[tuple[int, int]] = []
        while q:
            y, x = q.popleft()
            cells.append((y, x))
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and blackish[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
        # Eye-sized only (avoid nose/mouth)
        if 500 <= len(cells) <= 12000:
            comps.append(cells)
    comps = sorted(comps, key=len, reverse=True)[:2]
    if len(comps) < 2:
        return img
    out = Image.fromarray(arr)
    draw = ImageDraw.Draw(out)
    for cells in comps:
        cy = sum(c[0] for c in cells) / len(cells)
        cx = sum(c[1] for c in cells) / len(cells)
        ys_c = [c[0] for c in cells]
        xs_c = [c[1] for c in cells]
        r = max((max(xs_c) - min(xs_c)) / 2.0, (max(ys_c) - min(ys_c)) / 2.0) * 0.98
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))
        pr = r * 0.48
        px, py = cx, cy + r * 0.04
        draw.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(28, 24, 32, 255))
        hr = pr * 0.26
        hx, hy = px - pr * 0.28, py - pr * 0.30
        draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=(255, 255, 255, 255))
    return out


def fit_to_tile(img: Image.Image, margin: int = MARGIN) -> Image.Image:
    bx0, by0, bx1, by1 = content_bbox(img)
    crop = img.crop((bx0, by0, bx1 + 1, by1 + 1))
    cw, ch = crop.size
    target = TILE - margin * 2
    scale = min(target / cw, target / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    scaled = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    paste_x = (TILE - nw) // 2
    paste_y = TILE - margin - nh
    canvas.alpha_composite(scaled, (paste_x, paste_y))
    return canvas


def squash_from_bbox(img: Image.Image, sx: float, sy: float) -> Image.Image:
    w, h = img.size
    bx0, by0, bx1, by1 = content_bbox(img)
    cw, ch = bx1 - bx0 + 1, by1 - by0 + 1
    crop = img.crop((bx0, by0, bx1 + 1, by1 + 1))
    nw = max(1, int(round(cw * sx)))
    nh = max(1, int(round(ch * sy)))
    scaled = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    anchor_x = (bx0 + bx1) / 2.0
    anchor_y = float(by1)
    paste_x = int(round(anchor_x - nw / 2.0))
    paste_y = int(round(anchor_y - nh))
    canvas.alpha_composite(scaled, (paste_x, paste_y))
    return canvas


def place_with_lift(img: Image.Image, lift_px: int) -> Image.Image:
    canvas = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    canvas.alpha_composite(img, (0, -int(lift_px)))
    return canvas


def draw_shadow(
    body: Image.Image,
    *,
    ground_y: float,
    height_t: float,
    crouch: float,
) -> Image.Image:
    bx0, _, bx1, _ = content_bbox(body)
    cx = (bx0 + bx1) / 2.0
    sw = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sw)
    scale = (1.0 - 0.70 * height_t) * (1.0 + 0.16 * crouch)
    alpha = int(130 * (1.0 - 0.62 * height_t) * (1.0 + 0.08 * crouch))
    alpha = max(30, min(155, alpha))
    ow = max(40.0, 168.0 * scale)
    oh = max(11.0, 32.0 * scale)
    box = [cx - ow / 2, ground_y - oh / 2, cx + ow / 2, ground_y + oh / 2]
    draw.ellipse(box, fill=(0, 0, 0, alpha))
    sw = sw.filter(ImageFilter.GaussianBlur(radius=3.0 + 4.0 * height_t))
    out = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    out.alpha_composite(sw)
    out.alpha_composite(body)
    return out


def prepare_ai(path: Path, *, force_eyes: bool = False) -> Image.Image:
    img = key_pink_bg(Image.open(path))
    img = strip_baked_shadow(img)
    img = fit_to_tile(img)
    if force_eyes:
        img = force_white_sclera_on_black_eyes(img)
        img = fit_to_tile(img)
    else:
        # Only hollow fill if needed; do not invent eyes on blush
        img = fill_hollow_eyes_only(img)
    return img


def prepare_ref(path: Path) -> Image.Image:
    raw = Image.open(path).convert("RGBA")
    if raw.size != (TILE, TILE):
        raw = raw.resize((TILE, TILE), Image.Resampling.LANCZOS)
    img = fill_hollow_eyes_only(raw)
    return fit_to_tile(img)


def pinkify_black_cheeks(img: Image.Image) -> Image.Image:
    """Turn solid black cheek ovals into ZOOM pink blush (match ref)."""
    arr = np.array(img.convert("RGBA"))
    bx0, by0, bx1, by1 = content_bbox(img)
    fy0 = by0 + int((by1 - by0) * 0.22)
    fy1 = by0 + int((by1 - by0) * 0.55)
    fx0 = bx0 + int((bx1 - bx0) * 0.08)
    fx1 = bx0 + int((bx1 - bx0) * 0.92)
    rgb = arr[:, :, :3].astype(np.int16)
    a = arr[:, :, 3]
    # Smallish dark blobs in cheek band (not pupils — pupils sit inside white)
    # Only replace dark pixels that sit on yellow-adjacent cheek zones:
    # dark AND near yellow fur (dilate yellow, intersect)
    yellow = (rgb[:, :, 0] > 180) & (rgb[:, :, 1] > 140) & (rgb[:, :, 2] < 120) & (a > 180)
    near = yellow.copy()
    near[1:, :] |= yellow[:-1, :]
    near[:-1, :] |= yellow[1:, :]
    near[:, 1:] |= yellow[:, :-1]
    near[:, :-1] |= yellow[:, 1:]
    # expand more
    near2 = near.copy()
    near2[2:, :] |= near[:-2, :]
    near2[:-2, :] |= near[2:, :]
    near2[:, 2:] |= near[:, :-2]
    near2[:, :-2] |= near[:, 2:]
    cheek_band = np.zeros(a.shape, dtype=bool)
    cheek_band[fy0:fy1, fx0:fx1] = True
    dark = (rgb.sum(axis=2) < 140) & (a > 200) & cheek_band & near2
    # Avoid pupils: pupils are surrounded by white, not yellow
    white = (rgb[:, :, 0] > 220) & (rgb[:, :, 1] > 220) & (rgb[:, :, 2] > 220) & (a > 180)
    near_white = white.copy()
    near_white[1:, :] |= white[:-1, :]
    near_white[:-1, :] |= white[1:, :]
    near_white[:, 1:] |= white[:, :-1]
    near_white[:, :-1] |= white[:, 1:]
    blush = dark & ~near_white
    arr[blush, 0] = 255
    arr[blush, 1] = 140
    arr[blush, 2] = 170
    return Image.fromarray(arr, "RGBA")


def load_keys() -> dict[str, Image.Image]:
    # Grounded poses: original ZOOM ref (identity lock) — crouch/land via squash.
    arms = prepare_ref(REF)
    # Airborne fist / fall: AI keys, pinkify cheeks, slightly smaller fit for headroom
    fist = prepare_ai(ART / "zoom-key-fist-peak-v2.jpg", force_eyes=False)
    fist = pinkify_black_cheeks(fist)
    # Extra shrink so peak lift keeps the raised fist on-canvas
    fist = squash_from_bbox(fist, 0.82, 0.82)
    fall = prepare_ai(ART / "zoom-key-fall-v2.jpg", force_eyes=False)
    fall = pinkify_black_cheeks(fall)
    fall = squash_from_bbox(fall, 0.84, 0.84)
    return {
        "stand": arms,
        "crouch": arms,  # squash in timeline
        "launch": arms,
        "fist": fist,
        "fall": fall,
        "land": arms,
    }


def frame_plan(i: int) -> dict:
    """
    20 frames, hard key switch. Max lift keeps head on-canvas.
    Beat: stand → crouch → launch → fist hang → fall → land → recover
    """
    table = [
        # 1-2 stand
        dict(key="stand", lift=0, sx=1.00, sy=1.00, ht=0.00, crouch=0.00),
        dict(key="stand", lift=0, sx=1.03, sy=0.97, ht=0.00, crouch=0.15),
        # 3-5 crouch deepen (same art, squash)
        dict(key="crouch", lift=0, sx=1.08, sy=0.90, ht=0.00, crouch=0.50),
        dict(key="crouch", lift=0, sx=1.14, sy=0.82, ht=0.00, crouch=0.85),
        dict(key="crouch", lift=0, sx=1.16, sy=0.78, ht=0.00, crouch=1.00),
        # 6-7 launch (arms-up stretch + leave ground)
        dict(key="launch", lift=22, sx=0.97, sy=1.06, ht=0.28, crouch=0.30),
        dict(key="launch", lift=42, sx=0.95, sy=1.08, ht=0.50, crouch=0.08),
        # 8-12 fist pump peak hang (AI fist, pre-scaled for headroom)
        dict(key="fist", lift=36, sx=1.00, sy=1.00, ht=0.68, crouch=0.00),
        dict(key="fist", lift=48, sx=0.99, sy=1.01, ht=0.85, crouch=0.00),
        dict(key="fist", lift=58, sx=0.98, sy=1.02, ht=1.00, crouch=0.00),
        dict(key="fist", lift=62, sx=0.98, sy=1.02, ht=1.00, crouch=0.00),
        dict(key="fist", lift=54, sx=0.98, sy=1.01, ht=0.95, crouch=0.00),
        # 13-15 fall
        dict(key="fall", lift=46, sx=0.99, sy=1.01, ht=0.80, crouch=0.00),
        dict(key="fall", lift=32, sx=1.00, sy=1.00, ht=0.55, crouch=0.08),
        dict(key="fall", lift=16, sx=1.02, sy=0.98, ht=0.30, crouch=0.20),
        # 16-18 land squash
        dict(key="land", lift=4, sx=1.10, sy=0.86, ht=0.08, crouch=0.75),
        dict(key="land", lift=0, sx=1.15, sy=0.80, ht=0.00, crouch=0.95),
        dict(key="land", lift=0, sx=1.07, sy=0.90, ht=0.00, crouch=0.45),
        # 19-20 recover (20 matches 01 for seamless loop)
        dict(key="stand", lift=0, sx=1.02, sy=0.98, ht=0.00, crouch=0.12),
        dict(key="stand", lift=0, sx=1.00, sy=1.00, ht=0.00, crouch=0.00),
    ]
    return table[i]

def compose(keys: dict[str, Image.Image], r: dict, ground_y: float) -> Image.Image:
    body = keys[r["key"]]
    body = squash_from_bbox(body, float(r["sx"]), float(r["sy"]))
    if int(r["lift"]):
        body = place_with_lift(body, int(r["lift"]))
    return draw_shadow(
        body,
        ground_y=ground_y,
        height_t=float(r["ht"]),
        crouch=float(r["crouch"]),
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    SAMPLE.mkdir(parents=True, exist_ok=True)

    print("Preparing keys…")
    keys = load_keys()
    for name, im in keys.items():
        im.save(SAMPLE / f"key-{name}.webp", format="WEBP", quality=95, method=4)
        print(f"  {name}: bbox={content_bbox(im)}")

    _, _, _, foot = content_bbox(keys["stand"])
    ground_y = float(min(TILE - 12, foot + 6))

    sample_idx = {0, 3, 4, 6, 9, 10, 13, 16, 19}
    hashes: dict[str, str] = {}
    for i in range(N):
        r = frame_plan(i)
        frame = compose(keys, r, ground_y)
        name = f"{i + 1:02d}.webp"
        dest = OUT / name
        frame.save(dest, format="WEBP", quality=95, method=4)
        if i in sample_idx:
            frame.save(SAMPLE / f"frame-{name}", format="WEBP", quality=95, method=4)
        h = dest.read_bytes()
        hashes[name] = str(len(h))
        print(
            f"{name} key={r['key']} lift={r['lift']} "
            f"sx={r['sx']:.2f} sy={r['sy']:.2f} ht={r['ht']:.2f}"
        )

    dbg = OUT / "_arms-down-debug.webp"
    if dbg.exists():
        dbg.unlink()

    # uniqueness check
    import hashlib

    seen: dict[str, list[str]] = {}
    for p in sorted(OUT.glob("*.webp")):
        digest = hashlib.md5(p.read_bytes()).hexdigest()
        seen.setdefault(digest, []).append(p.name)
    dups = {k: v for k, v in seen.items() if len(v) > 1}
    print("dups:", dups if dups else "none")
    print(f"Wrote {N} frames → {OUT}")


if __name__ == "__main__":
    main()
