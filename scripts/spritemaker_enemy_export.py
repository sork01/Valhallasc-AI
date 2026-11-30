"""Route maintained enemy exports to pinned SpriteMaker sources, never PixelFlow."""
import os
from pathlib import Path
import subprocess


def run(command, bank, kind=None):
    """`kind` is one kind or a list of them: a maker of a shared bank exports only its own."""
    root = Path(__file__).resolve().parents[1]
    node = os.environ.get('NODE', '/home/serveperry/.nvm/versions/node/v20.20.2/bin/node')
    args = [node, str(root / 'scripts/export_spritemaker_enemies.mjs'), command, bank]
    args += ['kind:' + k for k in ([kind] if isinstance(kind, str) else kind or [])]
    subprocess.run(args, check=True)


def preserve():
    raise SystemExit('Artwork now lives in pinned SpriteMaker projects. Edit there, import the reviewed snapshot, then export; legacy build/refresh is refused.')
