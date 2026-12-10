import json
from base64 import b64encode
from pathlib import Path
from shutil import copyfile

ROOT=Path(__file__).resolve().parent
SRC=ROOT/'src'
DIST=ROOT/'dist'
DIST.mkdir(exist_ok=True)
BRAND=SRC/'brand'

def image_inline(name, mime):
    return f'data:image/{mime};base64,' + b64encode((BRAND/name).read_bytes()).decode('ascii')

favicon=image_inline('icon-64.png', 'png')
body=(SRC/'game-body.html').read_text(encoding='utf-8')
for marker, image in [('__RIVAL_RAIDERS_SCENE__', 'harbour.webp'), ('__RIVAL_RAIDERS_LOGO__', 'wordmark.webp')]:
    assert body.count(marker) == 1, f'Missing or repeated image marker {marker}'
    body=body.replace(marker, image_inline(image, 'webp'))
engine='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['building-models.js','nature-models.js','coastal-models.js','wildlife-models.js','harbour-models.js','tank-model.js','construction-models.js','model-renderer.js','environment.js','water-details.js','wildlife.js','construction.js','harbour.js','villager-models.js','villagers.js','render-loop.js'])
ui='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['ui-icons.js','archipelago-art.js','archipelago-view.js','cloud-village.js','game-ui.js','friend-network-ui.js'])
fragments = {
    '/*__ELEMENTAL_STATUES__*/': (SRC/'elemental-statues.js').read_text(encoding='utf-8'),
    '/*__AUDIO_ENGINE__*/': (SRC/'game-audio.js').read_text(encoding='utf-8'),
    '/*__DAILY_QUESTS__*/': (SRC/'daily-quests.js').read_text(encoding='utf-8'),
    '/*__ARCHIPELAGO__*/': (SRC/'archipelago.js').read_text(encoding='utf-8'),
    '/*__VISUAL_ENGINE__*/': engine,
    '/*__UI_ENGINE__*/': ui,
    '/*__ACTIONS__*/': (SRC/'game-actions.js').read_text(encoding='utf-8'),
}
script = (SRC/'game-core.js').read_text(encoding='utf-8')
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
for key in ('gold', 'wood', 'stone', 'wheat', 'iron', 'gems'):
    data = b64encode((SRC / 'material-icons' / f'{key}.webp').read_bytes()).decode('ascii')
    material_icons.append(
        f'<image id="material-icon-{key}" width="64" height="64" href="data:image/webp;base64,{data}"/>'
    )
material_icon_sheet = (
    '<svg id="material-icon-sheet" xmlns="http://www.w3.org/2000/svg" width="0" height="0"'
    ' style="position:absolute" aria-hidden="true" focusable="false"><defs>'
    + ''.join(material_icons) + '</defs></svg>'
)
game = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<meta name="theme-color" content="#092940"><meta name="application-name" content="Rival Raiders">'
    f'<link rel="icon" type="image/png" href="{favicon}"><title>Rival Raiders · Oakhaven</title><style>'
    + font_css + ''.join((SRC/css).read_text(encoding='utf-8') for css in ('game-ui.css','archipelago.css','mobile-ui.css','loading.css'))
    + '</style></head><body>' + material_icon_sheet + body
    + '<script>' + script + '</script></body></html>'
)
# Keep both download paths so existing bookmarks and browser saves still work.
game_bytes=game.encode('utf-8')
(DIST/'frontier-gameplay-v11.html').write_bytes(game_bytes)
(DIST/'frontier-islands-v11.html').write_bytes(game_bytes)
for page in ('about.html', 'privacy.html'):
    (DIST/page).write_text((SRC/page).read_text(encoding='utf-8').replace('__RIVAL_RAIDERS_ICON__', favicon),encoding='utf-8')
for size in (192,512):
    copyfile(BRAND/f'icon-{size}.png', DIST/f'rival-raiders-{size}.png')
(DIST/'manifest.webmanifest').write_text(json.dumps({
    'name':'Rival Raiders', 'short_name':'Rival Raiders',
    'id':'/', 'start_url':'/', 'scope':'/', 'display':'standalone', 'orientation':'landscape',
    'background_color':'#092940', 'theme_color':'#092940',
    'icons':[{'src':f'/rival-raiders-{size}.png','sizes':f'{size}x{size}','type':'image/png'} for size in (192,512)]
},indent=2)+'\n',encoding='utf-8')
(ROOT/'tests').mkdir(exist_ok=True)
(ROOT/'tests/game-script.js').write_bytes(script.encode('utf-8'))
print(json.dumps({'gameplay_bytes':len(game_bytes),'full_game_bytes':len(game_bytes)}))
