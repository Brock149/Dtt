"""Restore continuous crotch on WIGGLE jump keys (launch / rise / land-mid).

Source keys have a white screen-tear gap between the legs (and often a mid nub).
Rebuild a smooth U like takeoff-mid / land-touch via polygon fill + outline stroke:
solid body above, dark outline on the U, white only below. Keep 2 outer legs.

Always reads from _pre-crotch-fix/ backups. Does NOT restore bak pixels inside the
seal band (that would bring the tear back).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "scripts" / "art-src" / "wiggle-jump-joy"
BAK = ROOT / "_pre-crotch-fix"

LIFTS = {
    "launch": 50.0,
    "rise": 72.0,
    "land-mid": 50.0,
}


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


def body_color_global(rgb: np.ndarray, fg: np.ndarray, y0: int, y1: int) -> np.ndarray:
    band = rgb[y0:y1]
    mask = fg[y0:y1]
    s = band.sum(axis=2)
    spread = band.max(axis=2) - band.min(axis=2)
    keep = mask & (s > 360) & (s < 700) & (spread < 80)
    if keep.sum() < 30:
        keep = mask & (s > 320) & (s < 720)
    if keep.sum() < 1:
        return np.array([160, 226, 203], dtype=np.uint8)
    return np.median(band[keep], axis=0).astype(np.uint8)


def build_u(
    left: int, right: int, foot_y: int, lift: float, w: int, mid_peaks: list[tuple[int, int]]
):
    gap_lo = left + 30
    gap_hi = right - 30
    for mx, _ in mid_peaks:
        gap_lo = min(gap_lo, mx - 45)
        gap_hi = max(gap_hi, mx + 45)
    gap_lo = max(gap_lo, left + 18)
    gap_hi = min(gap_hi, right - 18)
    width = max(1, gap_hi - gap_lo)
    crotch_y = foot_y - lift
    target = np.full(w, -1.0, np.float64)
    for i, x in enumerate(range(gap_lo, gap_hi + 1)):
        t = i / width
        arch = 5.0 * (1.0 - 4.0 * (t - 0.5) ** 2)
        et = min(t, 1.0 - t) / 0.22
        et = float(np.clip(et, 0.0, 1.0))
        et = et * et * (3 - 2 * et)
        # Join above the sole so the U doesn't mint false foot peaks at the edges
        foot_join = foot_y - 18
        target[x] = (crotch_y - arch) * et + foot_join * (1.0 - et)
    for x in range(gap_lo, gap_hi + 1):
        lo, hi = max(gap_lo, x - 5), min(gap_hi, x + 5)
        target[x] = float(np.mean(target[lo : hi + 1]))
    return gap_lo, gap_hi, target, crotch_y


def fix_one(path: Path, key_name: str) -> Image.Image:
    orig = np.array(Image.open(path).convert("RGB"))
    fg = fg_mask(orig)
    edge = bottom_edge(fg)
    h, w = orig.shape[:2]
    xs = np.where(edge >= 0)[0]
    x0, x1 = int(xs.min()), int(xs.max())
    foot_y = int(edge[xs].max())
    peaks = find_foot_peaks(edge, x0, x1, foot_y)
    print(path.name, "peaks", peaks, "foot_y", foot_y)

    left_x, right_x = peaks[0][0], peaks[-1][0]
    mid_peaks = peaks[1:-1] if len(peaks) >= 3 else []
    lift = LIFTS.get(key_name, 50.0)
    gap_lo, gap_hi, target, crotch_y = build_u(left_x, right_x, foot_y, lift, w, mid_peaks)
    ol = outline_color(orig, fg)
    body = body_color_global(orig, fg, foot_y - 180, foot_y - 80)
    print(
        path.name,
        f"gap {gap_lo}-{gap_hi}",
        f"crotch~{int(crotch_y)}",
        f"lift~{lift}",
        f"body={tuple(int(x) for x in body)}",
    )

    base = Image.fromarray(orig).convert("RGBA")

    wipe = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wipe)
    wipe_poly = [(gap_lo, int(round(target[gap_lo])) - 2)]
    for x in range(gap_lo, gap_hi + 1):
        wipe_poly.append((x, int(round(target[x])) - 2))
    wipe_poly += [(gap_hi, h), (gap_lo, h)]
    wd.polygon(wipe_poly, fill=(255, 255, 255, 255))
    arr = np.array(Image.alpha_composite(base, wipe).convert("RGB"))

    top_y = int(crotch_y - 40)
    poly = [(gap_lo, top_y)]
    for x in range(gap_lo, gap_hi + 1):
        poly.append((x, int(round(target[x]))))
    poly.append((gap_hi, top_y))
    fill_img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(fill_img).polygon(
        poly, fill=(int(body[0]), int(body[1]), int(body[2]), 255)
    )
    arr = np.array(Image.alpha_composite(Image.fromarray(arr).convert("RGBA"), fill_img).convert("RGB"))

    # Outside gap: keep bak. Inside gap: do NOT restore bak seal-band (holes live there).
    for x in range(w):
        if x < gap_lo or x > gap_hi:
            arr[:, x] = orig[:, x]
            continue
        ty = int(round(target[x]))
        restore_to = max(0, min(ty - 40, top_y - 2))
        arr[:restore_to, x] = orig[:restore_to, x]
        if ty + 2 < h:
            arr[ty + 2 :, x] = 255

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(overlay).line(
        [(x, int(round(target[x]))) for x in range(gap_lo, gap_hi + 1)],
        fill=ol + (255,),
        width=5,
        joint="curve",
    )
    overlay = overlay.filter(ImageFilter.GaussianBlur(0.35))
    arr = np.array(Image.alpha_composite(Image.fromarray(arr).convert("RGBA"), overlay).convert("RGB"))

    ol_a = np.array(ol, dtype=np.uint8)
    for x in range(gap_lo, gap_hi + 1):
        ty = int(round(target[x]))
        for y in range(max(0, ty - 5), ty):
            arr[y, x] = body
        arr[ty, x] = ol_a
        if ty + 1 < h:
            arr[ty + 1, x] = ((ol_a.astype(np.int16) + 255) // 2).astype(np.uint8)
        if ty + 2 < h:
            arr[ty + 2 :, x] = 255

    return Image.fromarray(arr)


def main() -> None:
    BAK.mkdir(exist_ok=True)
    for name in ("launch", "rise", "land-mid"):
        bak = BAK / f"{name}.jpg"
        if not bak.exists():
            raise SystemExit(f"missing backup {bak}")
        fixed = fix_one(bak, name)
        fixed.save(ROOT / f"{name}.jpg", quality=95)
        print("wrote", ROOT / f"{name}.jpg")

    print("\n--- QA ---")
    for name in ("takeoff-mid", "launch", "rise", "land-mid", "land-touch"):
        a = np.array(Image.open(ROOT / f"{name}.jpg").convert("RGB"))
        edge = bottom_edge(fg_mask(a))
        xs = np.where(edge >= 0)[0]
        foot_y = int(edge[xs].max())
        peaks = find_foot_peaks(edge, int(xs.min()), int(xs.max()), foot_y)
        if len(peaks) < 2:
            print(name, "peaks", peaks)
            continue
        lo, hi = peaks[0][0] + 30, peaks[-1][0] - 30
        expected = edge.astype(np.float64).copy()
        for x in range(lo, hi + 1):
            vals = edge[max(lo, x - 8) : min(hi, x + 8) + 1]
            vals = vals[vals >= 0]
            expected[x] = float(np.median(vals))
        notches = sum(1 for x in range(lo, hi + 1) if edge[x] < expected[x] - 2)
        holes = sum(
            1
            for x in range(lo, hi + 1)
            if edge[x] >= 5 and (a[edge[x] - 5 : edge[x], x].min(axis=1) > 220).any()
        )
        mid = edge[lo : hi + 1]
        mid = mid[mid >= 0]
        lift = foot_y - int(np.median(mid)) if len(mid) else -1
        print(name, f"n={len(peaks)}", peaks, f"lift~{lift}", f"notches={notches}", f"holes={holes}")


if __name__ == "__main__":
    main()
