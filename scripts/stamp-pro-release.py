"""Stamp the published Pro app and emit a tiny, public release manifest."""
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(sys.argv[1]).resolve()
page = root / 'pro' / 'index.html'
source = page.read_text(encoding='utf-8')
meta = re.compile(r'(<meta\s+name="pro-release"\s+content=")[A-Za-z0-9._-]+(")')
if len(meta.findall(source)) != 1:
    raise SystemExit('Expected one Pro release meta tag')
refs = re.compile(r'(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"?#]+\.(?:js|css))(?:\?[^"#]*)?(")', re.I)
assets = {}
for match in refs.finditer(source):
    name = match.group(2)
    if ':' in name or name.startswith('/'):
        continue
    path = (page.parent / name).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise SystemExit(f'Missing Pro asset: {name}')
    assets[name] = hashlib.sha256(path.read_bytes()).hexdigest()[:16]
release_hash = hashlib.sha256(source.encode('utf-8'))
for name, digest in sorted(assets.items()):
    release_hash.update(f'{name}:{digest}\n'.encode())
for name in ('sw.js', 'manifest.webmanifest'):
    release_hash.update((page.parent / name).read_bytes())
release = 'pro-' + release_hash.hexdigest()[:24]
source = meta.sub(lambda m: m[1] + release + m[2], source)
source = refs.sub(lambda m: m[1] + m[2] + '?v=' + assets[m[2]] + m[3] if m[2] in assets else m[0], source)
page.write_text(source, encoding='utf-8')
(page.parent / 'release.json').write_text(json.dumps({'schema': 1, 'release': release}, separators=(',', ':'))+'\n', encoding='utf-8')
print(f'Published Pro release {release}; {len(assets)} local assets stamped')
