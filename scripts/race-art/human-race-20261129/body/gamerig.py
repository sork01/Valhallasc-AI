"""Read-only access to the game's rig and class makers (scripts of the released commit)."""
import importlib
import os
import sys
from pathlib import Path

sys.dont_write_bytecode = True
# MOTH_GAME points at an older snapshot of the release's art sources (see snapshots.sh) for pieces drawn before a source change.
GAME = Path(os.environ.get('MOTH_GAME') or '/media/raid/valhallasc-data/firefox-scrolling')
LIVE = Path('/home/serveperry/webserver/www/Valhalla/current')
sys.path.insert(0, str(GAME / 'scripts'))
FEMALE = '--female' in sys.argv      # cel_common reads and removes the flag when imported
import cel_common as cc  # noqa: E402
import death  # noqa: E402
import bowfix  # noqa: E402

CLASSES = ('assassin', 'mage', 'hunter', 'warrior', 'priest')
MODULES = {c: f'make_{c}_cel_sprites' for c in CLASSES}
MODULES['priest'] = 'make_priest_sprites'
STEMS = {c: ('warrior_layered' if c == 'warrior' else c) + ('_f' if FEMALE else '') for c in CLASSES}
maker = lambda cls: bowfix.install(death.install(importlib.import_module(MODULES[cls])))
