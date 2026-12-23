import json
from base64 import b64encode
from hashlib import sha256
from html import escape
from pathlib import Path
from shutil import copyfile

ROOT=Path(__file__).resolve().parent
SRC=ROOT/'src'
DIST=ROOT/'dist'
DIST.mkdir(exist_ok=True)
BRAND=SRC/'brand'
copyfile(SRC/'rr-push-sw.js', DIST/'rr-push-sw.js')

def image_inline(name, mime):
    return f'data:image/{mime};base64,' + b64encode((BRAND/name).read_bytes()).decode('ascii')

favicon=image_inline('icon-64.png', 'png')
body=(SRC/'game-body.html').read_text(encoding='utf-8')
for marker, image in [('__RIVAL_RAIDERS_SCENE__', 'harbour.webp'), ('__RIVAL_RAIDERS_CREW__', 'first-light.webp'), ('__RIVAL_RAIDERS_LOGO__', 'wordmark.webp')]:
    assert body.count(marker) == 1, f'Missing or repeated image marker {marker}'
    body=body.replace(marker, image_inline(image, 'webp'))
engine='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['building-models.js','nature-models.js','coastal-models.js','wildlife-models.js','harbour-models.js','tank-model.js','raider-models.js','construction-models.js','model-renderer.js','environment.js','water-details.js','wildlife.js','construction.js','harbour.js','villager-troop-parts.js','villager-models.js','villagers.js','render-loop.js'])
troop_art = {}
for variant in ('sheets', 'icons', 'previews', 'actions'):
    for image in sorted((SRC/'troop-art'/variant).glob('*.webp')):
        url = 'data:image/webp;base64,' + b64encode(image.read_bytes()).decode('ascii')
        troop_art.setdefault(image.stem, {})[variant] = url
engine = 'const troopArtwork = ' + json.dumps(troop_art, separators=(',', ':')) + ';\n' + engine
miner_art = json.loads((SRC/'villager-art'/'miner.json').read_text(encoding='utf-8'))
miner_art['url'] = 'data:image/webp;base64,' + b64encode((SRC/'villager-art'/'miner.webp').read_bytes()).decode('ascii')
engine = 'const minerArtwork = ' + json.dumps(miner_art, separators=(',', ':')) + ';\n' + engine
audio_src = SRC/'audio'
audio_dist = DIST/'audio'
audio_dist.mkdir(exist_ok=True)
audio_manifest = json.loads((audio_src/'manifest.json').read_text(encoding='utf-8'))
audio_assets, audio_credits = {}, {}
interaction_clips = {'click': 'button_click_01', 'place': 'place_01'}
license_urls = {
    'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
    'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
}
for entry in audio_manifest:
    source = audio_src/entry['file']
    name = source.stem
    assert name not in audio_assets, f'Duplicate audio asset {name}'
    content = source.read_bytes()
    published = audio_dist/f'{name}-{sha256(content).hexdigest()[:12]}.mp3'
    if not published.is_file():
        published.write_bytes(content)
    audio_assets[name] = '/audio/'+published.name
    credit = (entry['author'], entry['source'], entry['license'])
    audio_credits.setdefault(credit, []).append(entry)
(audio_dist/'manifest.json').write_text(json.dumps(audio_manifest, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
audio_clips = {cue: b64encode((DIST/audio_assets[name].lstrip('/')).read_bytes()).decode('ascii')
               for cue, name in interaction_clips.items()}
credits = '<section id="audio-credits"><h2>Audio credits</h2><ul>'
for (author, source, license_name), entries in audio_credits.items():
    title = source.rsplit('/', 1)[-1].replace('-', ' ').capitalize()
    files = ', '.join(Path(entry['file']).stem.replace('_', ' ') for entry in entries)
    changes = '; '.join(dict.fromkeys(entry['changes'] for entry in entries))
    credits += (f'<li><a href="{escape(source, quote=True)}">{escape(title)}</a> by {escape(author)}. '
                f'<a href="{license_urls[license_name]}">{escape(license_name)}</a>. '
                f'{escape(files)}. {escape(changes)}.</li>')
credits += '</ul><p><a href="/audio/manifest.json">Full audio manifest</a></p></section>'
ui='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['ui-icons.js','archipelago-art.js','scene-travel.js','gunboat-effects.js','critter-model.js','defense-report.js','battle-view.js','island-battles.js','archipelago-view.js','cloud-village.js','showroom-viewer.js','push-notifications.js','game-ui.js','activity-log.js','chat-ui.js','gift-opening.js','friend-network-ui.js','clan-ui.js','game-updates.js'])
ui='\n'.join((SRC/f).read_text(encoding='utf-8').replace('export const ', 'const ') for f in ['clan-rules.mjs','chat-rules.mjs'])+'\n'+ui
raid_source=(SRC/'raid-engine.mjs').read_text(encoding='utf-8').splitlines()
raid_exports=', '.join(line.split()[2].split('(')[0] for line in raid_source if line.startswith('export '))
raid_engine='\n'.join(line.removeprefix('export ') for line in raid_source if not line.startswith('import '))
ui=f'const {{{raid_exports}}}=(()=>{{\n{raid_engine}\nreturn {{{raid_exports}}};\n}})();\n'+ui
portrait_art = {image.stem: image_inline('portraits/' + image.name, 'webp') for image in sorted((BRAND/'portraits').glob('*.webp'))}
gunboat_art = {image.stem: 'data:image/webp;base64,' + b64encode(image.read_bytes()).decode('ascii')
               for image in sorted((SRC/'gunboat-art').glob('*.webp'))}
mine_art = {image.stem: 'data:image/webp;base64,' + b64encode(image.read_bytes()).decode('ascii')
            for image in sorted((SRC/'mine-art').glob('*.webp'))}
wall_art = ['data:image/webp;base64,' + b64encode(image.read_bytes()).decode('ascii')
            for image in sorted((SRC/'wall-art').glob('*.webp'))]
market_item_art = {key: 'data:image/webp;base64,' + b64encode((SRC/'market-art'/name).read_bytes()).decode('ascii')
                   for key, name in [('marketBlueprint', 'building_blueprint.webp'), ('marketAttackPlan', 'attack_plan.webp'), ('marketGoldSafe', 'gold_safe.webp'), ('marketIronSafe', 'iron_safe.webp'), ('marketStoneSafe', 'stone_safe.webp'), ('marketWoodSafe', 'wood_safe.webp'), ('marketWheatSafe', 'wheat_safe.webp')]}
market_marker = '/*__MARKET_ITEM_ART__*/{}'
assert ui.count(market_marker) == 1
ui = ui.replace(market_marker, json.dumps(market_item_art, separators=(',', ':')))
ui = 'const wallArtwork = ' + json.dumps(wall_art, separators=(',', ':')) + ';\n' + ui
ui = 'const mineArtwork = ' + json.dumps(mine_art, separators=(',', ':')) + ';\n' + ui
ui = 'const gunboatArtwork = ' + json.dumps(gunboat_art, separators=(',', ':')) + ';\n' + ui
ui = 'const raiderPortraitArt = ' + json.dumps(portrait_art, separators=(',', ':')) + ';\n' + ui
fragments = {
    '/*__ISLAND_TERRAIN__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'island-terrain.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__HEADQUARTERS_PROGRESSION__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'headquarters-progression.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__MINE_RULES__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'mine-rules.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__DEFENSE_STATS__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'defense-stats.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__PLAYER_PROGRESSION__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'player-progression.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__RAIDER_ROSTER__*/': '\n'.join(
        line.removeprefix('export ') for line in (SRC/'raider-roster.mjs').read_text(encoding='utf-8').splitlines()
    ),
    '/*__ELEMENTAL_STATUES__*/': (SRC/'elemental-statues.js').read_text(encoding='utf-8'),
    '/*__AUDIO_ENGINE__*/': 'const gameAudioAssets='+json.dumps(audio_assets,separators=(',',':'))+';\n'
        +'const gameAudioClips='+json.dumps(audio_clips,separators=(',',':'))+';\n'
        +(SRC/'game-audio.js').read_text(encoding='utf-8'),
    '/*__DAILY_QUESTS__*/': (SRC/'daily-quests.js').read_text(encoding='utf-8'),
    '/*__ARCHIPELAGO__*/': '\n'.join((SRC/name).read_text(encoding='utf-8') for name in ('activity-log-rules.js','archipelago.js')),
    '/*__VISUAL_ENGINE__*/': engine,
    '/*__UI_ENGINE__*/': ui,
    '/*__ACTIONS__*/': (SRC/'game-actions.js').read_text(encoding='utf-8'),
}
script = (SRC/'game-core.js').read_text(encoding='utf-8')
script = script.replace('/*__SERVER_VILLAGE__*/false', 'true')
for marker, fragment in fragments.items():
    assert script.count(marker) == 1, f'Missing or repeated script marker {marker}'
    script = script.replace(marker, fragment)
font_dir = SRC / 'fonts'
font_data = b64encode((font_dir / 'nunito-latin.woff2').read_bytes()).decode('ascii')
font_license = (font_dir / 'Nunito-OFL.txt').read_text(encoding='utf-8')
font_css = (
    f'/*\n{font_license}\n*/\n'
    '@font-face {\n  font-family: Nunito;\n'
    f'  src: url(data:font/woff2;base64,{font_data}) format("woff2");\n'
    '  font-style: normal;\n  font-weight: 200 1000;\n  font-display: swap;\n}\n'
)
material_icons = []
for key in ('gold', 'wood', 'stone', 'wheat', 'iron', 'gems', 'raidEnergy'):
    data = b64encode((SRC / 'material-icons' / f'{key}.webp').read_bytes()).decode('ascii')
    material_icons.append(
        f'<image id="material-icon-{key}" width="64" height="64" href="data:image/webp;base64,{data}"/>'
    )
material_icon_sheet = (
    '<svg id="material-icon-sheet" xmlns="http://www.w3.org/2000/svg" width="0" height="0"'
    ' style="position:absolute" aria-hidden="true" focusable="false"><defs>'
    + ''.join(material_icons) + '</defs></svg>'
)
fullscreen_script = (SRC/'fullscreen.js').read_text(encoding='utf-8')
game = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<meta name="theme-color" content="#092940"><meta name="application-name" content="Rival Raiders">'
    '<script>' + fullscreen_script + '</script>'
    f'<link rel="icon" type="image/png" href="{favicon}"><link rel="manifest" href="/manifest.webmanifest">'
    '<link rel="apple-touch-icon" href="/rival-raiders-192.png"><title>Rival Raiders · Oakhaven</title><style>'
    + font_css + ''.join((SRC/css).read_text(encoding='utf-8') for css in ('game-ui.css','archipelago.css','mobile-ui.css','activity-log.css','battle.css','loading.css'))
    + '</style></head><body data-account-locked>' + material_icon_sheet + body
    + '<script>' + script + '</script></body></html>'
)
# Identical game builds share a version. Hash the full page before inserting its ID.
build_marker='__RIVAL_RAIDERS_BUILD__'
assert game.count(build_marker)==1, 'Missing or repeated game build marker'
version=sha256(game.encode('utf-8')).hexdigest()
game_bytes=game.replace(build_marker,version).encode('utf-8')
(DIST/'game-version.json').write_text(json.dumps({'version':version})+'\n',encoding='utf-8')
# Keep both paths so existing bookmarks still work.
(DIST/'frontier-gameplay-v11.html').write_bytes(game_bytes)
(DIST/'frontier-islands-v11.html').write_bytes(game_bytes)
for page in ('about.html', 'privacy.html'):
    content = (SRC/page).read_text(encoding='utf-8').replace('__RIVAL_RAIDERS_ICON__', favicon).replace('<!-- audio-credits -->', credits)
    (DIST/page).write_bytes(content.encode('utf-8'))
for size in (192,512):
    copyfile(BRAND/f'icon-{size}.png', DIST/f'rival-raiders-{size}.png')
manifest = json.dumps({
    'name':'Rival Raiders', 'short_name':'Rival Raiders',
    'id':'/', 'start_url':'/', 'scope':'/', 'display':'fullscreen', 'orientation':'landscape',
    'background_color':'#092940', 'theme_color':'#092940',
    'icons':[{'src':f'/rival-raiders-{size}.png','sizes':f'{size}x{size}','type':'image/png'} for size in (192,512)]
},indent=2)+'\n'
(DIST/'manifest.webmanifest').write_bytes(manifest.encode('utf-8'))
(ROOT/'tests').mkdir(exist_ok=True)
(ROOT/'tests/game-script.js').write_bytes((fullscreen_script+'\n'+script.replace(build_marker,version)).encode('utf-8'))
print(json.dumps({'gameplay_bytes':len(game_bytes),'full_game_bytes':len(game_bytes)}))
