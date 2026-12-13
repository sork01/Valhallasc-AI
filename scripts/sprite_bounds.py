#!/usr/bin/env python3
"""Precompute the tight alpha bounding box of every frame of every part of every layered sprite set.

client/magesprite.js reads only that rectangle of each frame (colour and depth) instead of scanning the 160x160 cell.
Output: client/assets/<set>_bounds.txt beside <set>_sprites.txt (JSON in a .txt, because Apache blocks .json). Per part
one base64 string of 4 bytes per frame (x, y, w, h; w = 0 for an empty frame), frames in clip order (the order of
meta.clips), then direction 0-7, then index.

    python3 scripts/sprite_bounds.py            # (re)write every sidecar
    python3 scripts/sprite_bounds.py --check    # exit 1 if any sidecar is missing or differs from the PNGs

Run it after any script that rewrites a part PNG. The client falls back to a slower scan when a sidecar is missing,
but a STALE sidecar clips sprites, which is why --check exists (tests/sprite-loading.cjs runs it).
"""
import base64
import hashlib
import json
import os
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "client" / "assets"
CACHE_FILE = ROOT / "scripts" / "progression_raw" / "sprite_bounds_sha256.json"
VERSION = 1


def bounds_name(meta_path: Path) -> Path:
    return meta_path.with_name(meta_path.name.replace("_sprites.txt", "_bounds.txt"))


def _clips_sig(meta: dict) -> str:
    fw, fh = meta["frame"]
    clips = ",".join(f"{k}:{v['row0']}:{v['n']}" for k, v in meta["clips"].items())
    return f"{fw}x{fh}|{clips}"


def part_bounds(png: Path, meta: dict) -> bytes:
    fw, fh = meta["frame"]
    with Image.open(png) as im:
        if im.mode != "RGBA":
            im = im.convert("RGBA")
        alpha = np.asarray(im)[:, :, 3]
    n_rows = alpha.shape[0] // fh
    n_cols = alpha.shape[1] // fw
    grid = alpha[:n_rows * fh, :n_cols * fw].reshape(n_rows, fh, n_cols, fw)
    row_occ = np.add.reduce(grid, axis=3, dtype=np.uint32) > 0
    col_occ = np.add.reduce(grid, axis=1, dtype=np.uint32) > 0
    has_any = col_occ.any(axis=2)
    y_first = row_occ.argmax(axis=1)
    y_last = fh - 1 - row_occ[:, ::-1, :].argmax(axis=1)
    x_first = col_occ.argmax(axis=2)
    x_last = fw - 1 - col_occ[:, :, ::-1].argmax(axis=2)
    out = bytearray()
    for clip in meta["clips"].values():
        r0 = clip["row0"]
        for d in range(8):
            r = r0 + d
            for i in range(clip["n"]):
                if not has_any[r, i]:
                    out += b"\x00\x00\x00\x00"
                else:
                    x0 = int(x_first[r, i])
                    y0 = int(y_first[r, i])
                    out += bytes([x0, y0, int(x_last[r, i]) - x0 + 1, int(y_last[r, i]) - y0 + 1])
    return bytes(out)


def _load_cache() -> dict[str, str]:
    if CACHE_FILE.is_file():
        try:
            return json.loads(CACHE_FILE.read_text())
        except Exception:
            return {}
    return {}


def _save_cache(cache: dict[str, str]) -> None:
    try:
        CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp = CACHE_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(cache, separators=(",", ":")))
        tmp.replace(CACHE_FILE)
    except Exception:
        pass


def build(meta_path: Path, pool=None, cache: dict[str, str] | None = None) -> tuple[dict | None, bool]:
    meta = json.loads(meta_path.read_text())
    if "parts" not in meta or "clips" not in meta or max(meta["frame"]) > 255:
        return None, False
    frames = sum(c["n"] for c in meta["clips"].values()) * 8
    names = list(meta["parts"])
    sig = _clips_sig(meta)
    parts: dict[str, str] = {}
    misses: list[tuple[str, str, Path]] = []
    dirty = False

    for name in names:
        png = ASSETS / meta["parts"][name]["png"]
        digest = hashlib.sha256(png.read_bytes()).hexdigest()
        ckey = f"{digest}|{sig}"
        cached = cache.get(ckey) if cache is not None else None
        if cached is not None:
            parts[name] = cached
        else:
            misses.append((name, ckey, png))

    if misses:
        tasks = [(png, meta) for _, _, png in misses]
        if pool is not None:
            computed = pool.starmap(part_bounds, tasks, chunksize=16)
        elif len(misses) > 8:
            with Pool(min(4, os.cpu_count() or 1)) as own_pool:
                computed = own_pool.starmap(part_bounds, tasks, chunksize=16)
        else:
            computed = [part_bounds(png, meta) for _, _, png in misses]
        for (name, ckey, _), data in zip(misses, computed):
            assert len(data) == frames * 4, (meta_path.name, name)
            b64 = base64.b64encode(data).decode()
            parts[name] = b64
            if cache is not None:
                cache[ckey] = b64
                dirty = True

    ordered = {name: parts[name] for name in names}
    return {"version": VERSION, "frames": frames, "parts": ordered}, dirty


def main() -> int:
    check = "--check" in sys.argv
    bad = 0
    cache = _load_cache()
    cache_dirty = False
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for meta_path in sorted(ASSETS.glob("*_sprites.txt")):
            built, dirty = build(meta_path, pool, cache)
            if built is None:
                continue
            cache_dirty = cache_dirty or dirty
            target = bounds_name(meta_path)
            text = json.dumps(built, separators=(",", ":")) + "\n"
            if check:
                if not target.exists() or target.read_text() != text:
                    print("STALE" if target.exists() else "MISSING", target.name)
                    bad += 1
            else:
                target.write_text(text)
                print("wrote", target.name, len(built["parts"]), "parts,", len(text) // 1024, "KB")
    if cache_dirty:
        _save_cache(cache)
    if check:
        print("sprite bounds:", "FAILED" if bad else "ok")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
