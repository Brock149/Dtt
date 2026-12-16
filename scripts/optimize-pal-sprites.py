"""Rebuild Pal Squad sprite sheets for shipping.

Discrete frames live in the agent store; this composes 512px horizontal WebP
sheets and regenerates assets/rewards/spriteSheets.ts.

Prefer: python scripts/build-sprite-sheets.py when frame WebPs already exist
under assets/rewards/pal-squad-sprites/{char}/{action}/.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

SRC = Path(
    r"C:\Users\broco\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-ac88eaab-f6bd-4f7a-811a-1b5500b42f9e\files\media\pal-squad-sprites"
)
ROOT = Path(__file__).resolve().parents[1]
DST = ROOT / "assets" / "rewards" / "pal-squad-sprites"
CHARS = ["zoom", "pop", "gigi", "boba", "wiggle"]
ACTIONS = ["cheer-jump", "dance", "clap", "spin-wave", "bounce-wiggle"]
TILE = 512
N = 20


def stage_frames() -> None:
    """Copy store 512 PNGs into action folders as WebP (temp for sheet compose)."""
    jobs: list[tuple[Path, Path]] = []
    for char in CHARS:
        for action in ACTIONS:
            action_dir = DST / char / action
            if action_dir.exists():
                shutil.rmtree(action_dir)
            action_dir.mkdir(parents=True, exist_ok=True)
            for i in range(1, N + 1):
                src = SRC / char / f"{char}-{action}-{i:02d}.png"
                out = action_dir / f"{i:02d}.webp"
                jobs.append((src, out))

    def enc(src: Path, out: Path) -> None:
        im = Image.open(src).convert("RGBA")
        if im.size != (TILE, TILE):
            im = im.resize((TILE, TILE), Image.Resampling.LANCZOS)
        im.save(out, format="WEBP", lossless=False, quality=95, method=4)

    print(f"staging {len(jobs)} frames", flush=True)
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(enc, s, o) for s, o in jobs]
        for i, f in enumerate(as_completed(futs), 1):
            f.result()
            if i % 100 == 0:
                print(f"  {i}/{len(jobs)}", flush=True)


def cleanup_frames() -> None:
    for char in CHARS:
        for action in ACTIONS:
            action_dir = DST / char / action
            if action_dir.exists():
                shutil.rmtree(action_dir)


def main() -> None:
    stage_frames()
    r = subprocess.run([sys.executable, str(ROOT / "scripts" / "build-sprite-sheets.py")], check=False)
    cleanup_frames()
    if r.returncode != 0:
        raise SystemExit(r.returncode)
    print("sheets ready; discrete frame folders removed from assets", flush=True)


if __name__ == "__main__":
    main()
