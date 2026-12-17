"""Stage discrete 512 WebP frames + spriteFrames.ts for fixed-source bank."""
from __future__ import annotations

import shutil
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

SRC = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\pal-squad-sprites"
)
ROOT = Path(__file__).resolve().parents[1]
DST = ROOT / "assets" / "rewards" / "pal-squad-sprites"
FRAMES_TS = ROOT / "assets" / "rewards" / "spriteFrames.ts"
CHARS = ["zoom", "pop", "gigi", "boba", "wiggle"]
ACTIONS = ["cheer-jump", "dance", "clap", "spin-wave", "bounce-wiggle"]
TILE = 512
N = 20
# Banks built by their own generator (own folder, own frame count); listed, never re-staged.
OVERRIDES = {
    ("zoom", "cheer-jump"): "zoom/jump-joy",  # scripts/gen-zoom-jump-joy.py
    ("wiggle", "cheer-jump"): "wiggle/jump-joy",  # scripts/gen-wiggle-jump-joy.py
}


def enc(src: Path, out: Path) -> int:
    im = Image.open(src).convert("RGBA")
    if im.size != (TILE, TILE):
        im = im.resize((TILE, TILE), Image.Resampling.LANCZOS)
    im.save(out, format="WEBP", quality=95, method=4)
    return out.stat().st_size


def main() -> None:
    jobs: list[tuple[Path, Path]] = []
    for c in CHARS:
        for a in ACTIONS:
            d = DST / c / a
            if d.exists():
                shutil.rmtree(d)
            d.mkdir(parents=True, exist_ok=True)
            for i in range(1, N + 1):
                jobs.append((SRC / c / f"{c}-{a}-{i:02d}.png", d / f"{i:02d}.webp"))

    print(f"encoding {len(jobs)}", flush=True)
    total = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(enc, s, o) for s, o in jobs]
        for i, f in enumerate(as_completed(futs), 1):
            total += f.result()
            if i % 100 == 0:
                print(i, flush=True)

    lines = [
        "/**",
        " * AUTO-GENERATED — discrete 512 WebP frames for fixed-source bank.",
        " */",
        "",
        "import type { CharacterId, SpriteActionId } from './castMeta';",
        "",
        "type FrameMod = ReturnType<typeof require>;",
        "",
        "export const PAL_SPRITE_FRAMES: Record<",
        "  CharacterId,",
        "  Record<SpriteActionId, FrameMod[]>",
        "> = {",
    ]
    for c in CHARS:
        lines.append(f"  {c}: {{")
        for a in ACTIONS:
            folder = OVERRIDES.get((c, a), f"{c}/{a}")
            reqs = [
                f"      require('./pal-squad-sprites/{folder}/{p.name}')"
                for p in sorted((DST / folder).glob("*.webp"))
            ]
            lines.append(f"    '{a}': [")
            lines.append(",\n".join(reqs))
            lines.append("    ],")
        lines.append("  },")
    lines += [
        "};",
        "",
        "export function allSpriteFrameModules(): number[] {",
        "  const out: number[] = [];",
        "  for (const char of Object.keys(PAL_SPRITE_FRAMES) as CharacterId[]) {",
        "    for (const action of Object.keys(PAL_SPRITE_FRAMES[char]) as SpriteActionId[]) {",
        "      for (const mod of PAL_SPRITE_FRAMES[char][action]) {",
        "        if (typeof mod === 'number') out.push(mod);",
        "      }",
        "    }",
        "  }",
        "  return out;",
        "}",
        "",
    ]
    FRAMES_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"TOTAL {total/1024/1024:.2f} MB wrote {FRAMES_TS}", flush=True)


if __name__ == "__main__":
    main()
