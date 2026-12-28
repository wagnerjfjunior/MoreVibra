"""Gera as imagens do carrossel a partir de src/ilustracoes/*.svg. Só rodar ao mudar uma arte: python3 scripts/ilustracoes.py"""
import base64, io, os
from PIL import Image
from playwright.sync_api import sync_playwright as P
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); b64 = lambda f: base64.b64encode(open(f, 'rb').read()).decode()
FOTO = 'public/img/vibra-reserva-marajoara/capa-1280.webp'  # foto da Vibra usada no destaque para investidor
css = f"@font-face{{font-family:Quicksand;font-weight:300 700;src:url(data:font/woff2;base64,{b64('public/fonts/quicksand.woff2')})}}*{{margin:0}}body{{width:1200px;height:940px;position:relative;overflow:hidden}}svg{{display:block}}"
svg = lambda n: open(f'src/ilustracoes/{n}.svg', encoding='utf8').read()
T = {n: svg(n) for n in ('casa-propria', 'minha-casa-minha-vida', 'fgts')}
T['investidor'] = f'<img src="data:image/webp;base64,{b64(FOTO)}" style="width:1200px;height:940px;object-fit:cover;object-position:30% 40%"><div style="position:absolute;right:40px;bottom:150px;width:520px;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))">{svg("aluguel")}</div>'
with P() as p:
    g = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']).new_page(viewport={'width': 1200, 'height': 940})
    for n, h in T.items():
        g.set_content(f'<style>{css}</style>{h}'); g.evaluate('document.fonts.load("700 40px Quicksand")'); g.wait_for_timeout(300); im = Image.open(io.BytesIO(g.screenshot())).convert('RGB')
        for w in (640, 1200): im.resize((w, round(940 * w / 1200)), Image.LANCZOS).save(f'public/img/carrossel/{n}-{w}.webp', quality=84, method=6)
