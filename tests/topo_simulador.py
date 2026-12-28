"""Carrossel, aviso de cookies e simulador contra dist/, sem rede. Uso: python3 tests/topo_simulador.py"""
import json, os, sys, urllib.parse as u
from playwright.sync_api import sync_playwright as P
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); H = 'https://www.morevibraresidencial.com.br'; falhas = []
T = {'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css', 'webp': 'image/webp', 'svg': 'image/svg+xml', 'woff2': 'font/woff2'}
def ok(n, c, x=''): print('ok  ' if c else 'ERRO', n, x if not c else ''); falhas.append(n) if not c else None
def rota(r):
    p = u.urlparse(r.request.url); f = R + '/dist' + p.path + ('index.html' if p.path.endswith('/') else '')
    if r.request.url.startswith(H) and os.path.isfile(f): return r.fulfill(path=f, content_type=T.get(f.rsplit('.', 1)[-1], 'text/plain'))
    r.abort()
C = json.load(open(R + '/site.config.json', encoding='utf8'))['mcmv']; E = json.load(open(R + '/data/empreendimentos.json', encoding='utf8'))
brl = lambda n: 'R$ ' + f'{int(n):,}'.replace(',', '.')
def esperado(renda, cot, preco=None):  # refaz a conta fora do JavaScript
    f = next(f for f in C['faixas'] if renda <= f[1]); j = next(t for t in C['juros'] if renda <= t[0])[1 if cot else 2] / 1200
    v = min(renda * C['comprometimento'] * (1 - (1 + j) ** -C['prazo']) / j, f[2] * C['cota']); v = min(v, preco * C['cota']) if preco else v; return int(v // 1000 * 1000)
atual = lambda g: g.evaluate("[...document.querySelectorAll('[data-ir]')].findIndex(x=>x.hasAttribute('aria-current'))")
with P() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'])
    c = b.new_context(viewport={'width': 390, 'height': 844}); c.route('**/*', rota); g = c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e)))
    g.goto(H + '/'); g.wait_for_timeout(300); a = g.evaluate("document.querySelector('[data-mv-consent]').getBoundingClientRect().height"); ok('aviso de cookies até 30% da tela', a <= 253, a); g.click('[data-mv-accept]')
    g.wait_for_timeout(7500); ok('passa sozinho', atual(g) == 1); g.click('[data-prox]'); g.wait_for_timeout(8000); ok('para depois do clique', atual(g) == 2); ok('só o destaque atual recebe foco', g.evaluate("document.querySelectorAll('.slide:not([inert])').length") == 1)
    ok('home começa com 9', g.locator('[data-filtro] .card:visible').count() == 9); g.click('#f-todos'); ok('abre todos', g.locator('[data-filtro] .card:visible').count() == sum(not e['vendido'] for e in E))
    g.goto(H + '/simulador/')
    for renda in (2000, 3200, 3900, 5000, 5001, 9600, 13000):
        for cot in (False, True):
            g.fill('#s-renda', str(renda)); g.set_checked('.sim-k input', cot); g.click('.sim button'); t = g.inner_text('[data-sim-saida] h3'); ok(f'conta {renda} cotista={cot}', brl(esperado(renda, cot)) in t, t)
    g.fill('#s-renda', '4500'); g.click('.sim button'); ok('formulário recebe a faixa', g.input_value('#l-renda') == 'De R$ 4.000 a R$ 5.700')
    ev = json.dumps(g.evaluate("dataLayer.filter(x=>x.event)")); ok('medição sem renda', 'mv_simulation' in ev and '4500' not in ev and '4.500' not in ev)
    g.fill('#s-renda', ''); g.click('.sim button'); ok('renda obrigatória', 'renda' in g.inner_text('[data-sim-msg]'))
    e = next(e for e in E if not e['vendido'] and e['preco']); g.goto(f"{H}/empreendimentos/{e['slug']}/"); g.fill('#s-renda', '5000'); g.click('.sim button'); ok('conta na página do imóvel', brl(esperado(5000, False, e['preco'])) in g.inner_text('[data-sim-saida] h3'))
    c = b.new_context(java_script_enabled=False); c.route('**/*', rota); g = c.new_page(); g.goto(H + '/'); ok('sem script: H1 e todos os imóveis', g.is_visible('h1') and g.locator('[data-filtro] .card:visible').count() > 9); ok('sem erro de script', not er, er)
print('FALHAS:', falhas); sys.exit(bool(falhas))
