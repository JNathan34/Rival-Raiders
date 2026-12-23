"""Validate both direct-entry pages and the optional recordings they can stream."""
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
version = json.loads((ROOT / 'dist/game-version.json').read_text(encoding='utf-8'))['version']
assert re.fullmatch(r'[a-f0-9]{64}', version)
stamp = f"const currentVersion='{version}';"
assert game.count(stamp) == 1
assert digest(game.replace(stamp, "const currentVersion='__RIVAL_RAIDERS_BUILD__';").encode('utf-8')) == version
assert 'id="gameUpdateNotice" aria-label="Game update" hidden' in game
head = game.split('</head>', 1)[0]
assert (ROOT / 'src/fullscreen.js').read_text(encoding='utf-8') in head, 'Fullscreen must be ready before loading is painted'
assert '<iframe' not in full and 'id="play"' not in full and 'id="menu"' not in full
assert '<body data-account-locked>' in full and 'id="requiredSignIn"' in full and 'class="interface-layer" inert' in full
assert 'id="world"' in full and 'id="buildButton"' in full
assert not any(marker in game for marker in ('/*__HEADQUARTERS_PROGRESSION__*/', '/*__PLAYER_PROGRESSION__*/', '/*__RAIDER_ROSTER__*/', '/*__DAILY_QUESTS__*/', '/*__VISUAL_ENGINE__*/', '/*__UI_ENGINE__*/', '/*__ACTIONS__*/', '__ASSETS_JSON__'))
assert 'ASSETS.' not in game and 'ui-assets.json' not in game
embedded_font = b64encode((ROOT / 'src/fonts/nunito-latin.woff2').read_bytes()).decode('ascii')
assert f'url(data:font/woff2;base64,{embedded_font})' in game, 'The interface font must be available offline'
assert '<title>Rival Raiders · Oakhaven</title>' in game
portraits = sorted((ROOT / 'src/brand/portraits').glob('*.webp'))
assert {path.stem for path in portraits} == {'rook', 'knox', 'nyx', 'sage', 'valka', 'flint', 'skipper', 'riff', 'ink', 'clamp'}
for name, mime in [('harbour.webp', 'webp'), ('wordmark.webp', 'webp'), ('first-light.webp', 'webp'), ('icon-64.png', 'png'),
                   *((f'portraits/{path.name}', 'webp') for path in portraits)]:
    artwork = b64encode((ROOT / 'src/brand' / name).read_bytes()).decode('ascii')
    assert f'data:image/{mime};base64,{artwork}' in game, f'{name} must be available offline'
manifest = json.loads((ROOT / 'dist/manifest.webmanifest').read_text(encoding='utf-8'))
assert manifest['name'] == 'Rival Raiders' and manifest['start_url'] == '/'
assert manifest['display'] == 'fullscreen' and manifest['orientation'] == 'landscape'
for icon in manifest['icons']:
    assert (ROOT / 'dist' / icon['src'].lstrip('/')).is_file()
for key in ('gold', 'wood', 'stone', 'wheat', 'iron', 'gems'):
    artwork = b64encode((ROOT / f'src/material-icons/{key}.webp').read_bytes()).decode('ascii')
    uri = f'data:image/webp;base64,{artwork}'
    assert f'<image id="material-icon-{key}" width="64" height="64" href="{uri}"/>' in game
    assert game.count(uri) == 1, f'The {key} artwork should be embedded once'

audio_src = ROOT / 'src/audio'
audio_dist = ROOT / 'dist/audio'
audio_manifest = json.loads((audio_src/'manifest.json').read_text(encoding='utf-8'))
assert json.loads((audio_dist/'manifest.json').read_text(encoding='utf-8')) == audio_manifest
about = (ROOT/'dist/about.html').read_text(encoding='utf-8')
asset_map = json.loads(re.search(r'const gameAudioAssets=(\{[^;]+\});',game)[1])
embedded_clips = json.loads(re.search(r'const gameAudioClips=(\{[^;]+\});',game)[1])
assert embedded_clips == {cue: b64encode((audio_src/'interface'/filename).read_bytes()).decode('ascii')
                          for cue, filename in {'click': 'button_click_01.mp3', 'place': 'place_01.mp3'}.items()}
assert len(asset_map) == len(audio_manifest)
for entry in audio_manifest:
    source = audio_src / entry['file']
    content = source.read_bytes()
    route = asset_map[source.stem]
    assert route == f'/audio/{source.stem}-{digest(content)[:12]}.mp3'
    assert (ROOT/'dist'/route.lstrip('/')).read_bytes() == content
    assert entry['author'] in about and entry['source'] in about and entry['license'] in about

troop_art = ROOT / 'src/troop-art'
for variant, count in [('icons', 8), ('previews', 7), ('sheets', 7), ('actions', 7)]:
    images = list((troop_art / variant).glob('*.webp'))
    assert len(images) == count
    for path in images:
        asset = b64encode(path.read_bytes()).decode('ascii')
        assert game.count(f'data:image/webp;base64,{asset}') == 1, f'{path.name} must be embedded once'

mine_art = json.loads(re.search(r'^const mineArtwork = (\{.*\});$', game, re.MULTILINE)[1])
assert set(mine_art) == {'landmine', 'antitankmine', 'empmine'}
for key, uri in mine_art.items():
    asset = b64encode((ROOT / f'src/mine-art/{key}.webp').read_bytes()).decode('ascii')
    assert uri == f'data:image/webp;base64,{asset}' and game.count(uri) == 1

wall_art = json.loads(re.search(r'^const wallArtwork = (\[.*\]);$', game, re.MULTILINE)[1])
wall_files = sorted((ROOT / 'src/wall-art').glob('*.webp'))
assert [int(path.stem.split('-')[0]) for path in wall_files] == list(range(1, 9))
assert wall_art == [f'data:image/webp;base64,{b64encode(path.read_bytes()).decode("ascii")}' for path in wall_files]
assert all(game.count(uri) == 1 for uri in wall_art)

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
    'requires_google_sign_in': True,
    'legacy_cropped_ui_assets_absent': True,
    'pages': pages,
    'source_sha256': source_hashes,
}
output = ROOT / 'tests/package-validation.json'
output.write_bytes((json.dumps(report, indent=2) + '\n').encode('utf-8'))
print(json.dumps({key: report[key] for key in ('gameplay_sha256', 'download_paths_match', 'requires_google_sign_in', 'legacy_cropped_ui_assets_absent')}))
