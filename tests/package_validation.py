"""Validate the self-contained direct-entry game at each download path."""
import hashlib
import json
import re
from base64 import b64encode
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / 'dist/frontier-gameplay-v11.html'
FULL = ROOT / 'dist/frontier-islands-v11.html'


class AssetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.external = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get('id'):
            self.ids.append(values['id'])
        for attr in ('src', 'href', 'poster'):
            value = values.get(attr, '')
            if value.startswith(('http:', 'https:', '//')):
                self.external.append((tag, attr, value))


def digest(data):
    return hashlib.sha256(data).hexdigest()


game_bytes, full_bytes = GAME.read_bytes(), FULL.read_bytes()
game, full = game_bytes.decode('utf-8'), full_bytes.decode('utf-8')
assert full_bytes == game_bytes, 'Download paths contain different game builds'
assert '<iframe' not in full and 'id="play"' not in full and 'id="menu"' not in full, 'A start screen still wraps the village'
assert 'id="world"' in full and 'id="buildButton"' in full, 'The game does not open directly into a village'
assert not any(marker in game for marker in ('/*__DAILY_QUESTS__*/', '/*__VISUAL_ENGINE__*/', '/*__UI_ENGINE__*/', '/*__ACTIONS__*/', '__ASSETS_JSON__'))
assert 'ASSETS.' not in game and 'ui-assets.json' not in game
embedded_font = b64encode((ROOT / 'src/fonts/nunito-latin.woff2').read_bytes()).decode('ascii')
assert f'url(data:font/woff2;base64,{embedded_font})' in game, 'The interface font must be available offline'
assert '<title>Rival Raiders · Oakhaven</title>' in game
for name, mime in [('harbour.webp', 'webp'), ('wordmark.webp', 'webp'), ('icon-64.png', 'png')]:
    artwork = b64encode((ROOT / 'src/brand' / name).read_bytes()).decode('ascii')
    assert f'data:image/{mime};base64,{artwork}' in game, f'{name} must be available offline'
manifest = json.loads((ROOT / 'dist/manifest.webmanifest').read_text(encoding='utf-8'))
assert manifest['name'] == 'Rival Raiders' and manifest['start_url'] == '/'
assert manifest['display'] == 'standalone' and manifest['orientation'] == 'landscape'
for icon in manifest['icons']:
    assert (ROOT / 'dist' / icon['src'].lstrip('/')).is_file()
for key in ('gold', 'wood', 'stone', 'wheat', 'iron', 'gems'):
    artwork = b64encode((ROOT / f'src/material-icons/{key}.webp').read_bytes()).decode('ascii')
    uri = f'data:image/webp;base64,{artwork}'
    assert f'<image id="material-icon-{key}" width="64" height="64" href="{uri}"/>' in game
    assert game.count(uri) == 1, f'The {key} artwork should be embedded once'

pages = {}
for name, text in [('gameplay', game), ('full_game', full)]:
    parser = AssetParser()
    parser.feed(text)
    assert len(parser.ids) == len(set(parser.ids)), f'Duplicate static IDs in {name}'
    assert not parser.external, f'External runtime assets in {name}: {parser.external}'
    assert not re.search(r'@import\s|url\([\s\"\']*https?://', text), 'External CSS dependency'
    pages[name] = {'static_ids': len(parser.ids), 'external_runtime_assets': parser.external}

source_hashes = {path.relative_to(ROOT).as_posix(): digest(path.read_bytes()) for path in sorted((ROOT / 'src').rglob('*')) if path.is_file()}
report = {
    'gameplay_sha256': digest(game_bytes),
    'full_game_sha256': digest(full_bytes),
    'gameplay_bytes': len(game_bytes),
    'full_game_bytes': len(full_bytes),
    'download_paths_match': True,
    'opens_directly_into_village': True,
    'legacy_cropped_ui_assets_absent': True,
    'pages': pages,
    'source_sha256': source_hashes,
}
output = ROOT / 'tests/package-validation.json'
output.write_bytes((json.dumps(report, indent=2) + '\n').encode('utf-8'))
print(json.dumps({key: report[key] for key in ('gameplay_sha256', 'download_paths_match', 'opens_directly_into_village', 'legacy_cropped_ui_assets_absent')}))
