#!/usr/bin/env python3
"""make_classic.py [commit] : writes the original game beside the new one: client/classic.html and client/classic/.

Takes every script and style sheet that the new look has changed, as it was at the given commit (the last one before the
new look), and an index page that loads those instead. Everything the new look left alone (pictures, music, the rest of
the scripts) is shared, so an ordinary change to a shared file reaches both worlds. A change to a file that is listed in
client/classic/ has to be made there as well (or here, in HOOKS).

The new models can also stand in the old world: the model scripts are shared, and HOOKS adds the few lines that call
them. With the old models chosen those lines do nothing."""
import re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = sys.argv[1] if len(sys.argv) > 1 else 'f62162ad'
SHARED = {'sv-data.js', 'online.js',      # only gained lines; only a picture's full address
          'magesprite.js', 'npc-art.js'}      # draw the plain sprites by themselves where figures.js is not loaded
FIELD = (ROOT / 'client/field.js').read_text()
AHEAD = FIELD[FIELD.index('  let fetchAt = 0; const AHEAD'):FIELD.index('  function draw(t) {')].replace(' || arrival)', ')')
assert 'arrival' not in AHEAD
HOOKS = {
    'field.js': [
        ('  function draw(t) {\n', AHEAD + '  function draw(t) {\n    window.Figures3D?.frame?.(); fetchAhead();\n'),
        ('GMIsland.dummy(g, s, t); else if (src) drawSlimeSprite(g, s, t);', 'GMIsland.dummy(g, s, t); else if (window.Figures3D?.foe(g, s, t, ART_FROM.get(s.kind) || s.kind)) {} else if (src) drawSlimeSprite(g, s, t);'),
        ("const sprite = remote.sprite, frame = sprite.frame('idle', 0, 0);", "const sprite = remote.sprite, model = window.Folk3D?.bust(sprite, 96); if (model) { g.drawImage(model, 0, 0); return true; }\n        const frame = sprite.frame('idle', 0, 0);"),
        ("sprite.meta.portrait || [56, 18, 48, 48]), 0, 0, 96, 96);\n        return true;", "sprite.meta.portrait || [56, 18, 48, 48]), 0, 0, 96, 96);\n        return !window.Figures3D?.on;"),
        ("    if (!img) {\n      g.fillStyle = s.d?.col?.[1] || '#be8a88';", "    if (window.Figures3D?.face(g, target.kind, s.d, ART_FROM.get(target.kind) || target.kind, canvas.width)) return true;\n    if (!img) {\n      g.fillStyle = s.d?.col?.[1] || '#be8a88';"),
        ('(96 - dw) / 2, (96 - dh) / 2, dw, dh);\n    }\n    return true;', '(96 - dw) / 2, (96 - dh) / 2, dw, dh);\n    }\n    return !window.Figures3D?.coming(target.kind, ART_FROM.get(target.kind) || target.kind);'),
    ],
    'cutscene.js': [
        ('hero.walk = legPhase; }', 'hero.walk = legPhase; hero.striding = true; }'),
        ('finally { hero.mounted = mounted;', 'finally { hero.striding = false; hero.mounted = mounted;'),
    ],
    'game.js': [
        ('  function paintPortrait(sprite) {\n', "  let portraitOf = null; addEventListener('models-change', () => { if (portraitOf) setTimeout(() => paintPortrait(portraitOf)); });\n  function paintPortrait(sprite) {\n    portraitOf = sprite;\n"),
        ('    draw();\n    arriving?.then', '    draw();\n    for (const ms of [250, 700, 1500, 3000, 6000]) setTimeout(() => { if (window.Figures3D?.on && !sprite.modelled && portraitOf === sprite) draw(); }, ms);\n    arriving?.then'),
    ],
}
git = lambda *a: subprocess.run(['git', *a], cwd=ROOT, check=True, capture_output=True, text=True).stdout

names = [f[7:] for f in git('diff', '--name-only', '--diff-filter=M', BASE, '--', 'client').split('\n') if re.fullmatch(r'client/[\w.-]+\.(js|css)', f)]
names = sorted(n for n in names if n not in SHARED)
out = ROOT / 'client/classic'
out.mkdir(exist_ok=True)
for old in out.iterdir():
    if old.name not in names and old.suffix in ('.js', '.css'):
        old.unlink()
for n in names:
    s = git('show', f'{BASE}:client/{n}')
    for old, new in HOOKS.get(n, []):
        assert s.count(old) == 1, (n, old, s.count(old))
        s = s.replace(old, new)
    if n.endswith('.css'):
        s = re.sub(r'url\((["\']?)assets/', r'url(\1../assets/', s)      # a style sheet looks for pictures from where it lies
    (out / n).write_text(s)
page = git('show', f'{BASE}:client/index.html')
for n in names:
    page = page.replace(f'src="{n}"', f'src="classic/{n}"').replace(f'href="{n}"', f'href="classic/{n}"')
assert page.count('<html lang="en">') == 1 and page.count('<script src="compat.js"></script>') == 1
page = page.replace('<html lang="en">', '<html lang="en" data-world="old">').replace('<script src="compat.js"></script>', '<script src="look.js"></script>\n<script src="compat.js"></script>')
at = '<script src="classic/field.js"></script>'
assert page.count(at) == 1
page = page.replace(at, ''.join(f'<script src="{n}3d.js"></script>\n' for n in ('figures', 'folk', 'creatures', 'bosses')) + at)
(ROOT / 'client/classic.html').write_text(page)
print(len(names), 'original files,', sum((out / n).stat().st_size for n in names) // 1024, 'KB')
