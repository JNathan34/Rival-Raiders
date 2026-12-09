"""Validate the shipped HTML, embedded game and preserved menu artwork."""
from pathlib import Path
from html.parser import HTMLParser
import base64
import hashlib
import json
import re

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
embedded = re.search(r"const gameData='([A-Za-z0-9+/=]+)'", full)
assert embedded, 'Embedded gameplay payload missing'
assert base64.b64decode(embedded[1]) == game_bytes, 'Menu does not contain the current standalone game'
assert 'Frontier Islands · v0.11</small>' in full
assert '__GAME_BASE64__' not in full
assert not any(marker in game for marker in ('/*__VISUAL_ENGINE__*/', '/*__UI_ENGINE__*/', '/*__ACTIONS__*/', '__ASSETS_JSON__'))
assert 'ASSETS.' not in game and 'ui-assets.json' not in game

images = re.findall(r'data:image/[^;]+;base64,([A-Za-z0-9+/=]+)', full[:full.index('<script>')])
assert len(images) == 1, 'Approved menu island artwork missing or duplicated'
expected_artwork_base64_sha = 'c3655745793db4b85e54983f93afb03e7078777db3c24d8281e2906e16aaeb1b'
assert digest(images[0].encode('ascii')) == expected_artwork_base64_sha, 'Approved menu artwork bytes changed'

pages = {}
for name, text in [('gameplay', game), ('full_game', full)]:
    parser = AssetParser()
    parser.feed(text)
    assert len(parser.ids) == len(set(parser.ids)), f'Duplicate static IDs in {name}'
    assert not parser.external, f'External runtime assets in {name}: {parser.external}'
    assert not re.search(r'@import\s|url\([\s\"\']*https?://', text), 'External CSS dependency'
    pages[name] = {'static_ids': len(parser.ids), 'external_runtime_assets': parser.external}

source_hashes = {path.relative_to(ROOT).as_posix(): digest(path.read_bytes()) for path in sorted((ROOT / 'src').iterdir()) if path.is_file()}
report = {
    'gameplay_sha256': digest(game_bytes),
    'full_game_sha256': digest(full_bytes),
    'gameplay_bytes': len(game_bytes),
    'full_game_bytes': len(full_bytes),
    'embedded_game_matches_standalone': True,
    'approved_menu_artwork_preserved': True,
    'menu_artwork_decoded_sha256': digest(base64.b64decode(images[0])),
    'legacy_cropped_ui_assets_absent': True,
    'pages': pages,
    'source_sha256': source_hashes,
}
output = ROOT / 'tests/package-validation.json'
output.write_bytes((json.dumps(report, indent=2) + '\n').encode('utf-8'))
print(json.dumps({key: report[key] for key in ('gameplay_sha256', 'embedded_game_matches_standalone', 'approved_menu_artwork_preserved', 'legacy_cropped_ui_assets_absent')}))
