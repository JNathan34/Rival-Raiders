from pathlib import Path
import base64, json

ROOT=Path(__file__).resolve().parent
SRC=ROOT/'src'
DIST=ROOT/'dist'
DIST.mkdir(exist_ok=True)
engine='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['building-models.js','nature-models.js','model-renderer.js','environment.js','water-details.js','render-loop.js'])
ui='\n'.join((SRC/f).read_text(encoding='utf-8') for f in ['ui-icons.js','game-ui.js'])
script=(SRC/'game-core.js').read_text(encoding='utf-8').replace('/*__VISUAL_ENGINE__*/',engine).replace('/*__UI_ENGINE__*/',ui).replace('/*__ACTIONS__*/',(SRC/'game-actions.js').read_text(encoding='utf-8'))
assert not any(marker in script for marker in ['/*__VISUAL_ENGINE__*/','/*__UI_ENGINE__*/','/*__ACTIONS__*/'])
game='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#206e68"><title>Frontier Islands · Oakhaven</title><style>'+(SRC/'game-ui.css').read_text(encoding='utf-8')+'</style></head><body>'+(SRC/'game-body.html').read_text(encoding='utf-8')+'<script>'+script+'</script></body></html>'
# Write UTF-8 bytes directly so Windows does not translate LF to CRLF. The
# standalone game must be byte-identical to the payload embedded in the menu.
game_bytes=game.encode('utf-8')
(DIST/'frontier-gameplay-v11.html').write_bytes(game_bytes)
menu=(SRC/'menu-template.html').read_text(encoding='utf-8').replace('Frontier Islands · v0.10</small>','Frontier Islands · v0.11</small>')
full=menu.replace('__GAME_BASE64__',base64.b64encode(game_bytes).decode('ascii'))
full_bytes=full.encode('utf-8')
(DIST/'frontier-islands-v11.html').write_bytes(full_bytes)
(ROOT/'tests').mkdir(exist_ok=True)
(ROOT/'tests/game-script.js').write_bytes(script.encode('utf-8'))
print(json.dumps({'gameplay_bytes':len(game_bytes),'full_game_bytes':len(full_bytes)}))
