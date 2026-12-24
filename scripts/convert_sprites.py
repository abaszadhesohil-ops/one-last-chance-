#!/usr/bin/env python3
"""Convert the ONE_LAST_CHANCE_BATCH_1_V4 sprite package into engine asset modules.

Usage:
  python3 scripts/convert_sprites.py <path-to-extracted-BATCH_1_V4> [outDir]

Default outDir: src/assets. Produces per-character TypeScript modules with the
body+VFX sheets as WebP data URLs plus char-meta.ts (frame/fps/hit-frame data).
The source package is ~24 MB and is intentionally NOT stored in git; this script
regenerates the modules deterministically from it (run after extracting the ZIP).
"""
import os, io, json, base64, sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/z/my-project/work/assets/stick_pkg/ONE_LAST_CHANCE_BATCH_1_V4/characters'
DST = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')
CELL = 128  # downscale 256->128: the arena fighter renders at ~110 physical px on the target device
Q = 85

os.makedirs(DST, exist_ok=True)
manifest = {}
total = 0
for char in ['volt', 'ember', 'frost', 'wraith']:
    data = json.load(open(f'{SRC}/{char}/animations.json'))
    sheets = {}
    entry = {'anims': {}}
    px, py = data['pivot']['x'] / data['frameWidth'], data['pivot']['y'] / data['frameHeight']
    entry['pivot'] = [round(px * CELL), round(py * CELL)]
    for name, a in data['animations'].items():
        kinds = [''] + (['fx:'] if a.get('fx') else [])
        for kind in kinds:
            path = f"{SRC}/{char}/{'sprites' if not kind else 'vfx'}/{os.path.basename(a['file'])}"
            im = Image.open(path).convert('RGBA')
            n = im.width // 256
            im = im.resize((n * CELL, CELL), Image.LANCZOS)
            buf = io.BytesIO()
            im.save(buf, 'WEBP', quality=Q, method=0, exact=False)
            b = buf.getvalue()
            total += len(b)
            key = kind + name
            sheets[key] = 'data:image/webp;base64,' + base64.b64encode(b).decode()
        entry['anims'][name] = {'frames': a['frames'], 'fps': a['fps'], 'loop': a['loop'],
                                'hitFrames': a.get('hitFrames', []), 'fx': 'fx:' + name if a.get('fx') else ''}
    ts = ('/** Auto-generated from ONE_LAST_CHANCE_BATCH_1_V4 (scripts/convert_sprites.py) — do not edit.\n'
          f' *  {char}: body + VFX sheets as WebP data URLs, {CELL}px cells. */\n'
          'export const SHEETS: Record<string, string> = ' + json.dumps(sheets) + ';\n')
    open(os.path.join(DST, f'char-{char}.ts'), 'w').write(ts)
    manifest[char] = entry
    print(f'{char}: {len(sheets)} sheets')

with open(os.path.join(DST, 'char-meta.ts'), 'w') as f:
    f.write('/** Auto-generated from the BATCH_1_V4 animations.json (scripts/convert_sprites.py) — do not edit. */\n'
            'export const CHAR_META = ' + json.dumps(manifest, separators=(',', ':')) + ' as const;\n')
print(f'total webp: {total / 1e6:.2f} MB')
