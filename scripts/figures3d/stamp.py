#!/usr/bin/env python3
"""stamp.py : writes a fingerprint of the packed 3D files into the client, so a returning visitor never gets an old file from the browser's cache. Run it after every pack."""
import hashlib, os, re
C = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client')
for js, dirs in (('beasts3d.js', ['beasts3d']), ('folk3d.js', ['folk3d', 'mounts3d']), ('bosses3d.js', ['bosses3d']), ('creatures3d.js', ['creatures3d'])):
    h = hashlib.sha256()
    for d in dirs:
        for f in sorted(os.listdir(os.path.join(C, 'assets', d))):
            h.update(f.encode()); h.update(open(os.path.join(C, 'assets', d, f), 'rb').read())
    p = os.path.join(C, js); s = open(p, encoding='utf-8').read(); n, k = re.subn(r"\bversion: '[0-9a-f]*'", f"version: '{h.hexdigest()[:10]}'", s)
    assert k == 1, js
    if n != s: open(p, 'w', encoding='utf-8').write(n)
    print(js, h.hexdigest()[:10])
