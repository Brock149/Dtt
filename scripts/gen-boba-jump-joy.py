"""
Build the BOBA jump-joy frame bank from the same beat skeleton as ZOOM/POP/GIGI:
takeoff → Y-arm jump → land squash. Jump-only loop; no trailing stand pads.

Key poses live in scripts/art-src/boba-jump-joy/*.jpg. Discrete full-body BOBA stills
from the BOBA character bible (lilac blob + face locks: crescent eyes, pink blush,
pink tongue, dual antennae). New drawings — do NOT warp ZOOM/POP/GIGI pixels.

The script:
  1. cuts each key off the white background with a flood fill from the image border
     that stops at BOBA's dark outline (luminance soft fringe — lilac-safe);
  2. strips any AI-baked ground shadow so we can re-bake a stable oval on the tile;
  3. scales every key so blush↔blush spacing is identical (same camera distance; no face pop);
  4. places keys on a 512 tile following FRAMES (jump height + lower-body squash);
  5. bakes an oval ground shadow that shrinks and fades while BOBA is in the air;
  6. rewrites the boba 'cheer-jump' list in assets/rewards/spriteFrames.ts
     using PLAYBACK_ORDER (1…N-2 sequential, then N, N-1, N land bounce).

Usage:
  python scripts/gen-boba-jump-joy.py                 # write frames + frame list
  python scripts/gen-boba-jump-joy.py --preview DIR   # also write GIFs/stills to DIR
"""
from __future__ import annotations

import argparse
import hashlib
import re
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
KEY_DIR = ROOT / "scripts" / "art-src" / "boba-jump-joy"
OUT = ROOT / "assets" / "rewards" / "pal-squad-sprites" / "boba" / "jump-joy"
FRAMES_TS = ROOT / "assets" / "rewards" / "spriteFrames.ts"

TILE = 512
# Boba uses blush centers as face anchors (crescent eyes are thin arcs).
# Scale locks blush↔blush distance (same camera distance as ZOOM/POP/GIGI eye lock).
# Match mid-air (air-y) face size so takeoff/land stills don't read as closer to camera.
EYE_DIST = 80.0  # px between blush centers on the 512 tile (face / camera-distance lock)
CENTER_X = 256.0
GROUND_Y = 485.0  # feet bottom when standing
TOP_MARGIN = 3
MIN_AIR = 2  # airborne frames keep at least this gap between feet and ground

# Character-bible prompts used to regenerate any key (face locks always):
# crescent eyes, pink blush, pink tongue, lilac Boba blob + dual antennae.
KEY_PROMPTS = {
    "stand": "neutral stand, arms relaxed at sides, feet flat, front view",
    "takeoff-mid": "takeoff mid: arms near horizontal, legs mid extension, feet planted",
    "launch": "push-off into jump, arms rising toward Y, toes leaving floor",
    "rise": "rising mid-air, arms in Y, legs nearly straight dangling, feet off ground",
    "air-mid-legs": "mid-air Y arms, knees mid-bent (~45°) between straight and ~90° tuck",
    "air-y": "apex jump-for-joy, big Y arms overhead, knees ~90° tuck, feet off ground",
    "fall": "falling from jump, Y arms still high, feet still off ground",
    "fall-low-arms": "late fall: arms near horizontal (descending), legs mostly extended, toes nearly down",
    "land-touch": "first plant mid: arms halfway between horizontal and belly, legs extended, toes just contacting",
    "land-mid": "land contact: legs full extension feet flat, arms below horizontal toward belly",
    "land-squash": "land squash, deep knee bend, feet flat, paws in front of chest",
}

def playback_order(asset_count: int) -> list[int]:
    """1-based asset indices: 1…N-2 sequential, then N, N-1, N (land bounce)."""
    if asset_count < 3:
        return list(range(1, asset_count + 1))
    # End: …, N-3, N-2, N, N-1, N  (was pre-cut 14,15,17,16,17 with dup 17)
    return list(range(1, asset_count - 1)) + [asset_count, asset_count - 1, asset_count]


# (key, eye lift above the standing eye line in px or None = feet on the ground,
#  lower-body vertical squash/stretch). ~16 assets @ SPRITE_FPS; playback ends with
# land bounce N, N-1, N (deep squash → recover → deep). Crouch unload frames removed.
# Beat: takeoff (arms~horizontal) → rise → mid-leg tuck → Y apex → mid-leg untuck
# → fall → late fall arms~horizontal → land-touch (arms mid-descent + first plant)
# → land-mid arms below horizontal → squash bounce.
# No crouch bank; no crouch-mid pink-pad hands; no trailing land-smile / T-pose pads.
FRAMES: list[tuple[str, float | None, float]] = [
    ("takeoff-mid", None, 1.00),  # arms near horizontal; plant toes
    ("launch", 22, 1.00),
    ("rise", 55, 1.00),
    ("air-mid-legs", 75, 1.00),  # legs mid straight→~90°
    ("air-y", 95, 1.00),
    ("air-y", 110, 1.00),
    ("air-y", 105, 1.00),
    ("air-y", 88, 1.00),
    ("air-mid-legs", 72, 1.00),  # reverse: legs mid ~90°→straight
    ("fall", 60, 1.00),
    ("fall", 36, 1.02),
    ("fall", 16, 1.04),  # air→land in-between
    ("fall-low-arms", 7, 1.05),  # arms nearer horizontal before land
    ("land-touch", None, 1.00),  # mid: arms halfway horizontal→belly; toes plant
    ("land-mid", None, 1.00),  # arms below horizontal; feet flat
    ("land-squash", None, 0.90),
    ("land-squash", None, 0.94),
]


# ---------------------------------------------------------------- matting


def _flood_from_border(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    out = np.zeros((h, w), bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not out[y, x]:
                out[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not out[y, x]:
                out[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                q.append((ny, nx))
    return out


def _label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    for y, x in zip(*np.where(mask)):
        if lab[y, x]:
            continue
        n += 1
        lab[y, x] = n
        q = deque([(y, x)])
        while q:
            cy, cx = q.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    q.append((ny, nx))
    return lab, n


def _dilate(m: np.ndarray, r: int) -> np.ndarray:
    out = m.copy()
    for _ in range(r):
        g = out.copy()
        g[1:, :] |= out[:-1, :]
        g[:-1, :] |= out[1:, :]
        g[:, 1:] |= out[:, :-1]
        g[:, :-1] |= out[:, 1:]
        out = g
    return out


def _fill_holes(comp: np.ndarray) -> np.ndarray:
    ys, xs = np.where(comp)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = np.pad(~comp[y0:y1, x0:x1], 1, constant_values=True)
    outside = _flood_from_border(pad)[1:-1, 1:-1]
    out = comp.copy()
    out[y0:y1, x0:x1] |= ~outside
    return out


def _enclosed_gaps(rgb: np.ndarray, near_white: np.ndarray, bg: np.ndarray) -> np.ndarray:
    """White pockets sealed off by limbs (background seen through a loop), not eyes/shines."""
    lab, n = _label(near_white & ~bg)
    gaps = np.zeros_like(bg)
    s = rgb.sum(axis=2)
    spread = rgb.max(axis=2) - rgb.min(axis=2)
    pupil_like = (s < 170) & (spread < 50)
    # BOBA body is lilac/lavender — treat as "character" for gap rejection.
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    lilac = (b > 140) & (r > 140) & (g > 120) & (b + 10 >= g)
    for i in range(1, n + 1):
        comp = lab == i
        if comp.sum() < 40:
            continue
        around = _dilate(_fill_holes(comp), 12) & ~comp
        if pupil_like[around].mean() > 0.10:
            continue  # eye shine next to dark iris, or a shine on a pupil
        if lilac[around].mean() > 0.12:
            gaps |= comp
    return gaps


def matte_white(path: Path) -> Image.Image:
    rgb = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    near_white = (mn > 222) & ((mx - mn) < 28)
    bg = _flood_from_border(near_white)
    bg |= _enclosed_gaps(rgb, near_white, bg)
    band = _dilate(bg, 2) & ~bg
    # Luminance soft fringe: lilac BOBA is cool-purple; avoid color-channel-only soft.
    lum = rgb.mean(axis=2)
    soft = np.clip((255.0 - lum) / 185.0, 0.0, 1.0)
    alpha = np.where(bg, 0.0, 1.0)
    alpha = np.where(band, soft, alpha)
    a3 = alpha[..., None]
    with np.errstate(divide="ignore", invalid="ignore"):
        fg = np.clip((rgb - (1.0 - a3) * 255.0) / np.maximum(a3, 1e-3), 0, 255)
    out_rgb = np.where(a3 > 0.999, rgb, fg)
    rgba = np.dstack([out_rgb, alpha * 255.0]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def strip_baked_shadow(img: Image.Image) -> Image.Image:
    """Remove soft gray oval shadows AI baked under feet so we can re-bake on the tile."""
    arr = np.array(img).astype(np.float32)
    rgb, a = arr[:, :, :3], arr[:, :, 3]
    ys, xs = np.where(a > 8)
    if len(ys) == 0:
        return img
    y0, y1 = int(ys.min()), int(ys.max())
    band0 = y0 + int(0.62 * (y1 - y0))
    band_rgb = rgb[band0:]
    band_a = a[band0:]
    mn = band_rgb.min(axis=2)
    mx = band_rgb.max(axis=2)
    r, g, b = band_rgb[:, :, 0], band_rgb[:, :, 1], band_rgb[:, :, 2]
    gray = (band_a > 8) & ((mx - mn) < 28) & (mn > 40) & (mn < 210) & ((b + 8) >= r)
    # Keep lilac body / antennae / pink blush; only kill desaturated gray blobs.
    lilacy = (b > 140) & (r > 140) & (g > 110) & (b + 15 >= g)
    pinkish = (r > 170) & (g < 170) & (b > 100) & (r > g + 25)
    keep = lilacy | pinkish
    kill = gray & ~keep
    # Also drop very soft semi-transparent gray fringe under the feet.
    soft = (band_a > 0) & (band_a < 140) & ((mx - mn) < 35) & (mn < 200) & ~keep
    kill |= soft
    a2 = a.copy()
    a2[band0:][kill] = 0
    out = arr.copy()
    out[:, :, 3] = a2
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")


# ---------------------------------------------------------------- measuring


def find_eye_centers(img: Image.Image) -> tuple[tuple[float, float], tuple[float, float]]:
    """Face anchors = the two bright pink cheek blush ovals (crescent eyes are thin arcs).

    Rejects the open-mouth tongue (center, orange-leaning) which otherwise wins on size
    and collapses blush↔blush distance on some mid-air keys.
    """
    arr = np.array(img).astype(np.int32)
    a = arr[:, :, 3]
    rgb = arr[:, :, :3]
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    # Magenta-leaning cheek blush (b > g); orange tongue fails this.
    pink = (
        (a > 180)
        & (r > 175)
        & (g < 175)
        & (b > 80)
        & (r > g + 25)
        & (r >= b - 10)
        & (b > g + 8)
    )
    ys, xs = np.where(a > 200)
    if len(ys) == 0:
        raise RuntimeError("empty silhouette")
    y0, y1 = int(ys.min()), int(ys.max())
    xmid = (float(xs.min()) + float(xs.max())) / 2.0
    sil_w = float(xs.max() - xs.min())
    # Blush sits in the upper face band (below antennae, above mouth).
    pink[: int(y0 + 0.08 * (y1 - y0))] = False
    pink[int(y0 + 0.55 * (y1 - y0)) :] = False
    lab, n = _label(pink)
    found = []
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(ys) < 60:
            continue
        x0, x1, yy0, yy1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
        bw, bh = x1 - x0 + 1, yy1 - yy0 + 1
        aspect = bw / max(bh, 1)
        cx, cy = (x0 + x1) / 2.0, (yy0 + yy1) / 2.0
        # Tongue / mouth sits near body center-x — skip those blobs.
        if abs(cx - xmid) < 0.10 * sil_w:
            continue
        if not (0.45 < aspect < 2.4):
            continue
        if not (60 < len(ys) < 25000):
            continue
        found.append((len(ys), cx, cy))
    found.sort(reverse=True)
    if len(found) < 2:
        raise RuntimeError("could not find both blush anchors")
    best = None
    for i in range(len(found)):
        for j in range(i + 1, min(len(found), i + 6)):
            (_, ax, ay), (_, bx, by) = found[i], found[j]
            dx = abs(ax - bx)
            dy = abs(ay - by)
            # True cheeks are face-width apart; near blobs are tongue/freckle false pairs.
            if dx < 80 or dy > 55:
                continue
            pair_score = found[i][0] + found[j][0] + dx * 2 - dy * 20
            if best is None or pair_score > best[0]:
                best = (pair_score, (ax, ay), (bx, by))
    if best is None:
        (_, ax, ay), (_, bx, by) = found[:2]
        left, right = sorted([(ax, ay), (bx, by)])
        return left, right
    left, right = sorted([best[1], best[2]])
    return left, right


def _alpha_bbox(img: Image.Image, thresh: int = 128) -> tuple[int, int, int, int]:
    a = np.array(img)[:, :, 3]
    ys, xs = np.where(a > thresh)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def _feet_center_x(img: Image.Image) -> float:
    """Midpoint between the outer edges of both feet (lowest band of the silhouette)."""
    a = np.array(img)[:, :, 3]
    ys, xs = np.where(a > 128)
    sel = ys > ys.max() - 0.25 * EYE_DIST
    return (float(xs[sel].min()) + float(xs[sel].max())) / 2.0


class Key:
    def __init__(self, name: str) -> None:
        self.name = name
        big = strip_baked_shadow(matte_white(KEY_DIR / f"{name}.jpg"))
        (lx, ly), (rx, ry) = find_eye_centers(big)
        s = EYE_DIST / float(np.hypot(rx - lx, ry - ly))
        size = (round(big.width * s), round(big.height * s))
        self.img = big.convert("RGBa").resize(size, Image.Resampling.LANCZOS).convert("RGBA")
        self.eye = ((lx + rx) / 2.0 * s, (ly + ry) / 2.0 * s)
        self.tilt = float(np.degrees(np.arctan2(ry - ly, rx - lx)))
        self.blush_dist = float(np.hypot(rx - lx, ry - ly) * s)


def squash_lower(key: Key, sy: float) -> tuple[Image.Image, tuple[float, float]]:
    """Scale only the body below the mouth vertically, so the face is never distorted."""
    img = key.img
    if abs(sy - 1.0) < 1e-3:
        return img, key.eye
    split = int(round(key.eye[1] + 0.95 * EYE_DIST))
    upper = img.crop((0, 0, img.width, split))
    lower = img.crop((0, split, img.width, img.height))
    new_h = max(1, round(lower.height * sy))
    lower = lower.convert("RGBa").resize((img.width, new_h), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (img.width, split + new_h), (0, 0, 0, 0))
    out.paste(upper, (0, 0))
    out.paste(lower.convert("RGBA"), (0, split))
    return out, key.eye


# ---------------------------------------------------------------- composing


def draw_shadow(canvas: Image.Image, cx: float, height_px: float, crouch: bool) -> None:
    t = min(1.0, max(0.0, height_px / 95.0))
    w = 196.0 * (1.0 - 0.42 * t) * (1.06 if crouch else 1.0)
    h = 30.0 * (1.0 - 0.30 * t)
    alpha = int(round(78 * (1.0 - 0.55 * t)))
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cy = GROUND_Y + 2.0
    ImageDraw.Draw(layer).ellipse(
        [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], fill=(40, 24, 10, alpha)
    )
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(3.0 + 2.5 * t)))


def compose(keys: dict[str, Key], stand_eye_y: float, shadow_x: float, spec) -> dict:
    """Grounded frames plant the feet (no sliding); airborne frames center the head."""
    name, lift, sy = spec
    key = keys[name]
    body, eye = squash_lower(key, sy)
    bx0, by0, bx1, by1 = _alpha_bbox(body)
    note = ""
    if lift is None:
        dx = CENTER_X - _feet_center_x(body)
        dy = GROUND_Y - by1
    else:
        dx = CENTER_X - eye[0]
        dy = (stand_eye_y - lift) - eye[1]
        if by0 + dy < TOP_MARGIN:
            note = f"clamped down {TOP_MARGIN - (by0 + dy):.1f}px (tile top)"
            dy = TOP_MARGIN - by0
        if by1 + dy > GROUND_Y - MIN_AIR:
            note = f"clamped up {(by1 + dy) - (GROUND_Y - MIN_AIR):.1f}px (feet)"
            dy = GROUND_Y - MIN_AIR - by1
    ox, oy = int(round(dx)), int(round(dy))
    feet_y = by1 + oy
    top_y = by0 + oy
    height = max(0.0, GROUND_Y - feet_y)
    canvas = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    draw_shadow(canvas, shadow_x, height, crouch=lift is None and name != "stand")
    # Key images carry transparent margins that can hang off the tile; crop them away.
    crop = body.crop((max(0, -ox), max(0, -oy), body.width, body.height))
    canvas.alpha_composite(crop, (max(0, ox), max(0, oy)))
    return dict(
        img=canvas, top=top_y, feet=feet_y, left=bx0 + ox, right=bx1 + ox, air=height, note=note
    )


# ---------------------------------------------------------------- outputs


def write_frames(frames: list[Image.Image]) -> list[Path]:
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()
    paths = []
    for i, fr in enumerate(frames, 1):
        p = OUT / f"{i:02d}.webp"
        fr.save(p, format="WEBP", quality=95, method=6)
        paths.append(p)
    return paths


def update_frame_list(count: int) -> None:
    src = FRAMES_TS.read_text(encoding="utf-8")
    boba_at = src.index("  boba: {")
    start = src.index("'cheer-jump': [", boba_at)
    end = src.index("],", start)
    order = playback_order(count)
    n = count
    comment = (
        "    // BOBA celebration = jump-joy Y-arm hop bank (crescent eyes + oval shadow).\n"
        f"    // Playback: 1…{n - 2} takeoff→land-mid, then {n},{n - 1},{n} land bounce.\n"
    )
    reqs = ",\n".join(
        f"      require('./pal-squad-sprites/boba/jump-joy/{i:02d}.webp')" for i in order
    )
    # Drop stale Playback/cheer-jump comments immediately above the array, then rewrite.
    ahead_start = max(0, start - 280)
    ahead = src[ahead_start:start]
    drop = re.search(
        r"(?:[ \t]*//[^\n]*\n)*[ \t]*$",
        ahead,
    )
    cut = ahead_start + drop.start() if drop else start
    src = src[:cut] + comment + "    'cheer-jump': [\n" + reqs + "\n    " + src[end:]
    FRAMES_TS.write_text(src, encoding="utf-8")


def _on_bg(fr: Image.Image, color: tuple[int, int, int]) -> Image.Image:
    bg = Image.new("RGBA", fr.size, color + (255,))
    bg.alpha_composite(fr)
    return bg.convert("RGB")


def write_gif(frames: list[Image.Image], path: Path, color: tuple[int, int, int], fps: int) -> None:
    rgb = [_on_bg(f, color) for f in frames]
    strip = Image.new("RGB", (TILE, TILE * len(rgb)))
    for i, f in enumerate(rgb):
        strip.paste(f, (0, i * TILE))
    pal = strip.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in rgb]
    q[0].save(
        path,
        save_all=True,
        append_images=q[1:],
        duration=round(1000 / fps),
        loop=0,
        disposal=1,
        optimize=False,
    )


def write_contact(frames: list[Image.Image], path: Path, labels: list[str]) -> None:
    cols, cell = 5, 256
    rows = (len(frames) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * (cell + 20)), (247, 241, 232))
    d = ImageDraw.Draw(sheet)
    for i, fr in enumerate(frames):
        x, y = (i % cols) * cell, (i // cols) * (cell + 20)
        tile = _on_bg(fr, (255, 253, 249)).resize((cell, cell), Image.Resampling.LANCZOS)
        sheet.paste(tile, (x, y + 20))
        d.rectangle([x, y + 20, x + cell - 1, y + 20 + cell - 1], outline=(220, 210, 195))
        d.text((x + 6, y + 4), labels[i], fill=(60, 50, 40))
    sheet.save(path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", type=Path, default=None)
    ap.add_argument("--fps", type=int, default=12)
    args = ap.parse_args()

    names = sorted({spec[0] for spec in FRAMES} | {"stand"})  # stand = eye/ground baseline only
    keys = {n: Key(n) for n in names}
    for n in names:
        k = keys[n]
        print(f"key {n:11s} eye=({k.eye[0]:.1f},{k.eye[1]:.1f}) tilt={k.tilt:+.1f}deg size={k.img.size}")

    # Standing eye line from mid-air body height (air-y), not the stand key.
    # Face-scale lock keeps camera distance; chibi-closer stand/land stills must not
    # pull stand_eye_y up or apex frames clamp into the floor.
    ref = keys["air-y"]
    _, _, _, rb = _alpha_bbox(ref.img)
    stand_eye_y = GROUND_Y - (rb - ref.eye[1])
    shadow_x = CENTER_X
    print(
        f"stand_eye_y={stand_eye_y:.1f} (from air-y eye→feet={rb - ref.eye[1]:.1f}; "
        f"blush_dist≈{ref.blush_dist:.1f})"
    )

    results = [compose(keys, stand_eye_y, shadow_x, spec) for spec in FRAMES]
    for i, (spec, r) in enumerate(zip(FRAMES, results), 1):
        print(
            f"{i:02d} {spec[0]:11s} lift={spec[1]!s:>5} sy={spec[2]:.3f} "
            f"top={r['top']:4d} feet={r['feet']:4d} air={r['air']:5.1f} "
            f"x={r['left']}..{r['right']} {r['note']}"
        )
        if r["top"] < TOP_MARGIN or r["left"] < 2 or r["right"] > TILE - 3:
            raise SystemExit(f"frame {i:02d} touches the tile edge")
        if spec[1] is not None and r["air"] < 1:
            raise SystemExit(f"frame {i:02d} is meant to be airborne but feet touch ground")

    frames = [r["img"] for r in results]
    paths = write_frames(frames)
    digests = [hashlib.md5(p.read_bytes()).hexdigest() for p in paths]
    print(f"wrote {len(paths)} frames -> {OUT} ({sum(p.stat().st_size for p in paths) / 1024:.0f} KB)")
    print("unique frames:", len(set(digests)))
    update_frame_list(len(paths))
    order = playback_order(len(paths))
    print(
        f"updated boba cheer-jump list in {FRAMES_TS.name} "
        f"({len(paths)} assets → {len(order)} playback: {','.join(map(str, order))})"
    )

    if args.preview:
        prev = args.preview
        prev.mkdir(parents=True, exist_ok=True)
        play_frames = [frames[i - 1] for i in order]
        play_labels = [f"{i:02d} {FRAMES[i - 1][0]}" for i in order]
        write_gif(play_frames, prev / "jump-joy-preview.gif", (255, 253, 249), args.fps)
        write_gif(play_frames, prev / "jump-joy-preview-lilac.gif", (186, 156, 220), args.fps)
        write_contact(play_frames, prev / "jump-joy-all-frames.png", play_labels)
        # Also copy packed webp frames into the preview folder for review.
        frames_dir = prev / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        for i, fr in enumerate(frames, 1):
            fr.save(frames_dir / f"{i:02d}.webp", format="WEBP", quality=95, method=6)
        print(f"preview -> {prev} (playback order)")


if __name__ == "__main__":
    main()
