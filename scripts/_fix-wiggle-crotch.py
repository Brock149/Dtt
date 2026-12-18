"""Remove third-leg / crotch nubs from WIGGLE jump keys (launch, rise, land-mid).

Raises a smooth U between the outer two feet (~60px above foot tips), fills with
per-column local body color, redraws one crotch outline. No patch transplant.
Backs up once to scripts/art-src/wiggle-jump-joy/_pre-crotch-fix/.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "scripts" / "art-src" / "wiggle-jump-joy"
BAK = ROOT / "_pre-crotch-fix"


def fg_mask(rgb: np.ndarray) -> np.ndarray:
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    return ~((mn > 238) & ((mx - mn) < 22))


def bottom_edge(fg: np.ndarray) -> np.ndarray:
    w = fg.shape[1]
    edge = np.full(w, -1, np.int32)
    for x in range(w):
        ys = np.where(fg[:, x])[0]
        if len(ys):
            edge[x] = int(ys.max())
    return edge


def smooth_edge(edge: np.ndarray, x0: int, x1: int, k: int = 11) -> np.ndarray:
    out = edge.astype(np.float64).copy()
    r = k // 2
    for x in range(x0, x1 + 1):
        if edge[x] < 0:
            continue
        lo, hi = max(x0, x - r), min(x1, x + r)
        vals = edge[lo : hi + 1]
        vals = vals[vals >= 0]
        if len(vals):
            out[x] = float(np.median(vals))
    return out


def find_foot_peaks(edge: np.ndarray, x0: int, x1: int, foot_y: int) -> list[tuple[int, int]]:
    sm = smooth_edge(edge, x0, x1, k=11)
    floor = foot_y - 40
    peaks: list[tuple[int, int]] = []
    for x in range(x0 + 4, x1 - 3):
        if edge[x] < floor:
            continue
        y = sm[x]
        if y < floor:
            continue
        window = sm[x - 4 : x + 5]
        if y >= window.max() - 0.5 and y >= sm[x - 1] and y >= sm[x + 1]:
            if sm[x - 1] >= y - 0.5 and edge[x - 1] >= floor:
                continue
            peaks.append((x, int(edge[x])))
    merged: list[tuple[int, int]] = []
    for p in peaks:
        if not merged or p[0] - merged[-1][0] > 28:
            merged.append(p)
        else:
            if p[1] > merged[-1][1]:
                merged[-1] = p
    return [p for p in merged if p[1] >= foot_y - 18]


def outline_color(rgb: np.ndarray, fg: np.ndarray) -> tuple[int, int, int]:
    s = rgb.sum(axis=2)
    dark = fg & (s < 220)
    if dark.sum() < 50:
        return (15, 70, 75)
    return tuple(int(x) for x in np.median(rgb[dark], axis=0))


def local_body_color(rgb: np.ndarray, x: int, y_hi: int, y_lo: int) -> np.ndarray:
    """Median non-outline body pixel in a column band."""
    band = rgb[max(0, y_hi) : max(0, y_lo), x]
    if len(band) == 0:
        return np.array([160, 226, 203], dtype=np.uint8)
    s = band.sum(axis=1)
    spread = band.max(axis=1) - band.min(axis=1)
    keep = (s > 320) & (s < 720) & (spread < 90)
    if keep.sum() < 3:
        keep = s > 280
    if keep.sum() < 1:
        return np.array([160, 226, 203], dtype=np.uint8)
    return np.median(band[keep], axis=0).astype(np.uint8)


def fix_one(path: Path) -> Image.Image:
    rgb = np.array(Image.open(path).convert("RGB"))
    fg = fg_mask(rgb)
    edge = bottom_edge(fg)
    h, w = rgb.shape[:2]
    xs = np.where(edge >= 0)[0]
    x0, x1 = int(xs.min()), int(xs.max())
    foot_y = int(edge[xs].max())
    peaks = find_foot_peaks(edge, x0, x1, foot_y)
    print(path.name, "peaks", peaks, "foot_y", foot_y)
    if len(peaks) < 2:
        return Image.fromarray(rgb)

    mid_peaks = peaks[1:-1]
    gap_lo = peaks[0][0] + 22
    gap_hi = peaks[-1][0] - 22
    for mx, _ in mid_peaks:
        gap_lo = min(gap_lo, mx - 26)
        gap_hi = max(gap_hi, mx + 26)
    gap_lo = max(gap_lo, peaks[0][0] + 18)
    gap_hi = min(gap_hi, peaks[-1][0] - 18)
    width = max(1, gap_hi - gap_lo)

    # High flat crotch so nothing hangs as a center lobe between the feet.
    # Soft ease only in the outer 12% to meet each foot's inner wall.
    lift = 68.0
    crotch_y = foot_y - lift

    target = np.zeros(w, np.float64)
    for i, x in enumerate(range(gap_lo, gap_hi + 1)):
        t = i / width
        # Almost flat; tiny upward arch at center (concave underbelly)
        arch = 6.0 * (1.0 - 4.0 * (t - 0.5) ** 2)  # +6px higher at center
        # Ease into foot roots over outer 12%
        edge = min(t, 1.0 - t) / 0.12
        edge = float(np.clip(edge, 0.0, 1.0))
        foot_join = crotch_y + 10  # slight drop only at very edge into the foot
        target[x] = (crotch_y - arch) * edge + foot_join * (1.0 - edge)

    for x in range(gap_lo, gap_hi + 1):
        lo, hi = max(gap_lo, x - 4), min(gap_hi, x + 4)
        target[x] = float(np.mean(target[lo : hi + 1]))

    ol = outline_color(rgb, fg)
    print(path.name, f"gap {gap_lo}-{gap_hi}", f"crotch~{int(crotch_y)}")

    out = rgb.copy()

    # Per column: wipe below U, kill crease above, fill with local body color
    clear_up = 60
    for x in range(gap_lo, gap_hi + 1):
        ty = int(round(target[x]))
        fill = local_body_color(rgb, x, ty - clear_up - 30, ty - clear_up)
        # Clear crease band + below
        y_clear0 = max(0, ty - clear_up)
        out[y_clear0:h, x] = 255
        # Fill body down to just above outline
        out[y_clear0 : max(y_clear0 + 1, ty - 2), x] = fill

    # Soften fill horizontally in mid so no vertical banding
    mid_lo = gap_lo + int(0.1 * width)
    mid_hi = gap_hi - int(0.1 * width)
    for x in range(mid_lo, mid_hi + 1):
        ty = int(round(target[x]))
        y0 = max(0, ty - clear_up)
        for y in range(y0, ty - 2):
            x0b, x1b = max(mid_lo, x - 2), min(mid_hi, x + 2)
            out[y, x] = np.median(out[y, x0b : x1b + 1], axis=0)

    # Draw crotch outline
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    pts = [(x, int(round(target[x]))) for x in range(gap_lo, gap_hi + 1)]
    draw.line(pts, fill=ol + (255,), width=3, joint="curve")
    overlay = overlay.filter(ImageFilter.GaussianBlur(0.35))
    base = Image.fromarray(out).convert("RGBA")
    arr = np.array(Image.alpha_composite(base, overlay).convert("RGB"))

    # White below outline; scrub dark crumbs in clear band
    for x in range(gap_lo, gap_hi + 1):
        ty = int(round(target[x]))
        arr[ty + 2 : h, x] = 255
        if mid_lo <= x <= mid_hi:
            for y in range(max(0, ty - clear_up), ty - 2):
                if int(arr[y, x].sum()) < 280:
                    arr[y, x] = local_body_color(arr, x, ty - clear_up - 20, ty - clear_up)

    edge2 = bottom_edge(fg_mask(arr))
    for x in range(gap_lo, gap_hi + 1):
        ty = int(round(target[x]))
        if edge2[x] > ty + 2:
            arr[ty + 2 : edge2[x] + 5, x] = 255

    return Image.fromarray(arr)


def main() -> None:
    BAK.mkdir(exist_ok=True)
    for name in ("launch", "rise", "land-mid"):
        src = ROOT / f"{name}.jpg"
        bak = BAK / f"{name}.jpg"
        if not bak.exists():
            Image.open(src).save(bak, quality=95)
        fixed = fix_one(bak)
        fixed.save(src, quality=95)
        print("wrote", src)

    print("\n--- after peaks ---")
    for name in ("takeoff-mid", "launch", "rise", "land-mid"):
        a = np.array(Image.open(ROOT / f"{name}.jpg").convert("RGB"))
        edge = bottom_edge(fg_mask(a))
        xs = np.where(edge >= 0)[0]
        peaks = find_foot_peaks(edge, int(xs.min()), int(xs.max()), int(edge[xs].max()))
        print(name, len(peaks), peaks)


if __name__ == "__main__":
    main()
